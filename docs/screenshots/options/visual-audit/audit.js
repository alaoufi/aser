const { chromium } = require("playwright");
const pages = [
  "/",
  "/browse",
  "/products/0e2dbc3b-2856-4bcc-a4ae-577a7ed4510d",
  "/producers/umm-saad",
  "/requests",
  "/guide",
];
(async () => {
  const b = await chromium.launch();
  const res = {};
  for (const [dev, vp] of [
    ["tablet", { width: 820, height: 1180 }],
    ["mobile", { width: 390, height: 844 }],
    ["desktop", { width: 1366, height: 900 }],
  ]) {
    const ctx = await b.newContext({
      viewport: vp,
      hasTouch: dev !== "desktop",
      isMobile: dev === "mobile",
    });
    const p = await ctx.newPage();
    for (const u of pages) {
      await p
        .goto("http://localhost:3100" + u, { waitUntil: "networkidle" })
        .catch(() => {});
      const r = await p.evaluate(() => {
        const small = new Map(),
          tiny = [];
        for (const el of document.querySelectorAll("body *")) {
          if (el.closest("nextjs-portal")) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const direct = [...el.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent.trim(),
          );
          const fs = parseFloat(cs.fontSize);
          if (direct && fs < 12 && el.getBoundingClientRect().width > 0) {
            const k =
              (el.className && typeof el.className === "string"
                ? "." + el.className.split(" ")[0]
                : el.tagName.toLowerCase()) +
              " " +
              fs +
              "px";
            small.set(
              k,
              small.get(k) || ""
                ? small.get(k)
                : el.textContent.trim().slice(0, 25),
            );
          }
          if (
            el.matches("a[href],button,input,select,[role=button],[role=tab]")
          ) {
            const rc = el.getBoundingClientRect();
            if (rc.width > 0 && (rc.width < 24 || rc.height < 24))
              tiny.push(
                (el.getAttribute("aria-label") || el.textContent.trim()).slice(
                  0,
                  25,
                ) +
                  ` ${Math.round(rc.width)}x${Math.round(rc.height)} ${el.className && typeof el.className === "string" ? el.className.split(" ")[0] : el.tagName}`,
              );
          }
        }
        return {
          small: [...small].map(([k, v]) => k + " «" + v + "»"),
          tiny: [...new Set(tiny)],
        };
      });
      res[dev + " " + u] = r;
    }
    await ctx.close();
  }
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
