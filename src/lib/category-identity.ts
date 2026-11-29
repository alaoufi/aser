/**
 * هوية كل قسم في الرئيسية (طلب المالك 2026-11-29): لون وشكل وزخرفة سدو خاصة به.
 * الألوان من الهوية التراثية (الطوبي والذهبي والزيتي والبني ونيلي السدو)، والأشكال من العمارة النجدية.
 */
export type CategoryShape = "arch" | "dome" | "door" | "parapet";
export type CategoryMotif =
  "triangles" | "diamonds" | "zigzag" | "dots" | "stripes" | "steps";

export type CategoryIdentity = {
  tone: string;
  soft: string;
  shape: CategoryShape;
  motif: CategoryMotif;
};

const identities: Record<string, CategoryIdentity> = {
  // الأكلات الشعبية والتراثية
  "1": { tone: "#9c2f1e", soft: "#f6e3dc", shape: "arch", motif: "triangles" },
  // الأرز والولائم
  "2": { tone: "#9a6a26", soft: "#f6ead3", shape: "dome", motif: "diamonds" },
  // الجريش والقرصان والمرقوق
  "3": { tone: "#6b4423", soft: "#efe3d6", shape: "parapet", motif: "zigzag" },
  // المخبوزات والمعجنات
  "4": { tone: "#b0652a", soft: "#f8e7d6", shape: "door", motif: "dots" },
  // الحلويات الشعبية
  "5": { tone: "#8a3b5a", soft: "#f3e1e8", shape: "dome", motif: "steps" },
  // التمور ومشتقاتها
  "6": { tone: "#5a3418", soft: "#ecdfd2", shape: "arch", motif: "stripes" },
  // السمن والعسل والمنتجات البلدية
  "7": {
    tone: "#a87a0c",
    soft: "#f7eccb",
    shape: "parapet",
    motif: "diamonds",
  },
  // المخللات والمربيات
  "8": { tone: "#5d7a2e", soft: "#e8efda", shape: "door", motif: "zigzag" },
  // البهارات والخلطات المنزلية
  "9": { tone: "#a8471c", soft: "#f6e0d3", shape: "arch", motif: "dots" },
  // القهوة ومستلزماتها
  "10": { tone: "#4a3222", soft: "#ebe1d8", shape: "dome", motif: "triangles" },
  // الأكلات الموسمية
  "11": { tone: "#2f4a6b", soft: "#e0e7f0", shape: "parapet", motif: "steps" },
  // المنتجات الغذائية الأخرى
  "12": { tone: "#4f5d36", soft: "#e9eddf", shape: "door", motif: "stripes" },
  // منتجات الألبان
  "13": { tone: "#3f6a80", soft: "#e0ebf0", shape: "arch", motif: "diamonds" },
  // المشروبات
  "14": { tone: "#2e7a6e", soft: "#dcefeb", shape: "dome", motif: "zigzag" },
};

const fallback: CategoryIdentity[] = [
  { tone: "#4f5d36", soft: "#e9eddf", shape: "arch", motif: "triangles" },
  { tone: "#9c2f1e", soft: "#f6e3dc", shape: "dome", motif: "diamonds" },
  { tone: "#9a6a26", soft: "#f6ead3", shape: "door", motif: "zigzag" },
  { tone: "#6b4423", soft: "#efe3d6", shape: "parapet", motif: "dots" },
];

/** هوية القسم، والقسم الجديد الذي لا هوية له يأخذ واحدة من أربع بترتيبه. */
export function categoryIdentity(id: string, index: number): CategoryIdentity {
  return identities[id] ?? fallback[index % fallback.length];
}
