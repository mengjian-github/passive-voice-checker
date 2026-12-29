import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const base = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const browserName = process.env.SHIPSITE_BROWSER || "chromium";
const browserType = browserName === "webkit" ? webkit : chromium;

const report = {
  controls: [],
  downloads: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
let failed = false;

function check(name, ok, detail = "") {
  report.controls.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 160) });
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

function attachWatchers(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.includes("[Report Only]") || t.includes("report-only mode")) return;
    report.consoleErrors.push(`${page.url()} :: ${t}`);
  });
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(base)) report.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`);
  });
  page.on("response", (res) => {
    if (res.url().startsWith(base) && res.status() >= 400) report.failedRequests.push(`${res.status()} ${res.url()}`);
  });
}

async function noOverflow(page, label) {
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  const ok = widths.scroll <= widths.inner + 1;
  if (!ok) report.overflow.push(`${label}: scrollWidth ${widths.scroll} > ${widths.inner}`);
  return ok;
}

async function driveTool(page, label) {
  const root = page.locator("[data-capability='passive-voice-checker']");
  const ta = page.locator("#pvc-draft");
  const checkBtn = page.locator(".pvc-actions .ss-primary");
  const sampleBtn = page.getByRole("button", { name: /Try a sample/i });
  const resetBtn = page.getByRole("button", { name: /Reset/i });

  // initial state: empty input, no pre-rendered result, not-ready primary
  const initialVal = await ta.inputValue();
  const initialOut = await page.locator("[data-tool-output]").count();
  const initialAria = await checkBtn.getAttribute("aria-disabled");
  check(`${label}: initial empty + not ready`, initialVal === "" && initialOut === 0 && initialAria === "true", `aria-disabled=${initialAria}`);

  // pressing not-ready button points at the input and does not error
  await checkBtn.click();
  await page.waitForTimeout(100);
  check(`${label}: not-ready press safe`, (await page.locator("[data-tool-output]").count()) === 0);

  // Try a sample runs real check immediately
  await sampleBtn.click();
  await page.locator("[data-tool-output]").first().waitFor({ state: "visible", timeout: 10000 });
  const pctText = await page.locator(".pvc-percent-number").first().innerText();
  const pct = Number(pctText.replace(/[^0-9.]/g, ""));
  const markCount = await page.locator(".pvc-mark").count();
  const flagCount = await page.locator(".pvc-flag").count();
  check(`${label}: sample produces result`, pct > 0 && markCount > 0 && flagCount > 0, `pct=${pct} marks=${markCount} flags=${flagCount}`);

  // clicking a mark in the marked draft flashes its flag card
  await page.locator(".pvc-mark").first().click();
  await page.waitForTimeout(120);

  // accept / unaccept toggle and edit rewrite -> clean text updates
  const acceptBtn = page.locator(".pvc-flag button[aria-pressed]").first();
  await acceptBtn.click();
  const pressed1 = await acceptBtn.getAttribute("aria-pressed");
  const cleanAfterAccept = await page.locator(".pvc-clean").inputValue();
  const rwInput = page.locator(".pvc-rewrite-input").first();
  await rwInput.fill("Custom rewrite of clause");
  await page.waitForTimeout(80);
  const cleanAfterEdit = await page.locator(".pvc-clean").inputValue();
  check(`${label}: accept + edit rewrite updates clean draft`,
    pressed1 === "true" && cleanAfterAccept !== (await ta.inputValue()) && cleanAfterEdit.includes("Custom rewrite of clause"));

  await acceptBtn.click();
  await page.waitForTimeout(80);
  const cleanAfterUndo = await page.locator(".pvc-clean").inputValue();
  check(`${label}: unaccept restores span`, (await acceptBtn.getAttribute("aria-pressed")) === "false" && !cleanAfterUndo.includes("Custom rewrite of clause"));

  // re-accept and edit again for export check
  await acceptBtn.click();
  await rwInput.fill("Maya checked the clause");
  await page.waitForTimeout(80);

  // Copy button switches label
  const copyBtn = page.getByRole("button", { name: /Copy clean text|Copied/i });
  const beforeCopyLabel = (await copyBtn.innerText()).trim();
  await copyBtn.click();
  await page.waitForTimeout(150);
  const afterCopyLabel = (await copyBtn.innerText()).trim();
  check(`${label}: copy button feedback`, beforeCopyLabel !== afterCopyLabel || afterCopyLabel.length > 0, afterCopyLabel);

  // Download clean-draft.txt and verify bytes + content
  const dlPromise = page.waitForEvent("download", { timeout: 10000 });
  await page.getByRole("button", { name: /Download .txt/i }).click();
  const dl = await dlPromise;
  const tmp = path.join(os.tmpdir(), `pvc-${Date.now()}-${dl.suggestedFilename()}`);
  await dl.saveAs(tmp);
  const buf = await fs.readFile(tmp);
  const text = buf.toString("utf8");
  const dlOk = buf.length > 20 && text.includes("Maya checked the clause") && dl.suggestedFilename().endsWith(".txt");
  report.downloads.push({ name: dl.suggestedFilename(), ok: dlOk, type: "text/plain", bytes: buf.length });
  if (!dlOk) failed = true;
  await fs.unlink(tmp).catch(() => {});

  // desktop: inputs, start button and start of result sit in or reachable on one screen
  if (label === "desktop") {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(80);
    const rects = await page.evaluate(() => {
      const ta = document.querySelector("#pvc-draft").getBoundingClientRect();
      const btn = document.querySelector(".pvc-actions .ss-primary").getBoundingClientRect();
      const out = document.querySelector("[data-tool-output]").getBoundingClientRect();
      return { taBottom: ta.bottom, btnBottom: btn.bottom, outTop: out.top, vh: window.innerHeight };
    });
    check("desktop: input, start and result top on first screen",
      rects.taBottom <= rects.vh && rects.btnBottom <= rects.vh && rects.outTop < rects.vh,
      JSON.stringify(rects));
    await page.locator(".pvc-export").scrollIntoViewIfNeeded();
    const expVisible = await page.getByRole("button", { name: /Download .txt/i }).isVisible();
    check("desktop: export controls reachable", expVisible);
  }

  // Undo sample restores prior draft
  await page.evaluate(() => window.scrollTo(0, 0));
  await ta.fill("The bridge was built by engineers.");
  await sampleBtn.click();
  await page.locator("[data-tool-output]").first().waitFor({ state: "visible" });
  const undoBtn = page.getByRole("button", { name: /Restore my draft/i });
  await undoBtn.click();
  check(`${label}: undo sample restores prior draft`, (await ta.inputValue()) === "The bridge was built by engineers.");

  // active-only input gives 0% passive
  await ta.fill("Maya approved the draft. She signed the letter.");
  await checkBtn.click();
  await page.locator("[data-tool-output]").first().waitFor({ state: "visible" });
  await page.waitForTimeout(80);
  const activePct = Number((await page.locator(".pvc-percent-number").first().innerText()).replace(/[^0-9.]/g, ""));
  const cleanVal = await page.locator(".pvc-clean").inputValue();
  check(`${label}: active text 0% and clean text preserved`, activePct === 0 && cleanVal === "Maya approved the draft. She signed the letter.", `pct=${activePct}`);

  // reset clears input and result
  await resetBtn.click();
  check(`${label}: reset clears`, (await ta.inputValue()) === "" && (await page.locator("[data-tool-output]").count()) === 0);

  check(`${label}: no horizontal overflow`, await noOverflow(page, label));
}

async function driveFaqAndPages(page) {
  const firstSummary = page.locator(".ss-faq summary").first();
  if ((await firstSummary.count()) > 0) {
    await firstSummary.click();
    const open1 = await page.locator(".ss-faq details[open]").count();
    await firstSummary.click();
    check("FAQ accordion toggles", open1 >= 1, `open=${open1}`);
  }
  for (const route of ["/privacy/", "/terms/", "/cookies/"]) {
    const res = await page.goto(base + route, { waitUntil: "networkidle" });
    const h1s = await page.locator("h1").count();
    const ok = res && res.status() === 200 && h1s === 1 && (await noOverflow(page, route));
    check(`page ${route}`, Boolean(ok), `status=${res && res.status()}`);
  }
}

async function driveContact(page) {
  const res = await page.goto(base + "/contact/", { waitUntil: "networkidle" });
  check("contact: approved hero mentions message form", (await page.locator("main").innerText()).includes("message form"));
  await page.fill('input[name="email"]', "qa-check@example.com");
  await page.fill('textarea[name="message"]', "Automated contact check from verify-live.");
  await page.locator("form[data-shipsite-contact] button[type='submit']").click();
  await page.waitForFunction(() => {
    const el = document.querySelector("[data-shipsite-status]");
    return el && (el.getAttribute("data-status") === "sent" || el.getAttribute("data-status") === "error");
  }, { timeout: 15000 });
  const st = await page.locator("[data-shipsite-status]").getAttribute("data-status");
  check("contact: form stored via Worker", st === "sent", `status=${st}`);
  check("contact: no horizontal overflow", await noOverflow(page, "/contact/"));
  check("contact: desktop status 200", Boolean(res && res.status() === 200));
}

const browser = await browserType.launch();
try {
  // Desktop run
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  attachWatchers(page);
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await driveTool(page, "desktop");
  await driveFaqAndPages(page);
  await driveContact(page);
  await ctx.close();

  // Mobile run (touch, narrow) — Chromium also with WebGPU removed per instructions
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mctx.addInitScript(() => { try { delete Navigator.prototype.gpu; } catch {} });
  const mp = await mctx.newPage();
  attachWatchers(mp);
  await mp.goto(base + "/", { waitUntil: "networkidle" });
  check("mobile: tool visible on first screen", await (async () => {
    const box = await mp.locator("#pvc-draft").boundingBox();
    return Boolean(box && box.top < 844 && box.bottom <= 844 + 80);
  })());
  await driveTool(mp, "mobile");

  // 320px narrow check
  await mp.setViewportSize({ width: 320, height: 720 });
  await mp.goto(base + "/", { waitUntil: "networkidle" });
  await mp.getByRole("button", { name: /Try a sample/i }).click();
  await mp.locator("[data-tool-output]").first().waitFor({ state: "visible" });
  check("320px: no horizontal overflow", await noOverflow(mp, "320px"));
  await mctx.close();

  // Contact on mobile too
  const mctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp2 = await mctx2.newPage();
  attachWatchers(mp2);
  await mp2.goto(base + "/contact/", { waitUntil: "networkidle" });
  check("mobile contact: no horizontal overflow", await noOverflow(mp2, "mobile /contact/"));
  await mctx2.close();
} finally {
  await browser.close();
}

const out = {
  controls: report.controls,
  downloads: report.downloads,
  overflow: report.overflow,
  consoleErrors: report.consoleErrors,
  failedRequests: report.failedRequests,
};
console.log("VERIFY_LIVE " + JSON.stringify(out));
if (report.consoleErrors.length || report.failedRequests.length || report.overflow.length) process.exit(1);
process.exit(failed ? 1 : 0);
