"""يولّد إعلان «وش تطلب اليوم؟» لأكلات جدتنا (15 ث، بلا موسيقى) بصيغتين:
- index.html: عمودي 1080×1920 (حالات واتساب، ريلز، تيك توك، سناب).
- square/index.html: مربع 1080×1080.

الأصول كلها من المستودع: خطا Noto Sans Arabic وAmiri (OFL)، شعار المشروع، صور الأطباق المعتمدة
(design/source/food-floating-v2)، وحزام السدو من src/app/heritage.css. النصوص من الموقع أو صياغة
إعلانية بلا أسعار ولا أرقام ولا ادعاءات.
"""

from pathlib import Path

HERE = Path(__file__).parent

SADU = (
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='52' height='22'%3E"
    "%3Crect width='52' height='22' fill='%239c2f1e'/%3E%3Crect width='52' height='3' fill='%231f1a17'/%3E"
    "%3Crect y='19' width='52' height='3' fill='%231f1a17'/%3E%3Cpolygon points='0,19 13,6 26,19' fill='%231f1a17'/%3E"
    "%3Cpolygon points='26,3 39,16 52,3' fill='%23efe3cc'/%3E%3Cpolygon points='13,14 16,11 19,14 16,17' fill='%23efe3cc'/%3E"
    "%3Cpolygon points='36,8 39,5 42,8 39,11' fill='%239c2f1e'/%3E%3C/svg%3E\")"
)

# الأطباق ومسمياتها كما في design/README.md
DISHES = [
    ("grain-plate", "جريش", "#4f5d36", "#efe3cc"),
    ("clay-pot", "مرقوق", "#e9d7bb", "#2e1d12"),
    ("traditional-platter", "مطازيز", "#3a2618", "#efe3cc"),
]

# تخطيط كل صيغة: [left, top, width, height] بالبكسل، وأحجام الخط.
LAYOUT = {
    "vertical": dict(
        W=1080, H=1920,
        sadu_top=(236, 1300), hook_top=560, hook_size=140,
        dish=(170, 300, 740), name_top=1030, name_size=150,
        grid_title_top=320, grid_title_size=62,
        grid=[(570, 520, 360), (150, 520, 360), (570, 840, 360), (150, 840, 360)],
        grid_names_top=1175, grid_names_size=42,
        logo=(340, 300, 400, 500), line_top=830, line_size=54, cta_top=960, cta_size=72, url_top=1140, url_size=56,
        text_lr=(130, 200),
    ),
    "square": dict(
        W=1080, H=1080,
        sadu_top=(70, 966), hook_top=300, hook_size=140,
        dish=(40, 220, 580), name_top=430, name_size=120,
        grid_title_top=90, grid_title_size=64,
        grid=[(600, 230, 330), (150, 230, 330), (600, 560, 330), (150, 560, 330)],
        grid_names_top=920, grid_names_size=40,
        logo=(400, 90, 280, 350), line_top=470, line_size=58, cta_top=590, cta_size=68, url_top=770, url_size=52,
        text_lr=(90, 90),
    ),
}


