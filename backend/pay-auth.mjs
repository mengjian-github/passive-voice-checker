// The site's own auth/pay fallback handlers and Stripe fulfillment, shared by
// /api/pay/webhook (direct, STRIPE_WEBHOOK_SECRET) and /api/pay/relay (the
// platform bridge, OWNER_RELAY_SECRET via lib/shipsite-relay.mjs).
//
// Sales are CLOSED for this site (publicSalesAllowed=false, no tiers in the
// pricing contract): /api/pay/checkout and /api/pay/portal refuse, no
// products, no webhook registration. The routes still answer so no page link
// 404s, and fulfillment keeps working for a subscription bought before the
// pause (owner cancels/refunds it on Stripe).

const encoder = new TextEncoder();

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isBrowserNavigation(request) {
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  return mode === "navigate" || mode === "nested-navigate";
}

function cookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clearSessionCookies() {
  return [
    "shipsite_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
    "shipsite_session_hint=; Path=/; Max-Age=0; Secure; SameSite=Lax",
  ];
}

// ---------------------------------------------------------------------------
// Session fallbacks: /api/auth/me and /api/auth/logout read the
// shipsite_sessions table the auth module writes (id, token_hash, user_sub,
// user_email, expires_at ISO). Existing sessions stay valid.
// ---------------------------------------------------------------------------

