"""يولّد ثلاث مسودات لوحات قصة (1080×1920، 15 ث) لإعلان أكلات جدتنا.

كل فكرة ملف index.html مستقل في c1/ وc2/ وc3/، يشارك أصول jdatna-ad/assets.
الأصول كلها من المستودع: خطوط Noto Sans Arabic وAmiri (OFL)، شعار المشروع، صور الأطباق المعتمدة.
النصوص مأخوذة من الموقع أو صياغة إعلانية بلا ادعاء أسعار أو أرقام.
"""

from pathlib import Path

ROOT = Path(__file__).parent

# حزام السدو من src/app/heritage.css كما هو.
SADU = (
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='52' height='22'%3E"
    "%3Crect width='52' height='22' fill='%239c2f1e'/%3E%3Crect width='52' height='3' fill='%231f1a17'/%3E"
    "%3Crect y='19' width='52' height='3' fill='%231f1a17'/%3E%3Cpolygon points='0,19 13,6 26,19' fill='%231f1a17'/%3E"
    "%3Cpolygon points='26,3 39,16 52,3' fill='%23efe3cc'/%3E%3Cpolygon points='13,14 16,11 19,14 16,17' fill='%23efe3cc'/%3E"
    "%3Cpolygon points='36,8 39,5 42,8 39,11' fill='%239c2f1e'/%3E%3C/svg%3E\")"
)

HEAD = """<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      @font-face { font-family: "Noto Sans Arabic"; font-weight: 400 700; src: url("assets/fonts/noto-sans-arabic-arabic.woff2") format("woff2"); }
      @font-face { font-family: "Amiri"; font-weight: 400; src: url("assets/fonts/amiri-arabic-400.woff2") format("woff2"); }
      :root {
        --paper: #fcf8f0; --cream: #f3e7d3; --sand: #e9d7bb; --ink: #2e1d12; --brown: #3a2618;
        --rust: #9c2f1e; --olive: #4f5d36; --gold: #d6a35c; --sadu-white: #efe3cc; --sadu-black: #1f1a17;
        --sans: "Noto Sans Arabic", sans-serif; --serif: "Amiri", "Noto Sans Arabic", serif;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: 1080px; height: 1920px; overflow: hidden; background: var(--paper); }
      #root { position: relative; width: 100%; height: 100%; font-family: var(--sans); color: var(--ink); direction: rtl; }
      .shot { position: absolute; inset: 0; overflow: hidden; }
      .sadu { position: absolute; left: 0; right: 0; height: 44px; background: SADU repeat-x; background-size: 104px 44px; }
      .t { position: absolute; left: 120px; right: 192px; text-align: center; line-height: 1.35; }
      .dish { position: absolute; filter: drop-shadow(0 30px 40px rgba(46,29,18,.28)); }
      .tag { position: absolute; padding: 10px 34px; border-radius: 999px; font-weight: 700; font-size: 52px; }
      .cta { display: inline-block; padding: 22px 70px; border-radius: 22px; background: var(--rust); color: var(--sadu-white);
             font-weight: 700; font-size: 72px; box-shadow: 0 10px 0 #6e1f13; }
      .url { font-family: var(--sans); font-weight: 700; font-size: 56px; direction: ltr; letter-spacing: .02em; }
      .mud { background:
          radial-gradient(#5e3a1e1a 1px, transparent 1.4px) 0 0 / 7px 7px,
          radial-gradient(#ffffff59 1px, transparent 1.6px) 3px 5px / 11px 11px, var(--sand); }
    </style>
  </head>
  <body>
""".replace("SADU", SADU)