def build(fmt: str) -> str:
    L = LAYOUT[fmt]
    W, H = L["W"], L["H"]
    tl_, tr_ = L["text_lr"]
    # في الصيغة المربعة يقع اسم الطبق يمين الصورة (اتجاه القراءة).
    name_box = (
        f"left:{tl_}px;right:{tr_}px;top:{L['name_top']}px;text-align:center"
        if fmt == "vertical"
        else f"left:620px;right:30px;top:{L['name_top']}px;text-align:center"
    )
    dx, dy, ds = L["dish"]

    dish_shots = []
    js_dish = []
    t = 2.2
    for i, (img, name, bg, fg) in enumerate(DISHES, 1):
        dish_shots.append(f"""      <section id="d{i}" class="shot clip" data-start="{t:.1f}" data-duration="1.8" data-track-index="0" data-layout-allow-overflow style="background:{bg}">
        <img id="d{i}-img" class="dish" src="assets/food/{img}.webp" alt="{name}" style="left:{dx}px;top:{dy}px;width:{ds}px;height:{ds}px" />
        <div id="d{i}-name" class="t name" style="{name_box};font-size:{L['name_size']}px;color:{fg}" data-var-text="dish{i}">{name}</div>
      </section>""")
        js_dish.append(
            f'      tl.fromTo("#d{i}-img", {{ rotation: -30, scale: 0.55 }}, {{ rotation: 0, scale: 1, duration: 0.5, ease: "back.out(1.6)" }}, {t:.1f});\n'
            f'      tl.fromTo("#d{i}-img", {{ y: 0 }}, {{ y: -18, duration: 1.2, ease: "sine.inOut" }}, {t + 0.5:.1f});\n'
            f'      tl.fromTo("#d{i}-name", {{ y: 70, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.3, ease: "power3.out" }}, {t + 0.2:.1f});'
        )
        t += 1.8

    g = L["grid"]
    grid_imgs = "".join(
        f'<img id="g{i}" class="dish" src="assets/food/{n}.webp" alt="" style="left:{x}px;top:{y}px;width:{s}px;height:{s}px" />'
        for i, ((x, y, s), n) in enumerate(zip(g, ["clay-pot", "traditional-platter", "rice-plate", "fish-tray"]), 1)
    )
    lx, ly, lw, lh = L["logo"]
    sadu1, sadu2 = L["sadu_top"]

    return f"""<!doctype html>
<html lang="ar" dir="rtl" data-composition-variables='[{{"id":"hook","type":"string","label":"الخطاف","default":"وش تطلب اليوم؟"}},{{"id":"cta","type":"string","label":"الدعوة","default":"اطلب الآن"}},{{"id":"dish1","type":"string","label":"الطبق 1","default":"جريش"}},{{"id":"dish2","type":"string","label":"الطبق 2","default":"مرقوق"}},{{"id":"dish3","type":"string","label":"الطبق 3","default":"مطازيز"}}]'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      @font-face {{ font-family: "Noto Sans Arabic"; font-weight: 400 700; src: url("assets/fonts/noto-sans-arabic-arabic.woff2") format("woff2"); }}
      :root {{ --paper: #fcf8f0; --cream: #f3e7d3; --ink: #2e1d12; --rust: #9c2f1e; --sadu-white: #efe3cc; }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {W}px; height: {H}px; overflow: hidden; background: var(--paper); }}
      #root {{ position: relative; width: 100%; height: 100%; font-family: "Noto Sans Arabic", sans-serif; color: var(--ink); direction: rtl; }}
      .shot {{ position: absolute; inset: 0; overflow: hidden; }}
      .sadu {{ position: absolute; left: 0; right: 0; height: 44px; background: {SADU} repeat-x; background-size: 104px 44px; }}
      .t {{ position: absolute; left: {tl_}px; right: {tr_}px; text-align: center; line-height: 1.3; font-weight: 700; }}
      
      .name {{ line-height: 1.05; }}
      .dish {{ position: absolute; filter: drop-shadow(0 30px 40px rgba(46,29,18,.3)); }}
      .cta {{ display: inline-block; padding: 18px 70px 26px; border-radius: 22px; background: var(--rust); color: var(--sadu-white);
              font-size: {L['cta_size']}px; box-shadow: 0 10px 0 #6e1f13; }}
      .url {{ direction: ltr; letter-spacing: .02em; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="15" data-width="{W}" data-height="{H}">
      <section id="hook" class="shot clip" data-start="0" data-duration="2.2" data-track-index="0" style="background:var(--rust)">
        <div id="hook-s1" class="sadu" style="left:-110px;right:-110px;top:{sadu1}px"></div><div id="hook-s2" class="sadu" style="left:-110px;right:-110px;top:{sadu2}px"></div>
        <div id="hook-q" class="t" style="top:{L['hook_top']}px;font-size:{L['hook_size']}px;color:var(--sadu-white);line-height:1.2" data-var-text="hook">وش تطلب<br/>اليوم؟</div>
      </section>
{chr(10).join(dish_shots)}
      <section id="grid" class="shot clip" data-start="7.6" data-duration="3.8" data-track-index="0" data-layout-allow-overflow style="background:var(--cream)">
        <div id="grid-title" class="t" style="top:{L['grid_title_top']}px;font-size:{L['grid_title_size']}px">أكل بيت من الأسر المنتجة<br/>من الأسرة لك مباشرة</div>
        {grid_imgs}
        <div id="grid-names" class="t" style="top:{L['grid_names_top']}px;font-size:{L['grid_names_size']}px;color:var(--rust)">مرقوق · مطازيز · رز · سمك</div>
      </section>
      <section id="end" class="shot clip" data-start="11.4" data-duration="3.6" data-track-index="0" style="background:var(--paper)">
        <img id="end-logo" src="assets/brand/jdatna-main.webp" alt="أكلات جدتنا" style="position:absolute;left:{lx}px;top:{ly}px;width:{lw}px;height:{lh}px" />
        <div id="end-line" class="t" style="top:{L['line_top']}px;font-size:{L['line_size']}px">أكل بيت من أسر بلدك</div>
        <div id="end-cta" class="t" style="top:{L['cta_top']}px"><span class="cta" data-var-text="cta">اطلب الآن</span></div>
        <div id="end-url" class="t url" style="top:{L['url_top']}px;font-size:{L['url_size']}px">jdatna.com</div>
      </section>
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      // الإطار 0 هو الصورة المصغرة: السؤال ظاهر من البداية ثم يستقر.
      tl.fromTo("#hook-q", {{ scale: 1.12 }}, {{ scale: 1, duration: 0.6, ease: "power3.out" }}, 0);
      tl.fromTo("#hook-s1", {{ x: 0 }}, {{ x: -104, duration: 2.2, ease: "none" }}, 0);
      tl.fromTo("#hook-s2", {{ x: 0 }}, {{ x: 104, duration: 2.2, ease: "none" }}, 0);
{chr(10).join(js_dish)}
      tl.fromTo("#grid-title", {{ opacity: 0, y: 30 }}, {{ opacity: 1, y: 0, duration: 0.35 }}, 7.6);
      tl.fromTo(["#g1", "#g2", "#g3", "#g4"], {{ scale: 0 }}, {{ scale: 1, duration: 0.4, stagger: 0.15, ease: "back.out(1.8)" }}, 7.8);
      tl.fromTo("#grid-names", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.4 }}, 8.6);
      tl.fromTo("#end-logo", {{ opacity: 0, y: 40 }}, {{ opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }}, 11.4);
      tl.fromTo(["#end-line", "#end-cta", "#end-url"], {{ opacity: 0, y: 30 }}, {{ opacity: 1, y: 0, duration: 0.35, stagger: 0.2 }}, 11.8);
      tl.fromTo("#end-cta", {{ scale: 1 }}, {{ scale: 1.06, duration: 0.5, yoyo: true, repeat: 3, ease: "sine.inOut" }}, 12.8);
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""


(HERE / "index.html").write_text(build("vertical"), encoding="utf-8")
sq = HERE / "square"
sq.mkdir(exist_ok=True)
(sq / "index.html").write_text(build("square"), encoding="utf-8")
if not (sq / "assets").exists():
    (sq / "assets").symlink_to("../assets")
print("ok")
