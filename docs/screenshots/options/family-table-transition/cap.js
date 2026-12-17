const { chromium } = require("playwright");
const fs = require("fs");
const P = "/products/0e2dbc3b-2856-4bcc-a4ae-577a7ed4510d";
(async () => {
  const b = await chromium.launch();
  const out = {};
  for (const [name, vp] of [
    ["mobile", { width: 390, height: 844 }],
    ["desktop", { width: 1366, height: 900 }],
  ]) {
    const ctx = await b.newContext({
      viewport: vp,
      deviceScaleFactor: 2,
      isMobile: name === "mobile",
      hasTouch: name === "mobile",
      locale: "ar",
    });
    const p = await ctx.newPage();
    await p.goto("http://localhost:3100" + P, { waitUntil: "networkidle" });
    const btn = p.locator(".family-table-link").first();
    await btn.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await p.waitForTimeout(800);
    const br = await btn.boundingBox();
    await p.screenshot({ path: `${name}-product.png` });
    await p.goto("http://localhost:3100/producers/umm-saad#family-table", {
      waitUntil: "networkidle",
    });
    const t = p.locator("#family-table");
    await t.evaluate((e) => e.scrollIntoView({ block: "start" }));
    await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await p.waitForTimeout(1200);
    const tr = await t.boundingBox();
    await p.screenshot({ path: `${name}-producer.png` });
    out[name] = { vp, br, tr };
    await ctx.close();
  }
  fs.writeFileSync("rects.json", JSON.stringify(out, null, 1));
  await b.close();
})();
