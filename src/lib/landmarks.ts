/**
 * معالم الدول في خلفية رأس الموقع (طلب المالك 2026-12-08): ظلال بسيطة شفافة لمعالم كل دولة، تظهر للعضو المسجّل
 * برقم من خارج المملكة مع علم دولته. الرسم من أشكال أساسية (قبة، مئذنة، برج، هرم، قوس) على مساحة 400×100،
 * والأرض عند y=100. الدفعة الأولى: الخليج والدول العربية والأكثر زيارة، والبقية تُضاف على دفعات.
 * الدولة بلا معالم بعد: علمها فقط.
 */
const n = (v: number) => Math.round(v * 10) / 10;
/** مستطيل في أي ارتفاع (جسر أو شرفة أو عمود معلّق): من y إلى y+h. */
const rect = (x: number, y: number, w: number, h: number) =>
  `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
/** مستطيل قائم من الأرض. */
const block = (x: number, w: number, h: number) =>
  `M${n(x)} 100V${n(100 - h)}H${n(x + w)}V100Z`;
/** قبة نصف دائرية فوق قاعدة (cx مركزها، r نصف قطرها، y أعلى القاعدة). */
const dome = (cx: number, r: number, y: number) =>
  `M${n(cx - r)} ${n(y)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + r)} ${n(y)}Z`;
/** مئذنة: عمود رفيع وشرفة ورأس مخروطي. */
const minaret = (x: number, h: number, w = 6) =>
  block(x, w, h) +
  rect(x - 1.5, 100 - h * 0.72, w + 3, h * 0.05) +
  `M${n(x)} ${n(100 - h)}L${n(x + w / 2)} ${n(100 - h - w * 2)}L${n(x + w)} ${n(100 - h)}Z`;
/** هرم. */
const pyramid = (x: number, w: number, h: number) =>
  `M${n(x)} 100L${n(x + w / 2)} ${n(100 - h)}L${n(x + w)} 100Z`;
/** برج مدبب (ناطحة سحاب برأس). */
const spire = (x: number, w: number, h: number, tip = 12) =>
  block(x, w, h) +
  `M${n(x + w / 2 - 1)} ${n(100 - h)}L${n(x + w / 2)} ${n(100 - h - tip)}L${n(x + w / 2 + 1)} ${n(100 - h)}Z`;
/** صف أقواس (أعمدة بينها فتحات مقوسة). */
const arches = (x: number, count: number, w: number, h: number) => {
  let d = block(x, count * w + 4, h);
  for (let i = 0; i < count; i++) {
    const cx = x + 4 + i * w + (w - 4) / 2;
    const r = (w - 4) / 2;
    d += `M${n(cx - r)} 100V${n(100 - h * 0.55)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + r)} ${n(100 - h * 0.55)}V100Z`;
  }
  return d;
};
/** مسجد: قاعدة وقبة ومئذنتان. */
const mosque = (cx: number, w: number, h: number, r: number, mh: number) =>
  block(cx - w / 2, w, h) +
  dome(cx, r, 100 - h) +
  minaret(cx - w / 2 - 12, mh) +
  minaret(cx + w / 2 + 6, mh);

export type Landmark = { names: string; d: string; evenOdd?: boolean };

export const LANDMARKS: Record<string, Landmark> = {
  AE: {
    names: "برج خليفة وبرج العرب",
    d:
      block(170, 30, 30) +
      block(178, 14, 62) +
      spire(182, 6, 88, 12) +
      "M262 100L264 26Q300 44 300 100Z" +
      block(262, 3, 80),
  },
  KW: {
    names: "أبراج الكويت",
    d:
      block(198, 4, 94) +
      "M188 52A12 12 0 1 1 212 52A12 12 0 1 1 188 52Z" +
      "M193 30A7 7 0 1 1 207 30A7 7 0 1 1 193 30Z" +
      block(228, 3, 70) +
      "M221 60A9 9 0 1 1 239 60A9 9 0 1 1 221 60Z" +
      block(168, 2, 44),
  },
  QA: {
    names: "متحف الفن الإسلامي وبرج الشعلة",
    d:
      block(150, 60, 22) +
      block(160, 40, 40) +
      block(170, 20, 56) +
      "M270 100V34Q276 18 282 34V100Z" +
      "M272 30Q276 8 280 30Z",
  },
  BH: {
    names: "مركز البحرين التجاري العالمي",
    d:
      "M170 100L178 18Q196 40 194 100Z" +
      "M230 100L222 18Q204 40 206 100Z" +
      rect(186, 40, 28, 3) +
      rect(186, 58, 28, 3) +
      rect(186, 76, 28, 3),
  },
  OM: {
    names: "جامع السلطان قابوس",
    d: mosque(200, 90, 30, 26, 72),
  },
  EG: {
    names: "الأهرامات",
    d: pyramid(120, 110, 70) + pyramid(220, 90, 56) + pyramid(300, 50, 32),
  },
  JO: {
    names: "الخزنة في البتراء",
    d:
      rect(150, 60, 100, 40) +
      "M146 62L200 46L254 62Z" +
      rect(158, 22, 22, 24) +
      rect(220, 22, 22, 24) +
      rect(186, 18, 28, 28) +
      "M184 20L200 4L216 20Z",
  },
  IQ: {
    names: "ملوية سامراء",
    d:
      "M170 100L178 84H222L230 100Z" +
      "M180 84L186 66H214L220 84Z" +
      "M188 66L192 48H208L212 66Z" +
      "M194 48L197 30H203L206 48Z" +
      rect(198, 18, 4, 14),
  },
  YE: {
    names: "شبام حضرموت",
    d:
      block(130, 22, 52) +
      block(154, 18, 66) +
      block(174, 24, 58) +
      block(200, 20, 74) +
      block(222, 26, 60) +
      block(250, 18, 70) +
      block(270, 24, 54),
  },
  SD: {
    names: "أهرامات مروي",
    d:
      pyramid(140, 34, 60) +
      pyramid(178, 30, 52) +
      pyramid(212, 36, 66) +
      pyramid(252, 28, 46),
  },
  MA: {
    names: "مسجد الحسن الثاني",
    d:
      block(120, 120, 22) +
      block(250, 22, 84) +
      block(254, 14, 94) +
      dome(261, 5, 6),
  },
  TN: {
    names: "مدرج الجم",
    d: arches(110, 9, 20, 54),
    evenOdd: true,
  },
  DZ: {
    names: "مقام الشهيد",
    d:
      "M172 100Q178 46 200 4Q190 52 194 100Z" +
      "M228 100Q222 46 200 4Q210 52 206 100Z" +
      rect(182, 56, 36, 5) +
      rect(196, 78, 8, 22),
  },
  LB: {
    names: "الأرزة",
    d:
      block(196, 8, 20) +
      "M150 82H250L200 62Z" +
      "M160 66H240L200 44Z" +
      "M172 50H228L200 28Z" +
      "M184 34H216L200 12Z",
  },
  SY: {
    names: "الجامع الأموي",
    d:
      block(130, 140, 28) +
      dome(200, 22, 72) +
      minaret(144, 80) +
      minaret(252, 70),
  },
  PS: {
    names: "قبة الصخرة",
    d:
      block(150, 100, 34) +
      block(176, 48, 46) +
      dome(200, 28, 54) +
      rect(199, 18, 2, 10),
  },
  LY: {
    names: "قوس ماركوس أوريليوس",
    d: arches(150, 2, 50, 62) + rect(146, 28, 112, 12),
    evenOdd: true,
  },
  TR: {
    names: "الجامع الأزرق",
    d:
      block(140, 120, 26) +
      dome(200, 30, 74) +
      dome(158, 12, 74) +
      dome(242, 12, 74) +
      minaret(118, 84, 5) +
      minaret(132, 72, 5) +
      minaret(263, 72, 5) +
      minaret(277, 84, 5),
  },
  PK: {
    names: "مينار باكستان",
    d:
      "M160 100L172 74H228L240 100Z" +
      "M186 74L194 14H206L214 74Z" +
      dome(200, 7, 14),
  },
  IN: {
    names: "تاج محل",
    d:
      block(150, 100, 40) +
      dome(200, 30, 60) +
      "M196 30L200 14L204 30Z" +
      minaret(124, 66, 6) +
      minaret(270, 66, 6),
  },
  GB: {
    names: "ساعة بيغ بن",
    d:
      block(188, 24, 70) +
      rect(185, 24, 30, 12) +
      "M188 24L200 0L212 24Z" +
      block(90, 96, 24) +
      block(214, 96, 24),
  },
  US: {
    names: "مبنى إمباير ستيت",
    d:
      block(170, 60, 50) +
      block(180, 40, 70) +
      block(188, 24, 82) +
      spire(194, 12, 88, 12),
  },
  FR: {
    names: "برج إيفل",
    d:
      "M168 100Q190 60 196 8H204Q210 60 232 100H218Q208 82 200 82Q192 82 182 100Z" +
      rect(184, 54, 32, 4) +
      rect(192, 28, 16, 3),
  },
  ID: {
    names: "النصب الوطني (موناس)",
    d:
      block(150, 100, 16) +
      "M192 84L196 20H204L208 84Z" +
      "M194 20Q200 0 206 20Z",
  },
  MY: {
    names: "برجا بتروناس",
    d:
      spire(166, 24, 82, 14) +
      block(170, 16, 88) +
      spire(210, 24, 82, 14) +
      block(214, 16, 88) +
      rect(186, 46, 28, 3),
  },
};

export function landmarkOf(country: string | null | undefined) {
  return country ? (LANDMARKS[country.toUpperCase()] ?? null) : null;
}
