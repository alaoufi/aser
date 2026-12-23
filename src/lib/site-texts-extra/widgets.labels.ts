/** أوصاف نصوص widgets.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./widgets";

export const labels: Record<keyof typeof texts, string> = {
  "x.widgets.common.allRegions":
    "قوائم اختيار المنطقة (حقول الموقع ومنطقة المائدة): خيار كل المناطق",
  "x.widgets.common.sending": "نموذجا الاقتراح والبلاغ: نص الزر أثناء الإرسال",
  "x.widgets.common.chatsUnreadAria":
    "رابط المحادثات (الرأس وقائمة الجوال والقائمة السفلية): وصفه لقارئ الشاشة مع عدد الرسائل الجديدة ({count} العدد)",
  "x.widgets.forYou.notePersonal":
    "الرئيسية، قسم مقترح لك: الشرح حين تكون المقترحات حسب نشاط العضو",
  "x.widgets.forYou.noteGeneral":
    "الرئيسية، قسم مقترح لك: الشرح قبل أن يكون للعضو نشاط",
  "x.widgets.location.pickRegion":
    "حقول المنطقة والمدينة: أول خيار في قائمة المنطقة حين تكون مطلوبة",
  "x.widgets.location.pickRegionFirst":
    "حقول المنطقة والمدينة: قائمة المدينة قبل اختيار المنطقة",
  "x.widgets.location.pickCity":
    "حقول المنطقة والمدينة: أول خيار في قائمة المدينة حين تكون مطلوبة",
  "x.widgets.location.allCities": "حقول المنطقة والمدينة: خيار كل المدن",
  "x.widgets.mobileNav.summaryAria":
    "قائمة الجوال: اسم زر فتح القائمة لقارئ الشاشة",
  "x.widgets.mobileNav.navAria": "قائمة الجوال: اسم القائمة لقارئ الشاشة",
  "x.widgets.logout.failed": "زر الخروج: رسالة تعذر تسجيل الخروج",
  "x.widgets.logout.busy": "زر الخروج: نصه أثناء الخروج",
  "x.widgets.logout.label": "زر الخروج في القائمة",
  "x.widgets.suggest.bodyLabel": "نموذج الاقتراح: عنوان خانة الاقتراح",
  "x.widgets.suggest.nameLabel": "نموذج الاقتراح: عنوان خانة الاسم للزائر",
  "x.widgets.suggest.contactLabel":
    "نموذج الاقتراح: عنوان خانة وسيلة التواصل للزائر",
  "x.widgets.suggest.submit": "نموذج الاقتراح: زر الإرسال",
  "x.widgets.stars.none": "النجوم: نص بلا تقييمات (ظاهر ولقارئ الشاشة)",
  "x.widgets.stars.aria":
    "النجوم: وصفها لقارئ الشاشة بلا عدد المقيّمين ({value} التقييم)",
  "x.widgets.stars.ariaCount":
    "النجوم: وصفها لقارئ الشاشة مع عدد المقيّمين ({value} التقييم، {count} العدد)",
  "x.widgets.stars.count":
    "النجوم: التقييم وعدد المقيّمين بجانبها ({value} التقييم، {count} العدد)",
  "x.widgets.todayTable.dishCount":
    "مائدة اليوم: عدد الأطباق بعد رابط فتح المائدة كاملة ({count} العدد)",
  "x.widgets.registerGuide.name":
    "دليل التسجيل: اسم القسم والكتاب لقارئ الشاشة",
  "x.widgets.registerGuide.title": "دليل التسجيل: عنوان الغلاف",
  "x.widgets.registerGuide.lead": "دليل التسجيل: السطر تحت عنوان الغلاف",
  "x.widgets.registerGuide.backTitle": "دليل التسجيل: عنوان الغلاف الخلفي",
  "x.widgets.registerGuide.backLead": "دليل التسجيل: نص الغلاف الخلفي",
  "x.widgets.registerGuide.toggleClose": "صفحة التسجيل: زر الدليل وهو مفتوح",
  "x.widgets.registerGuide.toggleOpen": "صفحة التسجيل: زر الدليل وهو مغلق",
  "x.widgets.guideBook.name": "دليل المستخدم: اسم الكتاب لقارئ الشاشة",
  "x.widgets.guideBook.title": "دليل المستخدم: عنوان الغلاف",
  "x.widgets.guideBook.lead": "دليل المستخدم: السطر تحت عنوان الغلاف",
  "x.widgets.guideBook.backTitle": "دليل المستخدم: عنوان الغلاف الخلفي",
  "x.widgets.guideBook.backLead": "دليل المستخدم: نص الغلاف الخلفي",
  "x.widgets.guideBook.backLink": "دليل المستخدم: رابط الغلاف الخلفي",
  "x.widgets.guideBook.posCover":
    "كتاب الدليل: موضع القارئ لقارئ الشاشة عند الغلاف",
  "x.widgets.guideBook.posBack":
    "كتاب الدليل: موضع القارئ لقارئ الشاشة عند الغلاف الخلفي",
  "x.widgets.guideBook.posPage":
    "كتاب الدليل: موضع القارئ على الجوال ({page} الصفحة، {total} عدد الصفحات)",
  "x.widgets.guideBook.posPages":
    "كتاب الدليل: موضع القارئ في العرض المزدوج ({first} و{second} الصفحتان، {total} عدد الصفحات)",
  "x.widgets.guideBook.modeBook": "كتاب الدليل: زر العودة لعرض الكتاب",
  "x.widgets.guideBook.modeFlat": "كتاب الدليل: زر عرض الدليل نصًّا متصلًا",
  "x.widgets.guideBook.roleDescription": "كتاب الدليل: نوع العنصر لقارئ الشاشة",
  "x.widgets.guideBook.controlsAria":
    "كتاب الدليل: اسم أزرار التقليب لقارئ الشاشة",
  "x.widgets.guideBook.version":
    "كتاب الدليل: رقم الإصدار على الغلاف ({version} الرقم)",
  "x.widgets.guideBook.chapterNo":
    "كتاب الدليل: رقم الفصل أعلى صفحته ({n} الرقم)",
  "x.widgets.account.mine": "رابط الحساب في القائمة للمسجّل",
  "x.widgets.account.login": "رابط الحساب في القائمة لغير المسجّل",
  "x.widgets.account.greeting": "قائمة الجوال: التحية قبل اسم صاحب الحساب",
  "x.widgets.share.copiedFor":
    "قائمة المشاركة: رسالة نسخ الرابط لتطبيق ({app} اسم التطبيق)",
  "x.widgets.share.copied": "قائمة المشاركة: رسالة نسخ الرابط",
  "x.widgets.share.longPress": "قائمة المشاركة: رسالة تعذر النسخ التلقائي",
  "x.widgets.share.whatsapp": "قائمة المشاركة: واتساب",
  "x.widgets.share.telegram": "قائمة المشاركة: تيليجرام",
  "x.widgets.share.facebook": "قائمة المشاركة: فيسبوك",
  "x.widgets.share.twitter": "قائمة المشاركة: تويتر / X",
  "x.widgets.share.snapchat": "قائمة المشاركة: سناب شات",
  "x.widgets.share.tiktok": "قائمة المشاركة: تيك توك",
  "x.widgets.share.instagram": "قائمة المشاركة: إنستغرام",
  "x.widgets.share.listAria": "قائمة المشاركة: اسم القائمة لقارئ الشاشة",
  "x.widgets.share.withImage": "قائمة المشاركة: زر المشاركة بالصورة والرابط",
  "x.widgets.share.copyLink": "قائمة المشاركة: زر نسخ الرابط",
  "x.widgets.share.qr": "قائمة المشاركة: زر رمز QR",
  "x.widgets.share.qrAlt": "قائمة المشاركة: وصف صورة رمز QR",
  "x.widgets.aboutTicker.aria": "شريط النبذة المتحرك: اسمه لقارئ الشاشة",
  "x.widgets.aboutTicker.play": "شريط النبذة المتحرك: زر تشغيل الحركة",
  "x.widgets.aboutTicker.pause": "شريط النبذة المتحرك: زر إيقاف الحركة",
  "x.widgets.bottomNav.aria": "القائمة السفلية للجوال: اسمها لقارئ الشاشة",
  "x.widgets.bottomNav.home": "القائمة السفلية للجوال: الرئيسية",
  "x.widgets.bottomNav.directory": "القائمة السفلية للجوال: دليلي",
  "x.widgets.bottomNav.order": "القائمة السفلية للجوال: زر (+) للعميل والزائر",
  "x.widgets.bottomNav.addProduct": "القائمة السفلية للجوال: زر (+) للأسرة",
  "x.widgets.bottomNav.myOrders": "القائمة السفلية للجوال: زر (+) للمندوب",
  "x.widgets.bottomNav.chats": "القائمة السفلية للجوال: المحادثات",
  "x.widgets.bottomNav.account": "القائمة السفلية للجوال: حسابي للمسجّل",
  "x.widgets.bottomNav.login": "القائمة السفلية للجوال: دخول لغير المسجّل",
  "x.widgets.verified.aria": "شارة متجر موثّق: وصفها لقارئ الشاشة",
  "x.widgets.understood.pickDish": "فهمنا طلبك: بعد سؤال الأكلة",
  "x.widgets.understood.pickRegion": "فهمنا طلبك: بعد سؤال المكان",
  "x.widgets.understood.priceNote":
    "فهمنا طلبك: ملاحظة الأسعار (تليها «لعددكم» و«ضمن ميزانيتك» ثم نقطة)",
  "x.widgets.understood.forCount":
    "فهمنا طلبك: تكملة ملاحظة الأسعار حين يذكر عدد الأشخاص",
  "x.widgets.understood.withinBudget":
    "فهمنا طلبك: تكملة ملاحظة الأسعار حين تذكر الميزانية",
  "x.widgets.understood.learnAbout": "فهمنا طلبك: قبل روابط صفحات الأكلات",
  "x.widgets.report.errReason": "البلاغ: رسالة طول السبب",
  "x.widgets.report.errLogin": "البلاغ: رسالة لزوم تسجيل الدخول",
  "x.widgets.report.errSend": "البلاغ: رسالة تعذر الإرسال",
  "x.widgets.report.errConfirm": "البلاغ: رسالة تعذر تأكيد الاستلام",
  "x.widgets.report.success": "البلاغ: رسالة نجاح الإرسال",
  "x.widgets.report.errNetwork": "البلاغ: رسالة تعذر الاتصال",
  "x.widgets.report.toggleProduct": "صفحة المنتج: زر فتح البلاغ",
  "x.widgets.report.toggleFamily": "صفحة الأسرة: زر فتح البلاغ",
  "x.widgets.report.reasonLabel": "البلاغ: عنوان خانة السبب",
  "x.widgets.report.placeholder": "البلاغ: النص الإرشادي داخل خانة السبب",
  "x.widgets.report.hint": "البلاغ: التوضيح تحت خانة السبب",
  "x.widgets.report.submit": "البلاغ: زر الإرسال",
  "x.widgets.welcome.closeAria": "ترحيب الأسرة: اسم زر الإغلاق لقارئ الشاشة",
  "x.widgets.welcome.linksAria":
    "ترحيب الأسرة: اسم قائمة الاختصارات لقارئ الشاشة",
  "x.widgets.mineBar.aria":
    "شريط «اعرض لي» أعلى التصفح والعروض: اسمه لقارئ الشاشة",
  "x.widgets.minePrompt.saving": "شريط «اعرض لي»: زر حفظ الخيارات أثناء الحفظ",
  "x.widgets.push.enableFailed": "شريط تفعيل الإشعارات: رسالة تعذر التفعيل",
  "x.widgets.notif.now": "جرس الإشعارات: وقت الإشعار قبل أقل من دقيقة",
  "x.widgets.notif.minutesAgo":
    "جرس الإشعارات: وقت الإشعار بالدقائق ({n} العدد)",
  "x.widgets.notif.hoursAgo": "جرس الإشعارات: وقت الإشعار بالساعات ({n} العدد)",
  "x.widgets.visits.aria": "إحصاءات الزوار أسفل الصفحة: اسمها لقارئ الشاشة",
  "x.widgets.visits.today": "إحصاءات الزوار أسفل الصفحة: زوار اليوم",
  "x.widgets.visits.total": "إحصاءات الزوار أسفل الصفحة: إجمالي الزوار",
  "x.widgets.visits.online": "إحصاءات الزوار أسفل الصفحة: المتواجدون الآن",
  "x.widgets.visits.views":
    "عدد المشاهدات في صفحة المنتج والأسرة وبطاقة المنتج ({n} العدد)",
  "x.widgets.visits.familyViews":
    "صفحة الأسرة: مشاهدات الصفحة ومنتجاتها ({views} للصفحة، {products} للمنتجات)",
  "x.widgets.ui.askPrice": "بطاقة المنتج ومائدة اليوم: بدل السعر حين لا سعر",
  "x.widgets.ui.priceSar":
    "بطاقة المنتج ومائدة اليوم: السعر بالريال ({price} المبلغ)",
  "x.widgets.ui.emptyTitle": "حالة لا توجد نتائج: العنوان الافتراضي",
  "x.widgets.ui.emptyText": "حالة لا توجد نتائج: النص الافتراضي",
  "x.widgets.ui.delivery": "بطاقة الأسرة: وسم التوصيل متاح",
  "x.widgets.ui.pickup": "بطاقة الأسرة: وسم الاستلام بالتنسيق",
  "x.widgets.ui.viewAll": "عناوين الأقسام: رابط عرض الكل الافتراضي",
  "x.widgets.template.classic": "اختيار شكل الموقع: القالب الكلاسيكي",
  "x.widgets.template.najdi": "اختيار شكل الموقع: قالب الباب النجدي",
  "x.widgets.template.modern": "اختيار شكل الموقع: القالب الحديث",
  "x.widgets.template.gate": "اختيار شكل الموقع: قالب البوابة والمائدة",
  "x.widgets.ads.hide": "الإعلان: زر ✕ لإخفائه (اسمه وتلميحه)",
  "x.widgets.adminLink.opening": "زر لوحة الإدارة في القائمة: نصه أثناء الفتح",
  "x.widgets.adminLink.label": "زر لوحة الإدارة في قائمة الحساب",
  "x.widgets.najdiDoor.aria": "القالب النجدي: وصف رسمة الباب لقارئ الشاشة",
  "x.widgets.saveToast.saved": "رسالة ✓ أسفل الشاشة بعد الحفظ: النص الافتراضي",
  "x.widgets.msgAlert.openAll":
    "تنبيه رسالة جديدة: زر الفتح حين تكون أكثر من محادثة",
  "x.widgets.msgAlert.openOne": "تنبيه رسالة جديدة: زر الفتح لمحادثة واحدة",
  "x.widgets.regionPicker.aria": "مائدة اليوم: اسم قائمة المنطقة لقارئ الشاشة",
  "x.widgets.navProgress.aria": "شريط التقدم أعلى الصفحة: اسمه لقارئ الشاشة",
  "x.widgets.map.unsupported": "الخريطة: رسالة أن المتصفح لا يدعم تحديد الموقع",
  "x.widgets.map.denied": "الخريطة: رسالة تعذر الوصول لموقع الجهاز",
};

export const group = "مكوّنات الواجهة العامة";
