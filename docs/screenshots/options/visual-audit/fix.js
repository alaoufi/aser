const { chromium } = require("playwright");
const fs = require("fs");
const sels = fs
  .readFileSync("small-sels.txt", "utf8")
  .trim()
  .split("\n")
  .map((l) => l.split("\t"));
const counts = /badge|count|notif|logo-count/;
const css = {
  before: "",
  A:
    sels.map(([, s]) => `${s}{font-size:12px!important}`).join("\n") +
    "\n.text-link,footer a,.footer-links a,.guide-content a,main p a{display:inline-block;padding-block:4px;min-height:24px}",
  B:
    sels
      .map(([px, s]) =>
        counts.test(s) && !/product-count|order-count/.test(s)
          ? ""
          : `${s}{font-size:${/bottom-nav-item|card-body p|\.badge|producer-location|eyebrow/.test(s) ? 13 : 12}px!important}`,
      )
      .join("\n") +
    "\n.text-link,footer a,.footer-links a,.guide-content a,main p a{display:inline-block;padding-block:5px;min-height:24px;text-underline-offset:4px}",
};
css.C = "@media (pointer:coarse){" + css.A + "}";
const shots = [
  ["mobile", { width: 390, height: 844 }, "/browse", ".product-card"],
  [
    "tablet",
    { width: 820, height: 1180 },
    "/producers/umm-saad",
    ".profile-header, #family-table",
  ],
  ["mobile", { width: 390, height: 844 }, "/", "footer"],
];
(async () => {
  const b = await chromium.launch();
  for (const [i, [dev, vp, url, sel]] of shots.entries()) {
    const ctx = await b.newContext({
      viewport: vp,
      hasTouch: true,
      isMobile: dev === "mobile",
      deviceScaleFactor: 2,
    });
    const p = await ctx.newPage();
    await p.goto("http://localhost:3100" + url, { waitUntil: "networkidle" });
    await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    for (const [k, c] of Object.entries(css)) {
      await p.evaluate((c) => {
        let s = document.getElementById("__alt");
        if (!s) {
          s = document.createElement("style");
          s.id = "__alt";
          document.head.append(s);
        }
        s.textContent = c;
      }, c);
      await p
        .locator(sel)
        .first()
        .evaluate((e) => e.scrollIntoView({ block: "start" }))
        .catch(() => {});
      await p.evaluate(() => scrollBy(0, -80));
      await p.waitForTimeout(500);
      await p.screenshot({ path: `fix-${i}-${k}.png` });
    }
    await ctx.close();
  }
  await b.close();
})();