def page(duration: int, shots: str, js: str) -> str:
    return (
        HEAD
        + f"""    <div id="root" data-composition-id="main" data-start="0" data-duration="{duration}" data-width="1080" data-height="1920">
{shots}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
{js}
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""
    )


def shot(sid: str, start: float, dur: float, inner: str, cls: str = "", style: str = "") -> str:
    return (
        f'      <section id="{sid}" class="shot clip {cls}" data-start="{start}" data-duration="{dur}" '
        f'data-track-index="0" data-layout-allow-overflow data-layout-allow-overlap style="{style}">\n{inner}\n      </section>'
    )


def dish(did: str, name: str, x: int, y: int, size: int) -> str:
    return f'<img id="{did}" class="dish" src="assets/food/{name}.webp" alt="" style="left:{x}px;top:{y}px;width:{size}px;height:{size}px" />'


def endcard(prefix: str, dark: bool) -> str:
    logo = "jdatna-white" if dark else "jdatna-main"
    color = "var(--sadu-white)" if dark else "var(--ink)"
    return f"""        <img id="{prefix}-logo" src="assets/brand/{logo}.webp" alt="أكلات جدتنا" style="position:absolute;left:330px;top:300px;width:400px;height:500px" />
        <div id="{prefix}-line" class="t" style="top:830px;font-size:60px;font-weight:700;color:{color}">أكل بيت من أسر بلدك</div>
        <div id="{prefix}-cta-wrap" class="t" style="top:960px"><span class="cta">اطلب الآن</span></div>
        <div id="{prefix}-url" class="t url" style="top:1140px;color:{color}">jdatna.com</div>"""


# ── الفكرة 1: ريحة بيت جدتي (عاطفية) ─────────────────────────────
C1_SHOTS = "\n".join([
    shot("c1s1", 0, 3.5, f"""        <div id="c1-q" class="t" style="top:520px;font-family:var(--serif);font-size:118px;color:var(--sadu-white)">تذكر طعم<br/>أكل جدتك؟</div>
        {dish('c1-pot', 'clay-pot', 190, 1100, 700)}""", style="background:radial-gradient(circle at 50% 75%, #5a3a22 0%, var(--ink) 60%)"),
    shot("c1s2", 3.5, 3.5, f"""        <div class="sadu" style="top:0"></div><div class="sadu" style="bottom:0"></div>
        {dish('c1-pot2', 'clay-pot', 90, 380, 900)}
        <div id="c1-name" class="tag" style="right:150px;top:1180px;background:var(--rust);color:var(--sadu-white)">مرقوق</div>""", cls="mud"),
    shot("c1s3", 7, 4, f"""        <div class="sadu" style="top:0"></div>
        <div id="c1-l1" class="t" style="top:300px;font-family:var(--serif);font-size:96px">بيد جدتنا وطعمها</div>
        {dish('c1-d1', 'grain-plate', 540, 560, 500)}
        {dish('c1-d2', 'traditional-platter', 60, 760, 520)}
        {dish('c1-d3', 'rice-plate', 330, 1150, 520)}""", style="background:var(--paper)"),
    shot("c1s4", 11, 4, endcard("c1", True), style="background:var(--ink)"),
])
C1_JS = """      tl.fromTo("#c1-q", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out" }, 0.2);
      tl.fromTo("#c1-pot", { y: 260, opacity: 0 }, { y: 0, opacity: 1, duration: 1.4, ease: "power2.out" }, 0.6);
      tl.fromTo("#c1-pot2", { scale: 0.92 }, { scale: 1.02, duration: 3.5, ease: "none" }, 3.5);
      tl.fromTo("#c1-name", { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.out" }, 4.1);
      tl.fromTo("#c1-l1", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 7.1);
      tl.fromTo(["#c1-d1", "#c1-d2", "#c1-d3"], { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.5, ease: "back.out(1.4)" }, 7.4);
      tl.fromTo("#c1-logo", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.8, ease: "power2.out" }, 11.1);
      tl.fromTo(["#c1-line", "#c1-cta-wrap", "#c1-url"], { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.3 }, 11.7);"""

# ── الفكرة 2: وش تطلب اليوم؟ (سريعة) ─────────────────────────────
C2_SHOTS = "\n".join([
    shot("c2s1", 0, 2.5, """        <div class="sadu" style="top:240px"></div><div class="sadu" style="top:1300px"></div>
        <div id="c2-q" class="t" style="top:560px;font-size:150px;font-weight:700;color:var(--sadu-white);line-height:1.2">وش تطلب<br/>اليوم؟</div>""", style="background:var(--rust)"),
    shot("c2s2", 2.5, 5, f"""        {dish('c2-d1', 'grain-plate', 90, 330, 900)}
        <div id="c2-n1" class="t" style="top:1150px;font-size:170px;font-weight:700;color:var(--sadu-white)">جريش</div>""", style="background:var(--olive)"),
    shot("c2s3", 7.5, 4, f"""        <div id="c2-l" class="t" style="top:300px;font-size:76px;font-weight:700">من الأسر المنتجة<br/>لباب بيتك</div>
        {dish('c2-g1', 'clay-pot', 560, 560, 420)}{dish('c2-g2', 'traditional-platter', 100, 560, 420)}
        {dish('c2-g3', 'rice-plate', 560, 940, 420)}{dish('c2-g4', 'fish-tray', 100, 940, 420)}
        <div class="t" style="top:1370px;font-size:44px;font-weight:700;color:var(--rust)">مرقوق · مطازيز · رز · سمك</div>""", style="background:var(--cream)"),
    shot("c2s4", 11.5, 3.5, endcard("c2", False), style="background:var(--paper)"),
])
C2_JS = """      tl.fromTo("#c2-q", { scale: 1.25, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(2)" }, 0.05);
      tl.fromTo("#c2-d1", { rotation: -25, scale: 0.6 }, { rotation: 0, scale: 1, duration: 0.5, ease: "back.out(1.6)" }, 2.5);
      tl.fromTo("#c2-n1", { y: 80, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 }, 2.7);
      tl.fromTo(["#c2-g1", "#c2-g2", "#c2-g3", "#c2-g4"], { scale: 0 }, { scale: 1, duration: 0.35, stagger: 0.15, ease: "back.out(1.8)" }, 7.6);
      tl.fromTo("#c2-l", { opacity: 0 }, { opacity: 1, duration: 0.3 }, 7.5);
      tl.fromTo("#c2-logo", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4 }, 11.5);
      tl.fromTo(["#c2-line", "#c2-cta-wrap", "#c2-url"], { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.2 }, 11.8);"""

# ── الفكرة 3: المائدة (دافئة) ─────────────────────────────
RUNNER = '<div style="position:absolute;left:0;right:0;top:700px;height:900px;background:var(--brown)"></div><div class="sadu" style="top:700px"></div><div class="sadu" style="top:1556px"></div>'
C3_SHOTS = "\n".join([
    shot("c3s1", 0, 3.5, f"""        {RUNNER}
        <div id="c3-w" class="t" style="top:320px;font-family:var(--serif);font-size:104px">مرحبا بك<br/>جيت ومعك الخير</div>""", cls="mud"),
    shot("c3s2", 3.5, 3.5, f"""        {RUNNER}
        <div class="t" style="top:340px;font-size:64px;font-weight:700">المائدة تتجهّز…</div>
        {dish('c3-a1', 'traditional-platter', 300, 820, 520)}""", cls="mud"),
    shot("c3s3", 7, 4, f"""        {RUNNER}
        <div id="c3-l" class="t" style="top:320px;font-size:68px;font-weight:700">من الأسر المنتجة<br/>لمائدتك</div>
        {dish('c3-b1', 'traditional-platter', 330, 900, 430)}{dish('c3-b2', 'rice-plate', 610, 700, 400)}
        {dish('c3-b3', 'grain-plate', 70, 700, 400)}{dish('c3-b4', 'clay-pot', 640, 1200, 360)}{dish('c3-b5', 'fish-tray', 60, 1180, 400)}""", cls="mud"),
    shot("c3s4", 11, 4, endcard("c3", False), cls="mud"),
])
C3_JS = """      tl.fromTo("#c3-w", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.9, ease: "power2.out" }, 0.3);
      tl.fromTo("#c3-a1", { y: -500, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "bounce.out" }, 3.7);
      tl.fromTo(["#c3-b1", "#c3-b2", "#c3-b3", "#c3-b4", "#c3-b5"], { y: -400, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.35, ease: "power3.out" }, 7.1);
      tl.fromTo("#c3-l", { opacity: 0 }, { opacity: 1, duration: 0.5 }, 7.2);
      tl.fromTo("#c3-logo", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.7 }, 11.1);
      tl.fromTo(["#c3-line", "#c3-cta-wrap", "#c3-url"], { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.3 }, 11.6);"""

for name, shots, js in (("c1", C1_SHOTS, C1_JS), ("c2", C2_SHOTS, C2_JS), ("c3", C3_SHOTS, C3_JS)):
    d = ROOT / name
    d.mkdir(exist_ok=True)
    (d / "index.html").write_text(page(15, shots, js), encoding="utf-8")
    link = d / "assets"
    if not link.exists():
        link.symlink_to("../../jdatna-ad/assets")
print("ok")
