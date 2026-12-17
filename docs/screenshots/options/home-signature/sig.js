const { chromium } = require("playwright");
const css = {
  A: `.today-table-head h2{background:linear-gradient(90deg,#9c2f1e,#d4a33a,#5b6b34,#d4a33a,#9c2f1e);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:sigA 3s linear infinite}
      @keyframes sigA{to{background-position:300% 0}}`,
  B: `.table-top{position:relative;overflow:hidden}
      .table-top::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
        background:linear-gradient(110deg,transparent 30%,rgba(255,240,205,.5) 50%,transparent 70%);background-size:250% 100%;background-position:150% 0;mix-blend-mode:screen;animation:sigB 2.4s cubic-bezier(.16,1,.3,1) infinite}
      @keyframes sigB{0%{background-position:150% 0}60%,100%{background-position:-60% 0}}`,
  C: `.food-showcase-main{position:relative}
      .food-showcase-main::before{content:"";position:absolute;inset:-8px;border-radius:50%;pointer-events:none;padding:5px;filter:drop-shadow(0 0 6px #e8c25a);
        background:conic-gradient(from var(--sigC,0deg),transparent 0 55%,#c9962e 70%,#fff3c4 80%,#c9962e 90%,transparent 100%);
        -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:sigC 3s linear infinite}
      @property --sigC{syntax:"<angle>";inherits:false;initial-value:0deg}
      @keyframes sigC{to{--sigC:360deg}}`,
};
const region = { A: ".today-table-head", B: ".today-table", C: ".hero-visual" };
(async () => {
  const b = await chromium.launch();
  for (const [k, c] of Object.entries(css).filter(([k]) => k !== "A"))
    for (const [dev, vp] of [
      ["mobile", { width: 390, height: 844 }],
      ["desktop", { width: 1366, height: 900 }],
    ]) {
      const ctx = await b.newContext({
        viewport: vp,
        isMobile: dev === "mobile",
        deviceScaleFactor: 1,
      });
      const p = await ctx.newPage();
      await p.goto("http://localhost:3100/", { waitUntil: "networkidle" });
      await p.addStyleTag({
        content: "nextjs-portal{display:none!important}" + c,
      });
      const el = p.locator(region[k]).first();
      await el.scrollIntoViewIfNeeded();
      await p.waitForTimeout(600);
      let box = await el.boundingBox();
      if (k === "A")
        box = {
          x: box.x,
          y: box.y - 10,
          width: box.width,
          height: box.height + 20,
        };
      for (let i = 0; i < 16; i++) {
        await p.screenshot({
          path: `sig-${k}-${dev}-${String(i).padStart(2, "0")}.png`,
          clip: box,
        });
        await p.waitForTimeout(170);
      }
      await ctx.close();
    }
  await b.close();
})();
