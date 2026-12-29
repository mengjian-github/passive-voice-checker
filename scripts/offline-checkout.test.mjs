// Offline checkout harness (node --test). No network: fetch is stubbed to
// throw, the provider is never called. Plans in offline-checkout.json are
// empty, so only rejection cases plus the fulfillment mapping on a synthetic
// in-memory D1 are exercised. Never shipped as site data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fulfillStripeEvent, siteAuthPay } from "../backend/pay-auth.mjs";

const realFetch = globalThis.fetch;
test.before(() => {
  globalThis.fetch = async (input) => {
    throw new Error(`offline harness: network call attempted to ${String(input)}`);
  };
});
test.after(() => { globalThis.fetch = realFetch; });

// --- minimal in-memory D1 for the statements pay-auth.mjs issues ---
function makeDb() {
  const tables = {};
  const whereMatch = (row, cols, params) =>
    cols.every((c, i) => String(row[c]) === String(params[i]));
  const exec = (sql, params = []) => {
    let m;
    if ((m = sql.match(/CREATE\s+(?:UNIQUE\s+)?INDEX/i)) || /^CREATE\s+TABLE/i.test(sql)) return;
    if ((m = sql.match(/^SELECT\s+[\w*,\s]+\s+FROM\s+(\w+)/i))) {
      const table = tables[m[1]] ?? [];
      const conds = [...sql.matchAll(/(\w+)\s*=\s*\?/gi)].map((x) => x[1]);
      return table.filter((r) => whereMatch(r, conds, params));
    }
    if ((m = sql.match(/^INSERT\s+(?:OR\s+\w+\s+)?INTO\s+(\w+)\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/i))) {
      applyInsert(sql, m[1], m[2], m[3], params);
      return;
    }
    if ((m = sql.match(/^UPDATE\s+(\w+)\s+SET\s+(.+?)\s+WHERE\s+(.*)$/i))) {
      // SET and WHERE items may hold either a ? placeholder (params consumed
      // in statement order) or a quoted literal; both are applied.
      const parse = (raw) => raw
        .split(/\s+AND\s+(?=(?:[^']*'[^']*')*[^']*$)/)
        .flatMap((chunk) => splitOutsideQuotes(chunk))
        .map((it) => {
        const mm = it.match(/^(\w+)\s*=\s*(.+)$/);
        if (!mm) return null;
        return mm[2] === "?" ? [mm[1], params[pi++]] : [mm[1], mm[2].replace(/^'(.*)'$/, "$1")];
      }).filter(Boolean);
      let pi = 0;
      const sets = parse(m[2]);
      const conds = parse(m[3]);
      for (const row of tables[m[1]] ?? []) {
        if (conds.every(([c, v]) => String(row[c]) === String(v))) sets.forEach(([c, v]) => { row[c] = v; });
      }
      return;
    }
    if ((m = sql.match(/^DELETE\s+FROM\s+(\w+)\s+WHERE\s+(.*)$/i))) {
      const conds = [...m[2].matchAll(/(\w+)\s*=\s*\?/gi)].map((x) => x[1]);
      tables[m[1]] = (tables[m[1]] ?? []).filter((r) => !whereMatch(r, conds, params));
      return;
    }
    throw new Error(`harness D1: unhandled SQL: ${sql.slice(0, 80)}`);
  };
  const splitOutsideQuotes = (s) => {
    const out = []; let cur = ""; let q = false;
    for (const ch of s) {
      if (ch === "'") { q = !q; cur += ch; }
      else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  function applyInsert(sql, table, colsRaw, valuesRaw, params) {
    const cols = colsRaw.split(",").map((c) => c.trim());
    const tokens = splitOutsideQuotes(valuesRaw);
    let pi = 0;
    const row = {};
    cols.forEach((col, i) => {
      const tok = tokens[i];
      if (tok === "?") row[col] = params[pi++];
      else row[col] = tok.replace(/^'(.*)'$/, "$1");
    });
    const t = (tables[table] ??= []);
    const upsert = /ON\s+CONFLICT.*DO\s+UPDATE/i.test(sql);
    const existing = upsert ? t.find((r) => String(r.id) === String(row.id)) : null;
    if (existing) Object.assign(existing, row);
    else t.push(row);
  }
  return {
    tables,
    prepare: (sql) => ({
      bind: (...params) => ({
        first: async () => exec(sql, params)[0] ?? null,
        run: async () => { exec(sql, params); return { success: true }; },
        all: async () => ({ results: exec(sql, params) }),
      }),
      first: async () => exec(sql, [])[0] ?? null,
      run: async () => { exec(sql, []); return { success: true }; },
    }),
    batch: async (stmts) => { for (const s of stmts) await s.run(); return []; },
  };
}

const paidEvent = (over = {}) => ({
  id: "evt_test_1",
  type: "checkout.session.completed",
  livemode: false,
  data: {
    object: {
      object: "checkout.session",
      id: "cs_test_1",
      payment_status: "paid",
      amount_total: 900,
      currency: "usd",
      customer: "cus_test_1",
      mode: "subscription",
      customer_details: { email: "buyer@example.com", name: "Test Buyer" },
      subscription: "sub_test_1",
      metadata: { order_id: "ord_test_1", shipsite_tier_id: "pro", shipsite_project_id: "prj_b6966d65-7eb" },
      ...over,
    },
  },
});

test("paid checkout.session.completed grants order and entitlement", async () => {
  const db = makeDb();
  const env = { DB: db, tables: db.tables, SHIPSITE_PROJECT_ID: "prj_b6966d65-7eb" };
  const out = await fulfillStripeEvent(paidEvent(), env);
  assert.equal(out.received, true);
  const order = env.tables.shipsite_pay_orders?.[0];
  assert.ok(order, "order row written");
  assert.equal(order.status, "paid");
  assert.equal(order.tier, "pro");
  assert.equal(order.mode, "test");
  const ent = env.tables.shipsite_entitlements?.find((r) => r.status === "active");
  assert.ok(ent, "entitlement active");
  assert.equal(env.tables.shipsite_processed_events?.length, 1);
});

test("unpaid session stays pending, nothing granted", async () => {
  const db = makeDb();
  const env = { DB: db, tables: db.tables };
  const ev = paidEvent();
  ev.data.object.payment_status = "unpaid";
  const out = await fulfillStripeEvent(ev, env);
  assert.ok(out.pending === true, "unpaid stays pending");
  assert.equal(env.tables.shipsite_entitlements?.length ?? 0, 0, "nothing granted");
  assert.ok(!env.tables.shipsite_entitlements?.length, "no entitlement");
});

test("duplicate event id and same order dedupe to one grant", async () => {
  const db = makeDb();
  const env = { DB: db, tables: db.tables };
  await fulfillStripeEvent(paidEvent(), env);
  await fulfillStripeEvent(paidEvent(), env); // same event id (retry)
  const dup = paidEvent({ id: "evt_test_2" }); // different event, same order
  await fulfillStripeEvent(dup, env);
  assert.equal(env.tables.shipsite_entitlements?.filter((r) => r.status === "active").length, 1);
});

test("refund event revokes the entitlement once", async () => {
  const db = makeDb();
  const env = { DB: db, tables: db.tables };
  await fulfillStripeEvent(paidEvent(), env);
  const refund = {
    id: "evt_refund_1",
    type: "charge.refunded",
    livemode: false,
    data: { object: {
      id: "ch_test_1", refund: { id: "re_test_1", amount: 900, status: "succeeded" },
      payment_intent: "pi_test_1", metadata: { order_id: "ord_test_1" },
    } },
  };
  await fulfillStripeEvent(refund, env);
  assert.ok(env.tables.shipsite_entitlements?.every((r) => r.status !== "active"), "entitlement revoked");
  const before = env.tables.shipsite_processed_events.length;
  await fulfillStripeEvent(refund, env); // refund id dedupe
  assert.equal(env.tables.shipsite_processed_events.length, before);
});

// offline-checkout.json: plans [] → rejection tests only. Checkout must
// refuse for unknown plan, wrong interval and missing price without any
// provider call (fetch would throw).
const rejectCase = async (body) => {
  const db = makeDb();
  const env = { DB: db, tables: db.tables, SHIPSITE_PROJECT_ID: "prj_b6966d65-7eb" };
  const req = new Request("https://site.test/api/pay/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const res = await siteAuthPay(req, env);
  assert.ok(res.status >= 400, `checkout refused (HTTP ${res.status})`);
  assert.ok(!env.tables.shipsite_entitlements?.length, "nothing granted");
};
test("checkout rejects unknown plan / wrong interval / missing price", async () => {
  await rejectCase({ plan: "enterprise", period: "monthly" });   // unknown plan
  await rejectCase({ plan: "pro", period: "weekly" });           // wrong period
  await rejectCase({ plan: "pro", period: "monthly", priceId: undefined }); // missing price
});
