// Runtime gate (complements validate-ports.mjs, which only string-matches HTML).
// Needs playwright-core + a Chromium: PW_CHROME=/path/to/chrome node runtime-sweep.mjs [outdir]
// Runtime sweep: every Desktop OS module + every mobile app tab.
// Records pageerror, console.error, failed/4xx-5xx requests, and stub copy.
import { chromium } from "playwright-core";
import fs from "node:fs";

const OUT = process.argv[2] || "./shots";
fs.mkdirSync(OUT, { recursive: true });
const STUB = /coming soon|not implemented|lorem ipsum|\bTODO\b|placeholder content|under construction/i;
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`,
});
const results = [];

async function probe(page, label, fn) {
  const errs = [];
  const onErr = (e) => errs.push(`pageerror: ${e.message}`);
  const onCon = (m) => m.type() === "error" && errs.push(`console: ${m.text()}`);
  const onResp = (r) => r.status() >= 400 && errs.push(`http ${r.status()}: ${r.url()}`);
  const onFail = (r) => errs.push(`reqfail: ${r.url()} ${r.failure()?.errorText}`);
  page.on("pageerror", onErr); page.on("console", onCon);
  page.on("response", onResp); page.on("requestfailed", onFail);
  try { await fn(); } catch (e) { errs.push(`probe: ${e.message.split("\n")[0]}`); }
  await page.waitForTimeout(600);
  const text = await page.evaluate(() => document.body.innerText).catch(() => "");
  const stub = text.match(STUB)?.[0];
  if (stub) errs.push(`stub copy: "${stub}"`);
  const file = `${OUT}/${label.replace(/[^a-z0-9]+/gi, "_")}.png`;
  await page.screenshot({ path: file }).catch(() => {});
  page.off("pageerror", onErr); page.off("console", onCon);
  page.off("response", onResp); page.off("requestfailed", onFail);
  results.push({ label, ok: errs.length === 0, errs, chars: text.length });
}

// Desktop OS: click every rail module.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await probe(page, "7001 load", () => page.goto("http://127.0.0.1:7001/", { waitUntil: "networkidle" }));
  const ids = await page.$$eval("[data-module]", (bs) => bs.map((b) => b.getAttribute("data-module")));
  for (const id of ids) {
    await probe(page, `7001 ${id}`, async () => {
      await page.click(`[data-module="${id}"]`);
      await page.waitForLoadState("networkidle");
    });
  }
  await page.close();
}

// Mobile apps + hub: load, then click each bottom-bar tab.
for (const port of [7000, 7002, 7003, 7004]) {
  const page = await browser.newPage({ viewport: port === 7000 ? { width: 1440, height: 900 } : { width: 390, height: 844 } });
  await probe(page, `${port} load`, () => page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" }));
  const tabs = await page.$$(".mobile-bottom-bar button, .mobile-bottom-bar a");
  for (let i = 0; i < tabs.length; i++) {
    const name = (await tabs[i].innerText().catch(() => `tab${i}`)).trim().split("\n").pop() || `tab${i}`;
    await probe(page, `${port} ${name}`, async () => {
      await (await page.$$(".mobile-bottom-bar button, .mobile-bottom-bar a"))[i].click();
      await page.waitForLoadState("networkidle");
    });
  }
  await page.close();
}

await browser.close();
const bad = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.label} (${r.chars} chars)${r.ok ? "" : "\n   " + [...new Set(r.errs)].slice(0, 6).join("\n   ")}`);
console.log(`\n${results.length - bad.length}/${results.length} screens clean`);
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
process.exit(bad.length ? 1 : 0);
