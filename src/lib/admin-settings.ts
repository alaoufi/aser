/**
 * «الإعدادات» بتبويبات في لوحة الإدارة (قرار المالك 2026-12-01): قيم كانت مثبتة في الكود صارت
 * تُعدَّل من اللوحة. كل إعداد بقيمته الافتراضية (القيمة القديمة نفسها) وحدوده، فلا يتغير شيء حتى يُعدَّل.
 * الخادم يقرؤها من src/server/admin-settings.ts.
 */
/** «sms» تبويب الرسائل النصية للمدير العام (يُضاف في الواجهة لمن يملكه، لا في SETTING_TABS). */
export type SettingTab =
  "general" | "home" | "orders" | "ratings" | "auth" | "sms";
export const SETTING_TABS: { id: SettingTab; label: string }[] = [
  { id: "general", label: "عام" },
  { id: "home", label: "الصفحة الرئيسية" },
  { id: "orders", label: "الطلبات والاستلام" },
  { id: "ratings", label: "التقييم والشهادة" },
  { id: "auth", label: "الدخول والتحقق" },
];

type Def = {
  tab: SettingTab;
  label: string;
  help: string;
  unit?: string;
} & (
  | {
      type: "int";
      min: number;
      max: number;
      default: number;
      /** قائمة منسدلة بقيم ثابتة بدل خانة الكتابة (طلب المالك 2026-12-01). */
      choices?: number[];
    }
  | { type: "bool"; default: boolean }
);