async function ensureSessionTable(env) {
  if (!env.DB) return;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_sub TEXT,
      user_email TEXT,
      expires_at TEXT
    )`).run();
  } catch (error) {
    console.error("shipsite_sessions ensure failed", error);
  }
}

async function sessionRow(request, env) {
  const token = cookieValue(request, "shipsite_session");
  if (!token || !env.DB) return null;
  await ensureSessionTable(env);
  const tokenHash = await sha256Hex(token);
  try {
    const row = await env.DB.prepare(
      "SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?",
    ).bind(tokenHash).first();
    if (!row) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return null;
    return row;
  } catch (error) {
    console.error("session lookup failed", error);
    return null;
  }
}

// Tier / subscription for a signed-in subject, mirroring the auth module's
// paidSubject join (mode must match this environment).
async function entitlementFor(env, userSub) {
  if (!env.DB || !userSub) return { plan: "free", subscription: false };
  const mode = env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test";
  try {
    const row = await env.DB.prepare(
      "SELECT e.plan AS plan FROM main.shipsite_entitlements e JOIN main.shipsite_pay_orders o ON o.id = e.order_id " +
      "WHERE e.subject = ? AND e.user_sub = ? AND o.user_sub = ? AND e.mode = ? AND o.mode = ? " +
      "AND e.provider = 'stripe' AND o.provider IN ('stripe','owner') AND e.status = 'active' AND o.status = 'paid' " +
      "AND (e.period_end IS NULL OR e.period_end = '' OR e.period_end > ?) AND e.plan != 'free' LIMIT 1",
    ).bind(userSub, userSub, userSub, mode, mode, new Date().toISOString()).first();
    return row?.plan
      ? { plan: String(row.plan), subscription: true }
      : { plan: "free", subscription: false };
  } catch (error) {
    console.error("entitlement lookup failed", error);
    return { plan: "free", subscription: false };
  }
}

async function handleMe(request, env) {
  const row = await sessionRow(request, env);
  if (!row) return json({ signedIn: false }, 401);
  await payTables(env.DB).catch(() => {});
  const plan = await entitlementFor(env, row.user_sub);
  const name = (row.user_email || "").split("@")[0] || "member";
  return json({
    signedIn: true,
    user: { email: row.user_email || "", name, picture: "" },
    plan: plan.plan,
    subscription: plan.subscription,
  });
}

async function handleLogout(request, env) {
  const token = cookieValue(request, "shipsite_session");
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
    } catch (error) {
      console.error("logout delete failed", error);
    }
  }
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of clearSessionCookies()) headers.append("Set-Cookie", cookie);
  if (isBrowserNavigation(request)) {
    headers.set("Location", "/");
    return new Response(null, { status: 303, headers });
  }
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}

// Without a configured provider (module unbound, returns null): sign-in is
// unavailable on this site. A failed callback never creates a session.
function signInUnavailable(request) {
  const target = "/?sign_in=google_auth_not_configured";
  if (isBrowserNavigation(request)) return Response.redirect(new URL(target, request.url).href, 303);
  return json({ error: "google_auth_not_configured" }, 409);
}

// Site fallback for the auth routes the bound module does not claim.
export async function handleSiteAuth(request, env) {
  let pathname = "/";
  try { pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/"; } catch { return null; }
  switch (pathname) {
    case "/api/auth/config":
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      return json({ sign_in_ready: false });
    case "/api/auth/me":
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      return handleMe(request, env);
    case "/api/auth/logout":
      if (request.method !== "GET" && request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      return handleLogout(request, env);
    case "/api/auth/google/start":
    case "/api/auth/google/callback":
      return signInUnavailable(request);
    default:
      return null;
  }
}

// One entry point for the site's own /api/auth/* and /api/pay/* fallbacks,
// used by worker.mjs when the platform auth/relay modules answer null.
export async function siteAuthPay(request, env) {
  const auth = await handleSiteAuth(request, env);
  if (auth) return auth;
  return handleSitePay(request, env);
}

// ---------------------------------------------------------------------------
// Stripe fulfillment, shared by the direct webhook and the relay.
// ---------------------------------------------------------------------------

const MODES = (env) => (env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test");

async function ensurePayTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      mode TEXT NOT NULL,
      user_sub TEXT,
      user_email TEXT,
      tier TEXT,
      price_id TEXT,
      amount_usd REAL,
      currency TEXT,
      status TEXT NOT NULL,
      stripe_subscription_id TEXT,
      checkout_session_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_entitlements (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      user_sub TEXT NOT NULL,
      order_id TEXT NOT NULL,
      plan TEXT NOT NULL,
      provider TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      period_start TEXT,
      period_end TEXT,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_processed_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      order_id TEXT,
      processed_at_ms INTEGER NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_entitlements_subject ON shipsite_entitlements (subject, mode, status)"),
  ]);
}

let tablesReady = new WeakMap();
async function payTables(db) {
  let pending = tablesReady.get(db);
  if (!pending) {
    pending = ensurePayTables(db);
    tablesReady.set(db, pending);
    pending.catch(() => tablesReady.delete(db));
  }
  return pending;
}

function usdAmount(session) {
  const currency = String(session.currency || "usd").toLowerCase();
  const total = Number(session.amount_total ?? 0) / 100;
  // Orders are priced in USD per the pricing contract; other currencies are
  // still recorded as paid in their own currency, amount_usd keeps the total.
  return { currency, amountUsd: currency === "usd" ? total : total };
}

// One processed Stripe event (by id) grants or revokes once. Duplicate
// deliveries (webhook retry after the relay already processed the same
// event, or the reverse) return received without a second write.
async function eventAlreadyProcessed(db, eventId) {
  const seen = await db.prepare("SELECT event_id FROM shipsite_processed_events WHERE event_id = ?").bind(eventId).first();
  return Boolean(seen);
}

async function markEventProcessed(db, eventId, eventType, orderId) {
  await db.prepare(
    "INSERT OR IGNORE INTO shipsite_processed_events (event_id, event_type, order_id, processed_at_ms) VALUES (?, ?, ?, ?)",
  ).bind(eventId, String(eventType || "").slice(0, 120), orderId || null, Date.now()).run();
}

async function grantCheckoutSession(session, env) {
  const db = env.DB;
  const mode = MODES(env);
  const metadata = session.metadata || {};
  const orderId = String(metadata.order_id || session.id);
  const tier = String(metadata.shipsite_tier_id || "");
  const userSub = String(metadata.shipsite_user_sub || session.client_reference_id || "");
  const email = String(session.customer_details?.email || session.customer_email || "");
  const { currency, amountUsd } = usdAmount(session);
  const now = new Date().toISOString();
  const isSubscription = session.mode === "subscription";
  const subscriptionId = isSubscription ? String(session.subscription || "") : null;

  const existing = await db.prepare("SELECT id, status, user_sub FROM shipsite_pay_orders WHERE id = ? AND provider = 'stripe' AND mode = ?")
    .bind(orderId, mode).first();
  if (existing && userSub && existing.user_sub && existing.user_sub !== userSub) {
    console.error("fulfillment buyer mismatch", { orderId });
    return { ok: false };
  }
  if (existing?.status === "paid") {
    // Business-effect dedupe: the order is already granted.
    return { received: true, duplicate: true };
  }

  const periodEnd = isSubscription && tier
    ? new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString()
    : null;

  await db.batch([
    db.prepare(
      `INSERT INTO shipsite_pay_orders (id, provider, mode, user_sub, user_email, tier, price_id, amount_usd, currency, status, stripe_subscription_id, checkout_session_id, created_at, updated_at)
       VALUES (?, 'stripe', ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET status='paid', user_email=COALESCE(NULLIF(excluded.user_email,''), shipsite_pay_orders.user_email),
         stripe_subscription_id=COALESCE(NULLIF(excluded.stripe_subscription_id,''), shipsite_pay_orders.stripe_subscription_id), updated_at=excluded.updated_at`,
    ).bind(orderId, mode, userSub || null, email, tier || null,
      String((session.line_items?.data?.[0]?.price?.id) || session.metadata?.price_id || ""),
      amountUsd, currency, subscriptionId, String(session.id), now, now),
    db.prepare(
      `INSERT INTO shipsite_entitlements (id, subject, user_sub, order_id, plan, provider, mode, status, period_start, period_end, updated_at)
       VALUES (?, ?, ?, ?, ?, 'stripe', ?, 'active', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET status='active', period_end=excluded.period_end, updated_at=excluded.updated_at`,
    ).bind(`ent_${orderId}`, userSub, userSub, orderId, tier || "paid", mode, now, periodEnd, now),
  ]);

  return { received: true };
}

async function revokeByRefund(refund, env) {
  const db = env.DB;
  const mode = MODES(env);
  const orderId = String(refund.metadata?.order_id || refund.metadata?.shipsite_order_id || "");
  if (!orderId) return { received: true };
  const order = await db.prepare("SELECT id, status FROM shipsite_pay_orders WHERE id = ? AND provider = 'stripe' AND mode = ?")
    .bind(orderId, mode).first();
  if (!order || order.status === "refunded") return { received: true, duplicate: true };
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE shipsite_pay_orders SET status = 'refunded', updated_at = ? WHERE id = ? AND provider = 'stripe' AND mode = ?")
      .bind(now, orderId, mode),
    db.prepare("UPDATE shipsite_entitlements SET status = 'revoked', updated_at = ? WHERE order_id = ? AND mode = ?")
      .bind(now, orderId, mode),
  ]);
  return { received: true };
}

// event: an ALREADY VERIFIED Stripe event. Throws on infrastructure failure;
// returns {received:true} only after the DB writes commit.
export async function fulfillStripeEvent(event, env) {
  if (!env.DB) throw new Error("fulfill_db_missing");
  if (!event || typeof event.id !== "string") return { received: true };

  await payTables(env.DB);

  if (await eventAlreadyProcessed(env.DB, event.id)) return { received: true, duplicate: true };

  const session = event.data?.object;
  let outcome;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (!session || session.object !== "checkout.session") return { received: true };
    if (session.payment_status === "paid" ||
        (session.payment_status === "no_payment_required" && session.amount_total === 0 && session.mode === "subscription")) {
      outcome = await grantCheckoutSession(session, env);
    } else {
      // unpaid / processing: stays pending until async_payment_succeeded.
      outcome = { received: true, pending: true };
    }
  } else if (event.type === "charge.refunded" || event.type === "customer.subscription.deleted") {
    outcome = await revokeByRefund(session, env);
  } else {
    // Acknowledge unrelated notifications without side effects.
    outcome = { received: true };
  }

  if (outcome?.ok === false) return outcome;
  await markEventProcessed(env.DB, event.id, event.type, String(session?.metadata?.order_id || session?.id || ""));
  return outcome;
}

// ---------------------------------------------------------------------------
// Direct Stripe webhook: verify STRIPE_WEBHOOK_SECRET, then fulfill.
// ---------------------------------------------------------------------------

async function verifyStripeSignature(payload, header, secret) {
  if (typeof header !== "string" || !header || typeof secret !== "string" || !secret) return false;
  const parts = header.split(",").map((p) => p.trim());
  const timestamp = parts.find((p) => /^t=\d+$/.test(p))?.slice(2);
  const signatures = parts.filter((p) => /^v1=[a-f0-9]+$/.test(p)).map((p) => p.slice(3));
  if (!timestamp || !signatures.length) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signed = encoder.encode(`${timestamp}.${payload}`);
  const mac = Uint8Array.from(signatures[0].match(/../g), (pair) => parseInt(pair, 16));
  try {
    return await crypto.subtle.verify("HMAC", key, mac, signed);
  } catch {
    return false;
  }
}

async function handlePayWebhook(request, env) {
  const raw = await request.text();
  if (!await verifyStripeSignature(raw, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET)) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  if (!event || typeof event !== "object") return json({ error: "invalid_json" }, 400);
  try {
    const outcome = await fulfillStripeEvent(event, env);
    return json({ received: true, ...(outcome && typeof outcome === "object" ? outcome : {}) });
  } catch (error) {
    console.error("stripe fulfillment failed", error);
    return json({ error: "fulfillment_failed" }, 500);
  }
}

// Sales are closed for this site: refuse checkout and portal honestly.
function salesClosed() {
  return json({ error: "sales_closed", ready: false }, 403);
}

export async function handleSitePay(request, env) {
  let pathname = "/";
  try { pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/"; } catch { return null; }
  if (!pathname.startsWith("/api/pay/")) return null;

  switch (pathname) {
    case "/api/pay/webhook":
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "webhook_not_configured" }, 503);
      return handlePayWebhook(request, env);
    case "/api/pay/plan": {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      await payTables(env.DB).catch(() => {});
      const row = await sessionRow(request, env);
      const plan = await entitlementFor(env, row?.user_sub);
      return json({ paid: plan.subscription, plan: plan.plan });
    }
    case "/api/pay/status": {
      const key = String(env.STRIPE_SECRET_KEY || "");
      const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
      return json({
        keysBound: Boolean(key),
        mode: key ? (live ? "live" : "test") : "setup",
        ready: false,
        project: env.SHIPSITE_PROJECT_ID || "",
        products: [],
        salesClosed: true,
      });
    }
    case "/api/pay/checkout":
    case "/api/pay/portal":
    case "/api/pay/subscribe":
      return salesClosed();
    default:
      return json({ error: "not_found" }, 404);
  }
}
