/** أوصاف نصوص misc.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./misc";

export const labels: Record<keyof typeof texts, string> = {
  "x.misc.toast.deleted": "رسالة أسفل الشاشة بعد حذف ناجح في أي مكان بالموقع",
  "x.misc.api.busyError":
    "رسالة الخطأ حين لا يرد الخادم لحظيًا (إعادة تشغيل عند النشر أو انشغال)، بعد إعادة المحاولة تلقائيًا",
  "x.misc.api.fallbackError":
    "رسالة خطأ عامة حين يفشل طلب ولا يذكر الخادم سببًا",
  "x.misc.certificate.issueDate":
    "شهادة الأسرة المميزة: عنوان خانة تاريخ الإصدار",
  "x.misc.certificate.sealName":
    "شهادة الأسرة المميزة: الاسم المكتوب على الختم الذهبي",
  "x.misc.certificate.management": "شهادة الأسرة المميزة: عنوان خانة التوقيع",
  "x.misc.certificate.logoAlt":
    "شهادة الأسرة المميزة: وصف صورة الشعار لقارئ الشاشة",
  "x.misc.certificate.starsAria":
    "شهادة الأسرة المميزة: وصف النجوم الخمس لقارئ الشاشة",
  "x.misc.certificate.signatureAlt":
    "شهادة الأسرة المميزة: وصف صورة التوقيع لقارئ الشاشة",
  "x.misc.plates.rice":
    "الرئيسية: اسم صورة صحن من صور الموقع (حين لا توجد منتجات بصور)",
  "x.misc.plates.mutazeez":
    "الرئيسية: اسم صورة صحن من صور الموقع (حين لا توجد منتجات بصور)",
  "x.misc.plates.marqooq":
    "الرئيسية: اسم صورة صحن من صور الموقع (حين لا توجد منتجات بصور)",
  "x.misc.plates.jareesh":
    "الرئيسية: اسم صورة صحن من صور الموقع (حين لا توجد منتجات بصور)",
  "x.misc.plates.fish":
    "الرئيسية: اسم صورة صحن من صور الموقع (حين لا توجد منتجات بصور)",
  "x.misc.brand.huePomegranate":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueHenna":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueClay":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueDates":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueSaffron":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueTurmeric":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueLemon":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueCardamom":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.huePalms":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueBasil":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueMint":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueEmerald":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueTurquoise":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueSea":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueSky":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueIndigo":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueNight":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueLavender":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueViolet":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueBerry":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueTaifRose":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueJujube":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueCoffee":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.hueSand":
    "هوية الأسرة: اسم لون في دوائر الألوان وأول كلمة في اسم الدرجة",
  "x.misc.brand.toneDeep":
    "هوية الأسرة: وصف إضاءة الدرجة (الكلمة الثانية في اسم اللون)",
  "x.misc.brand.toneDark":
    "هوية الأسرة: وصف إضاءة الدرجة (الكلمة الثانية في اسم اللون)",
  "x.misc.brand.toneMedium":
    "هوية الأسرة: وصف إضاءة الدرجة (الكلمة الثانية في اسم اللون)",
  "x.misc.brand.toneBright":
    "هوية الأسرة: وصف إضاءة الدرجة (الكلمة الثانية في اسم اللون)",
  "x.misc.brand.satCalm":
    "هوية الأسرة: وصف تشبع الدرجة (الكلمة الثالثة في اسم اللون)",
  "x.misc.brand.satModerate":
    "هوية الأسرة: وصف تشبع الدرجة (الكلمة الثالثة في اسم اللون)",
  "x.misc.brand.satStrong":
    "هوية الأسرة: وصف تشبع الدرجة (الكلمة الثالثة في اسم اللون)",
  "x.misc.brand.duoSunset": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoEmeraldGold": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoSeaLavender": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoRoseGold": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoPomegranateViolet": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoPalmsTurmeric": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoNightTurquoise": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoClayJujube": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoHennaLemon": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoMintSky": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoBerryIndigo": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.duoDatesBasil": "هوية الأسرة: اسم خلفية متدرجة مميزة",
  "x.misc.brand.motifNajmah": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifDots": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifDiamond": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifWave": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifHexagon": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifSadu": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifNajdi": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifPalm": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifCrescent": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifScale": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifChevron": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifCross": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifSquare": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifTriangle": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifDrop": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifLeaf": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifFlower": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifRings": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifGirih": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifStar12": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifArabesque": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifMashrabiya": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifRosette": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifInterlace": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifLotus": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.motifKufic": "هوية الأسرة: اسم زخرفة",
  "x.misc.brand.arrRegular": "هوية الأسرة: خيار ترتيب الزخرفة",
  "x.misc.brand.arrOverlap": "هوية الأسرة: خيار ترتيب الزخرفة",
  "x.misc.brand.weightThin": "هوية الأسرة: خيار سماكة الزخرفة",
  "x.misc.brand.weightMedium": "هوية الأسرة: خيار سماكة الزخرفة",
  "x.misc.brand.weightWide": "هوية الأسرة: خيار سماكة الزخرفة",
  "x.misc.brand.rotStraight": "هوية الأسرة: خيار ميل الزخرفة",
  "x.misc.brand.rotTilted": "هوية الأسرة: خيار ميل الزخرفة",
  "x.misc.brand.effectSoft": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.effectRaised": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.effectGlow": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.effectGlass": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.effectGold": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.effectCarved": "هوية الأسرة: خيار التأثير",
  "x.misc.brand.scaleSmall": "هوية الأسرة: خيار حجم الزخرفة",
  "x.misc.brand.scaleMedium": "هوية الأسرة: خيار حجم الزخرفة",
  "x.misc.brand.scaleLarge": "هوية الأسرة: خيار حجم الزخرفة",
  "x.misc.familyState.labelComplete":
    "حالة حساب الأسرة: اسم الحالة حين تكتمل الشروط (الشارة والشريط أعلى لوحة الأسرة)",
  "x.misc.familyState.labelTrusted":
    "حالة حساب الأسرة: اسم الحالة حين يُوثَّق مستند الأهلية",
  "x.misc.familyState.labelActive": "حالة حساب الأسرة: اسم الحالة بعد الاعتماد",
  "x.misc.familyState.labelIncomplete":
    "حالة حساب الأسرة: اسم الحالة حين يُطلب استكمال أو ينتهي المستند",
  "x.misc.familyState.labelClosed":
    "حالة حساب الأسرة: اسم الحالة بعد التحول إلى حساب عميل",
  "x.misc.familyState.labelHidden":
    "حالة حساب الأسرة: اسم الحالة حين تخفي الإدارة الأسرة",
  "x.misc.familyState.labelSuspended":
    "حالة حساب الأسرة: اسم الحالة حين يُوقف الحساب",
  "x.misc.familyState.labelReview":
    "حالة حساب الأسرة: اسم الحالة بعد التسجيل وقبل الاعتماد",
  "x.misc.familyState.detailComplete":
    "حالة حساب الأسرة: شرح حالة «مكتمل الشروط» في شريط لوحة الأسرة وتلميح الشارة",
  "x.misc.familyState.detailTrusted": "حالة حساب الأسرة: شرح حالة «موثوق»",
  "x.misc.familyState.detailActive": "حالة حساب الأسرة: شرح حالة «نشط»",
  "x.misc.familyState.detailRejected":
    "حالة حساب الأسرة: شرح «بانتظار إكمال المطلوب» حين تطلب الإدارة استكمالًا",
  "x.misc.familyState.detailClosed":
    "حالة حساب الأسرة: شرح حالة «تحوّلت إلى عميل»",
  "x.misc.familyState.detailHidden":
    "حالة حساب الأسرة: شرح حالة «مخفية مؤقتًا»",
  "x.misc.familyState.detailSuspended": "حالة حساب الأسرة: شرح حالة «موقوف»",
  "x.misc.familyState.detailExpired":
    "حالة حساب الأسرة: شرح «بانتظار إكمال المطلوب» حين ينتهي مستند الأهلية",
  "x.misc.familyState.detailReviewDoc":
    "حالة حساب الأسرة: شرح «تحت المراجعة» حين يكون المستند مرفقًا",
  "x.misc.familyState.detailReviewNoDoc":
    "حالة حساب الأسرة: شرح «تحت المراجعة» دون مستند مرفق",
  "x.misc.title.siteDefault":
    "عنوان تبويب المتصفح: العنوان الافتراضي للصفحات التي ليس لها عنوان خاص",
  "x.misc.title.template":
    "عنوان تبويب المتصفح: قالب عنوان كل صفحة (%s مكان عنوان الصفحة، ويلزم بقاؤه)",
  "x.misc.title.home":
    "عنوان تبويب المتصفح: الصفحة الرئيسية (كاملًا دون القالب)",
  "x.misc.title.login": "عنوان تبويب المتصفح: صفحة تسجيل الدخول",
  "x.misc.title.about": "عنوان تبويب المتصفح: صفحة حكايتنا",
  "x.misc.title.accountDelete": "عنوان تبويب المتصفح: صفحة حذف الحساب",
  "x.misc.title.app": "عنوان تبويب المتصفح: صفحة تحميل التطبيق",
  "x.misc.title.guide": "عنوان تبويب المتصفح: صفحة دليل المستخدم",
  "x.misc.title.invite": "عنوان تبويب المتصفح: صفحة رابط الدعوة",
  "x.misc.title.offers": "عنوان تبويب المتصفح: صفحة العروض",
  "x.misc.title.privacy": "عنوان تبويب المتصفح: صفحة سياسة الخصوصية",
  "x.misc.title.producers": "عنوان تبويب المتصفح: صفحة الأسر المنتجة",
  "x.misc.title.recipeNew": "عنوان تبويب المتصفح: صفحة إضافة طبخة",
  "x.misc.title.recipeEdit": "عنوان تبويب المتصفح: صفحة تعديل طبخة",
  "x.misc.title.recipes":
    "عنوان تبويب المتصفح: صفحة مكتبة الطبخات، وصفحة طبخة غير موجودة",
  "x.misc.title.search": "عنوان تبويب المتصفح: صفحة البحث",
  "x.misc.title.suggestions": "عنوان تبويب المتصفح: صفحة الاقتراحات",
  "x.misc.title.support": "عنوان تبويب المتصفح: صفحة الدعم والتواصل",
  "x.misc.title.table": "عنوان تبويب المتصفح: صفحة مائدة اليوم",
  "x.misc.title.terms": "عنوان تبويب المتصفح: صفحة شروط الاستخدام",
  "x.misc.title.updateApp": "عنوان تبويب المتصفح: صفحة تحديث التطبيق",
  "x.misc.title.courier": "عنوان تبويب المتصفح: لوحة المندوب",
  "x.misc.title.couriers": "عنوان تبويب المتصفح: صفحة دليل المندوبين",
  "x.misc.title.library": "عنوان تبويب المتصفح: مكتبة صور الأسرة",
  "x.misc.title.directory": "عنوان تبويب المتصفح: صفحة دليلي",
  "x.misc.title.me": "عنوان تبويب المتصفح: صفحة معلوماتي",
  "x.misc.title.messages": "عنوان تبويب المتصفح: صفحة المحادثات",
  "x.misc.title.requests": "عنوان تبويب المتصفح: صفحة طلبات العملاء",
  "x.misc.title.notifications": "عنوان تبويب المتصفح: صفحة صندوق الإشعارات",
  "x.misc.title.supportMessages": "عنوان تبويب المتصفح: صفحة رسائلي للإدارة",
  "x.misc.title.subscriptions": "عنوان تبويب المتصفح: صفحة الاشتراكات",
  "x.misc.title.recipe": "عنوان تبويب المتصفح: صفحة طبخة ({title} اسم الطبخة)",
  "x.misc.title.akalat": "عنوان تبويب المتصفح: دليل الأكلات الشعبية",
  "x.misc.title.dish":
    "عنوان تبويب المتصفح: صفحة أكلة شعبية ({name} اسم الأكلة)",
  "x.misc.title.dishMissing": "عنوان تبويب المتصفح: صفحة أكلة شعبية غير موجودة",
  "x.misc.title.certificate":
    "عنوان تبويب المتصفح: صفحة شهادة الأسرة المميزة ({name} اسم الأسرة)",
  "x.misc.title.certificateMissing":
    "عنوان تبويب المتصفح: صفحة شهادة غير موجودة",
  "x.misc.title.browse": "عنوان تبويب المتصفح: صفحة طبخات اليوم دون بحث",
  "x.misc.title.browseCategory":
    "عنوان تبويب المتصفح: طبخات اليوم مفتوحة على قسم ({name} اسم القسم)",
  "x.misc.title.browseFamily":
    "عنوان تبويب المتصفح: طبخات اليوم مفتوحة على منتجات أسرة ({name} اسم الأسرة)",
  "x.misc.title.browseRegion":
    "عنوان تبويب المتصفح: طبخات اليوم مفتوحة على منطقة ({region} اسم المنطقة)",
  "x.misc.title.browseQuery":
    "عنوان تبويب المتصفح: طبخات اليوم بكلمة بحث ({q} كلمة البحث)",
  "x.misc.title.family":
    "عنوان تبويب المتصفح: صفحة الأسرة المنتجة ({name} اسم الأسرة، {city} المدينة)",
  "x.misc.title.familyMissing": "عنوان تبويب المتصفح: صفحة أسرة غير موجودة",
  "x.misc.title.product":
    "عنوان تبويب المتصفح: صفحة المنتج ({name} اسم المنتج، {family} الأسرة، {city} المدينة)",
  "x.misc.title.productMissing": "عنوان تبويب المتصفح: صفحة منتج غير موجود",
  "x.misc.guide.audienceAll":
    "دليل المستخدم ودليل التسجيل: وسم «لمن هذا الفصل» أعلى الفصل",
  "x.misc.guide.audienceCustomers":
    "دليل المستخدم ودليل التسجيل: وسم «لمن هذا الفصل» أعلى الفصل",
  "x.misc.guide.audienceFamilies":
    "دليل المستخدم ودليل التسجيل: وسم «لمن هذا الفصل» أعلى الفصل",
  "x.misc.guide.audienceCouriers":
    "دليل المستخدم ودليل التسجيل: وسم «لمن هذا الفصل» أعلى الفصل",
  "x.misc.guide.shot1Alt":
    "دليل التسجيل: وصف لقطة الشاشة في الخطوة 1 لقارئ الشاشة",
  "x.misc.guide.shot2Alt":
    "دليل التسجيل: وصف لقطة الشاشة في الخطوة 2 لقارئ الشاشة",
  "x.misc.guide.shot3Alt":
    "دليل التسجيل: وصف لقطة الشاشة في الخطوة 3 لقارئ الشاشة",
  "x.misc.guide.shot4Alt":
    "دليل التسجيل: وصف لقطة الشاشة في الخطوة 4 لقارئ الشاشة",
  "x.misc.guide.shot5Alt":
    "دليل التسجيل: وصف لقطة الشاشة في الخطوة 5 لقارئ الشاشة",
};

export const group = "نصوص متفرقة: الأسماء والعناوين";