export const SETTINGS = {
  // سطر السجل التجاري في ذيل كل الصفحات لتوثيق النشاط في Meta (موافقة المالك 2026-12-13).
  "footer.legal": {
    tab: "general",
    type: "bool",
    label: "سطر السجل التجاري في أسفل الموقع",
    help: "يظهر في أسفل كل الصفحات. نصه من «نصوص الموقع ← أسفل الموقع».",
    default: true,
  },
  // مؤشرات قد تُقرأ ضعفًا تُخفى افتراضيًا وتُظهر من هنا (خطة التحسين، قرار المالك 2026-12-15).
  "footer.stats": {
    tab: "general",
    type: "bool",
    label: "إظهار إحصائيات المنصة وعدادات الزوار للجميع",
    help: "مفعّل: يراها الجميع أسفل الصفحات. مطفأ: تختفي عن الزوار والأعضاء والأسر. أعضاء الإدارة يرونها في الحالتين (عدد الأسر والمنتجات والطلبات المنفّذة، والزوار اليوم والإجمالي والمتواجدون الآن).",
    default: false,
  },
  // ظاهر افتراضيًا من جديد (طلب المالك 2026-12-16: «رقم النسخة مختفي»).
  "footer.version": {
    tab: "general",
    type: "bool",
    label: "رقم الإصدار أسفل الصفحات",
    help: "يظهر أسفل كل الصفحات. ويبقى في لوحة الإدارة وفحص الصحة. التغيير يظهر بعد تحديث الصفحة خلال دقيقة.",
    default: true,
  },
  // دعوة تثبيت التطبيق من المتصفح (طلب المالك 2026-12-18: «اهتم بنشر التطبيقات والموقع على المتصفحات»).
  "app.installPrompt": {
    tab: "general",
    type: "bool",
    label: "دعوة تثبيت التطبيق في المتصفح",
    help: "بطاقة صغيرة أسفل الصفحة بعد قليل من التصفح: Google Play على أندرويد، وApp Store أو «إضافة إلى الشاشة الرئيسية» على آيفون، والتثبيت المباشر في كروم وإيدج. «لاحقًا» يخفيها أسبوعين.",
    default: true,
  },
  // أقسام أعلى الرئيسية تُخفى وتُظهر من الإدارة (طلب المالك 2026-12-12).
  "home.gate": {
    tab: "home",
    type: "bool",
    label: "البوابة (الصحون أعلى الرئيسية)",
    help: "صور الأطباق المتحركة أول الصفحة الرئيسية.",
    default: true,
  },
  "home.table": {
    tab: "home",
    type: "bool",
    label: "مائدة اليوم",
    help: "أطباق اليوم الجاهزة تحت البوابة.",
    default: true,
  },
  "home.availability": {
    tab: "home",
    type: "bool",
    label: "زرا «متوفر الآن» و«اطلب الآن»",
    help: "الزران بجانب البوابة (وتحتها على الجوال).",
    default: true,
  },
  // الأسر المنتجة هي الأساس في الرئيسية (طلب المالك 2026-12-13): مربعات أكثر، وتحتها قائمة.
  "home.familyCards": {
    tab: "home",
    type: "int",
    label: "عدد مربعات الأسر المنتجة",
    help: "بطاقات الأسر في الرئيسية؛ أسر المنطقة أولًا ثم من يشحن للمملكة.",
    unit: "أسرة",
    min: 3,
    max: 24,
    default: 12,
    choices: [6, 9, 12, 18, 24],
  },
  // مفتاح جديد مطفأ افتراضيًا (طلب المالك 2026-12-18: «أريد إخفاء قائمة الأسر المنتجة»)؛ القيمة
  // المحفوظة للمفتاح القديم home.familyList لا تُظهرها من جديد.
  "home.familyMenu": {
    tab: "home",
    type: "bool",
    label: "قائمة الأسر المنتجة",
    help: "قائمة منسدلة تحت المربعات: اسم الأسرة ومنتجاتها والمنطقة والمدينة.",
    default: false,
  },
  "home.recipesAd": {
    tab: "home",
    type: "bool",
    label: "إعلان مكتبة أكلات جدتنا",
    help: "إعلان متحرك تحت بطاقات الأسر يدعو لتصفح المكتبة وإضافة طبخة.",
    default: true,
  },
  // «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18): رسائل الأسرة لقائمتها في اليوم.
  "interest.perDay": {
    tab: "general",
    type: "int",
    label: "رسائل الأسرة لقائمة المهتمين في اليوم",
    help: "كم رسالة تستطيع كل أسرة أن ترسلها لقائمة المهتمين معها في اليوم (بتوقيت الرياض).",
    unit: "رسالة",
    min: 1,
    max: 10,
    default: 1,
    choices: [1, 2, 3, 5],
  },
  "home.forYou": {
    tab: "home",
    type: "bool",
    label: "«مقترح لك»",
    help: "اقتراحات للعضو حسب طلباته وتقييماته وما تصفحه.",
    default: true,
  },
  "order.cancelMinutes": {
    tab: "orders",
    type: "int",
    label: "مهلة إلغاء الطلب بعد الاتفاق",
    help: "يستطيع العميل أو الأسرة إلغاء الطلب وحده خلالها، وبعدها بالاتفاق فقط.",
    unit: "دقيقة",
    min: 1,
    max: 120,
    default: 10,
  },
  "receipt.windowDays": {
    tab: "orders",
    type: "int",
    label: "مدة سؤال الاستلام والتقييم",
    help: "بعد الاتفاق يُسأل العميل «هل استلمت طلبك؟» ويُذكَّر طوال هذه المدة حتى يؤكد ويقيّم.",
    unit: "يوم",
    min: 1,
    max: 60,
    default: 14,
  },
  "receipt.reminders": {
    tab: "orders",
    type: "bool",
    label: "التذكير اليومي بالإشعار",
    help: "إشعار مرة في اليوم للعميل حتى يؤكد الاستلام ويقيّم، وللأسرة بعد تأكيده حتى تقيّمه.",
    default: true,
  },
  "receipt.remindFrom": {
    tab: "orders",
    type: "int",
    label: "أول ساعة للتذكير",
    help: "بتوقيت الرياض. لا تُرسل التذكيرات قبلها.",
    unit: "ساعة",
    min: 0,
    max: 23,
    default: 9,
  },
  "receipt.remindTo": {
    tab: "orders",
    type: "int",
    label: "آخر ساعة للتذكير",
    help: "بتوقيت الرياض. لا تُرسل التذكيرات من هذه الساعة فما بعد.",
    unit: "ساعة",
    min: 1,
    max: 24,
    default: 21,
  },
  "receipt.snoozeHours": {
    tab: "orders",
    type: "int",
    label: "تأجيل السؤال بعد «لم أستلمه بعد»",
    help: "يعود السؤال والتذكير بعد هذه المدة.",
    unit: "ساعة",
    min: 1,
    max: 72,
    default: 20,
  },
  "certificate.ratings": {
    tab: "ratings",
    type: "int",
    label: "تقييمات شهادة التميز",
    help: "عدد التقييمات اللازم للشهادة، وكلها 5 نجوم. إن غيّرته فعدّل «نص الشهادة» في «نصوص الموقع» ليطابقه.",
    unit: "تقييم",
    min: 3,
    max: 100,
    default: 10,
  },
  // الشهادة بتقييمات الطلبات المُسلَّمة فقط افتراضيًا (قرار المالك 2026-12-13)، أو بكل التقييمات.
  "certificate.dealtOnly": {
    tab: "ratings",
    type: "bool",
    label: "الشهادة لمن تعامل مع الأسرة فقط",
    help: "مفعّل: تُحسب للشهادة تقييمات الطلبات المُسلَّمة فقط. موقوف: تُحسب كل التقييمات، ومنها التقييم بلا طلب.",
    default: true,
  },
  "otp.attemptsPerCode": {
    tab: "auth",
    type: "int",
    label: "محاولات إدخال الرمز الواحد",
    help: "بعدها يلزم طلب رمز جديد.",
    unit: "محاولة",
    min: 3,
    max: 10,
    default: 5,
  },
  "otp.length": {
    tab: "sms",
    type: "int",
    label: "عدد أرقام رمز التحقق",
    help: "يسري على الرموز الجديدة. الأطول أأمن من التخمين.",
    unit: "أرقام",
    min: 4,
    max: 8,
    default: 4,
    choices: [4, 5, 6, 7, 8],
  },
  "otp.whatsapp": {
    tab: "sms",
    type: "bool",
    label: "رمز التحقق عبر واتساب",
    help: "يظهر للعضو عند إنشاء الحساب و«نسيت كلمة المرور» خيار «واتساب» أو «رسالة نصية». يحتاج ضبط WhatsApp في الخادم، ويُفعَّل بعد نجاح الاختبار الحقيقي.",
    default: false,
  },
  "otp.whatsappAttempts": {
    tab: "auth",
    type: "int",
    label: "محاولات رمز واتساب الواحد",
    help: "بعدها يُرفض الرمز ولو أُدخل صحيحًا، ويلزم طلب رمز جديد.",
    unit: "محاولة",
    min: 3,
    max: 10,
    default: 5,
  },
  "otp.whatsappLockMinutes": {
    tab: "auth",
    type: "int",
    label: "مدة قفل الجوال بعد 10 محاولات فاشلة لرمز واتساب",
    help: "لا رمز جديد ولا تحقق للجوال خلالها، من أي قناة.",
    unit: "دقيقة",
    min: 10,
    max: 240,
    default: 30,
  },
  "otp.dailyPerPhone": {
    tab: "auth",
    type: "int",
    label: "محاولات الإدخال اليومية للجوال الواحد",
    help: "من كل الأجهزة معًا. الرمز أربعة أرقام، فالأقل أأمن من التخمين.",
    unit: "محاولة",
    min: 5,
    max: 50,
    default: 15,
  },
} satisfies Record<string, Def>;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValues = {
  [K in SettingKey]: (typeof SETTINGS)[K]["default"] extends boolean
    ? boolean
    : number;
};
export const SETTING_DEFAULTS = Object.fromEntries(
  Object.entries(SETTINGS).map(([k, d]) => [k, d.default]),
) as SettingValues;

/** قيمة مخزنة (نص) إلى قيمة الإعداد، والقيمة الافتراضية إن كانت غير صالحة. */
export function parseSetting(key: SettingKey, raw: string | null | undefined) {
  const d = SETTINGS[key] as Def;
  if (raw == null) return d.default;
  if (d.type === "bool")
    return raw === "on" ? true : raw === "off" ? false : d.default;
  const n = Number(raw);
  return Number.isInteger(n) &&
    n >= d.min &&
    n <= d.max &&
    (!d.choices || d.choices.includes(n))
    ? n
    : d.default;
}

/** صفحات الإعدادات القائمة: تظهر روابطها في تبويب «عام». */
export const GENERAL_LINKS = [
  {
    to: "/admin/template",
    label: "قالب الموقع",
    help: "الكلاسيكي أو الباب النجدي.",
  },
  {
    to: "/admin/texts",
    label: "نصوص الموقع",
    help: "كل كلمة وجملة تظهر للزوار.",
  },
  {
    to: "/admin/views",
    label: "المشاهدات والزوار",
    help: "إظهار عدد الزوار للعامة أو إخفاؤه.",
  },
  {
    to: "/admin/app",
    label: "تطبيق الجوال",
    help: "روابط التطبيق في المتاجر.",
  },
  {
    to: "/admin/menu-layout",
    label: "ترتيب القوائم",
    help: "ترتيب قوائم الموقع واللوحة.",
  },
  {
    to: "/admin/product-fields",
    label: "حقول النماذج",
    help: "حقول نموذج المنتج.",
  },
];
