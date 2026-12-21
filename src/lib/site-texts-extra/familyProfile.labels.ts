/** أوصاف نصوص familyProfile.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./familyProfile";

export const labels: Record<keyof typeof texts, string> = {
  "x.familyProfile.common.saving": "لوحة الأسرة: نص زر الحفظ أثناء الحفظ",
  "x.familyProfile.common.deliveryFeeOptional":
    "مناطق التوصيل ونطاق التغطية: عنوان حقل رسوم التوصيل",
  "x.familyProfile.profile.docType.producerCertificate":
    "بيانات الأسرة: نوع المرفق «شهادة أسرة منتجة» في قائمة أنواع المستندات",
  "x.familyProfile.profile.docType.nationalId":
    "بيانات الأسرة: نوع المرفق «صورة الهوية الوطنية» في قائمة أنواع المستندات",
  "x.familyProfile.profile.docType.freelance":
    "بيانات الأسرة: نوع المرفق «وثيقة عمل حر» في قائمة أنواع المستندات",
  "x.familyProfile.profile.docType.commercialRegistration":
    "بيانات الأسرة: نوع المرفق «سجل تجاري» في قائمة أنواع المستندات",
  "x.familyProfile.profile.docType.otherDocument":
    "بيانات الأسرة: نوع المرفق «شهادة أو مستند آخر» في قائمة أنواع المستندات",
  "x.familyProfile.profile.issue.categoriesLabel":
    "تسجيل الأسرة: اسم حقل الأقسام في رسالة النواقص",
  "x.familyProfile.profile.issue.categoriesReason":
    "تسجيل الأسرة: سبب نقص الأقسام في رسالة النواقص",
  "x.familyProfile.profile.tradeName":
    "بيانات الأسرة: عنوان حقل الاسم التجاري (ويظهر في رسالة النواقص)",
  "x.familyProfile.profile.error.pickCategory":
    "تسجيل الأسرة: خطأ عدم اختيار أي قسم",
  "x.familyProfile.profile.error.fileType":
    "بيانات الأسرة: خطأ نوع أو حجم المرفق",
  "x.familyProfile.profile.success.registered":
    "تسجيل الأسرة: رسالة نجاح التسجيل",
  "x.familyProfile.profile.success.savedVisible":
    "بيانات الأسرة: رسالة الحفظ لأسرة معتمدة",
  "x.familyProfile.profile.success.savedReview":
    "بيانات الأسرة: رسالة الحفظ والإرسال للمراجعة",
  "x.familyProfile.profile.loadingAccount": "بيانات الأسرة: رسالة تحميل الحساب",
  "x.familyProfile.profile.coverageLink":
    "لوحة الأسرة: زر الانتقال لنطاق التغطية",
  "x.familyProfile.profile.titleRegister": "تسجيل الأسرة: عنوان الصفحة",
  "x.familyProfile.profile.titleData": "بيانات الأسرة: عنوان النموذج",
  "x.familyProfile.profile.intro": "بيانات الأسرة: سطر توضيحي تحت العنوان",
  "x.familyProfile.profile.loadingData": "بيانات الأسرة: رسالة تحميل البيانات",
  "x.familyProfile.profile.tradeNameHint":
    "بيانات الأسرة: توضيح حقل الاسم التجاري",
  "x.familyProfile.profile.realName": "بيانات الأسرة: عنوان حقل الاسم الحقيقي",
  "x.familyProfile.profile.realNameHint":
    "بيانات الأسرة: توضيح حقل الاسم الحقيقي",
  "x.familyProfile.profile.nationalId": "بيانات الأسرة: عنوان حقل رقم الهوية",
  "x.familyProfile.profile.phone": "بيانات الأسرة: عنوان حقل رقم الجوال",
  "x.familyProfile.profile.phoneVerified":
    "بيانات الأسرة: توضيح تحت رقم الجوال",
  "x.familyProfile.profile.docTypeLabel":
    "بيانات الأسرة: عنوان قائمة نوع المرفق",
  "x.familyProfile.profile.fileLabel": "بيانات الأسرة: عنوان حقل رفع الملف",
  "x.familyProfile.profile.fileHint": "بيانات الأسرة: توضيح حقل رفع الملف",
  "x.familyProfile.profile.viewDocument":
    "بيانات الأسرة: رابط عرض المرفق المحفوظ",
  "x.familyProfile.profile.workLocationLegend":
    "بيانات الأسرة: عنوان قسم موقع العمل",
  "x.familyProfile.profile.workLocationLabel":
    "بيانات الأسرة: عنوان حقل موقع العمل",
  "x.familyProfile.profile.privacyNote":
    "بيانات الأسرة: ملاحظة الخصوصية تحت موقع العمل",
  "x.familyProfile.profile.categoriesLegend":
    "تسجيل الأسرة: عنوان اختيار الأقسام",
  "x.familyProfile.profile.categoriesHint":
    "تسجيل الأسرة: توضيح تحت اختيار الأقسام",
  "x.familyProfile.profile.extrasSummary":
    "بيانات الأسرة: عنوان قسم التفاصيل الإضافية القابل للفتح",
  "x.familyProfile.profile.documentNumber":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رقم المستند",
  "x.familyProfile.profile.whatsapp":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل واتساب",
  "x.familyProfile.profile.neighborhood":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل الحي",
  "x.familyProfile.profile.description":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل النبذة",
  "x.familyProfile.profile.save": "بيانات الأسرة: زر الحفظ لأسرة معتمدة",
  "x.familyProfile.profile.saveAndReview":
    "بيانات الأسرة: زر الحفظ والإرسال للمراجعة",
  "x.familyProfile.categories.error.pickOne":
    "أقسام منتجاتي: خطأ عدم اختيار أي قسم",
  "x.familyProfile.categories.error.cancelled":
    "أقسام منتجاتي: رسالة إلغاء حذف قسم عليه منتجات",
  "x.familyProfile.categories.saved": "أقسام منتجاتي: رسالة نجاح الحفظ",
  "x.familyProfile.categories.title": "لوحة الأسرة: عنوان بطاقة أقسام منتجاتي",
  "x.familyProfile.categories.hint": "أقسام منتجاتي: التوضيح تحت العنوان",
  "x.familyProfile.categories.save": "أقسام منتجاتي: زر الحفظ",
  "x.familyProfile.dashboard.myPageLink":
    "لوحة الأسرة: رابط صفحة الأسرة العامة أعلى اللوحة",
  "x.familyProfile.dashboard.logoutError": "لوحتي: تنبيه تعذر تسجيل الخروج",
  "x.familyProfile.dashboard.logout": "لوحتي: زر تسجيل الخروج",
  "x.familyProfile.dashboard.couriersBefore":
    "لوحة الأسرة: الجملة قبل رابط صفحة المندوبين",
  "x.familyProfile.dashboard.couriersLink":
    "لوحة الأسرة: نص رابط صفحة المندوبين",
  "x.familyProfile.dashboard.couriersAfter":
    "لوحة الأسرة: ما بعد رابط صفحة المندوبين (نقطة نهاية الجملة)",
  "x.familyProfile.advanced.platform.instagram":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «إنستغرام»",
  "x.familyProfile.advanced.platform.tiktok":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «تيك توك»",
  "x.familyProfile.advanced.platform.snapchat":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «سناب شات»",
  "x.familyProfile.advanced.platform.x":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «إكس»",
  "x.familyProfile.advanced.platform.telegram":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «تيليغرام»",
  "x.familyProfile.advanced.platform.website":
    "بيانات الأسرة (تفاصيل إضافية): عنوان حقل رابط «الموقع الإلكتروني»",
  "x.familyProfile.advanced.day.sun":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الأحد»",
  "x.familyProfile.advanced.day.mon":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الاثنين»",
  "x.familyProfile.advanced.day.tue":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الثلاثاء»",
  "x.familyProfile.advanced.day.wed":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الأربعاء»",
  "x.familyProfile.advanced.day.thu":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الخميس»",
  "x.familyProfile.advanced.day.fri":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «الجمعة»",
  "x.familyProfile.advanced.day.sat":
    "بيانات الأسرة (أوقات استقبال الطلبات): يوم «السبت»",
  "x.familyProfile.advanced.socialLegend":
    "بيانات الأسرة (تفاصيل إضافية): عنوان قسم روابط التواصل",
  "x.familyProfile.advanced.socialHint":
    "بيانات الأسرة (تفاصيل إضافية): توضيح روابط التواصل",
  "x.familyProfile.advanced.hoursLegend":
    "بيانات الأسرة (تفاصيل إضافية): عنوان قسم أوقات استقبال الطلبات",
  "x.familyProfile.advanced.hoursHint":
    "بيانات الأسرة (تفاصيل إضافية): توضيح أوقات استقبال الطلبات",
  "x.familyProfile.advanced.opens":
    "بيانات الأسرة (أوقات استقبال الطلبات): عنوان حقل وقت البداية ({day} اسم اليوم)",
  "x.familyProfile.advanced.closes":
    "بيانات الأسرة (أوقات استقبال الطلبات): عنوان حقل وقت النهاية ({day} اسم اليوم)",
  "x.familyProfile.advanced.citiesLegend":
    "بيانات الأسرة (تفاصيل إضافية): عنوان قسم مدن التوصيل ورسومه",
  "x.familyProfile.advanced.citiesHint":
    "بيانات الأسرة (تفاصيل إضافية): توضيح مدن التوصيل ورسومه",
  "x.familyProfile.advanced.cityFee":
    "بيانات الأسرة (مدن التوصيل): عنوان حقل رسوم مدينة ({city} اسم المدينة)",
  "x.familyProfile.advanced.error.https":
    "بيانات الأسرة (تفاصيل إضافية): خطأ رابط تواصل لا يبدأ بـ https",
  "x.familyProfile.advanced.error.hours":
    "بيانات الأسرة (تفاصيل إضافية): خطأ أوقات العمل",
  "x.familyProfile.advanced.error.fee":
    "بيانات الأسرة (تفاصيل إضافية): خطأ قيمة رسوم التوصيل",
  "x.familyProfile.brand.saved": "الألوان والزخرفة: رسالة نجاح حفظ الهوية",
  "x.familyProfile.brand.title": "هوية الأسرة: عنوان بطاقة الألوان والزخرفة",
  "x.familyProfile.brand.intro":
    "الألوان والزخرفة: الشرح تحت العنوان ({palettes} عدد الألوان، {patterns} عدد الزخارف، {family} عدد الهويات)",
  "x.familyProfile.brand.previewFamily":
    "الألوان والزخرفة: وصف معاينة بطاقة الأسرة (لقارئ الشاشة)",
  "x.familyProfile.brand.previewProduct":
    "الألوان والزخرفة: وصف معاينة بطاقة المنتج (لقارئ الشاشة)",
  "x.familyProfile.brand.previewDish":
    "الألوان والزخرفة: اسم المنتج التجريبي في المعاينة",
  "x.familyProfile.brand.previewFrame":
    "الألوان والزخرفة: سطر تحت المنتج التجريبي في المعاينة",
  "x.familyProfile.brand.colorLegend": "الألوان والزخرفة: عنوان اختيار اللون",
  "x.familyProfile.brand.hues":
    "الألوان والزخرفة: وصف صف درجات اللون (لقارئ الشاشة)",
  "x.familyProfile.brand.premiumLegend":
    "الألوان والزخرفة: عنوان الألوان المتدرجة المميزة",
  "x.familyProfile.brand.motifLegend": "الألوان والزخرفة: عنوان اختيار الزخرفة",
  "x.familyProfile.brand.plain": "الألوان والزخرفة: خيار بلا زخرفة",
  "x.familyProfile.brand.taken":
    "الألوان والزخرفة: وسم زخرفة مأخوذة في المدينة",
  "x.familyProfile.brand.arrangement": "الألوان والزخرفة: عنوان خيارات الترتيب",
  "x.familyProfile.brand.weight": "الألوان والزخرفة: عنوان خيارات سماكة الخط",
  "x.familyProfile.brand.rotation": "الألوان والزخرفة: عنوان خيارات الاتجاه",
  "x.familyProfile.brand.effectLegend":
    "الألوان والزخرفة: عنوان خيارات التأثير",
  "x.familyProfile.brand.scale": "الألوان والزخرفة: عنوان خيارات حجم الزخرفة",
  "x.familyProfile.brand.save": "الألوان والزخرفة: زر الحفظ",
  "x.familyProfile.brand.surprise": "الألوان والزخرفة: زر اقتراح هوية عشوائية",
  "x.familyProfile.brand.premiumNote":
    "الألوان والزخرفة: ملاحظة الخيارات المميزة المقفلة",
  "x.familyProfile.brand.premiumTag":
    "الألوان والزخرفة: وسم الخيار المميز المقفل",
  "x.familyProfile.zones.saved": "مناطق التوصيل على الخريطة: رسالة نجاح الحفظ",
  "x.familyProfile.zones.title":
    "نطاق التغطية: عنوان بطاقة مناطق التوصيل على الخريطة",
  "x.familyProfile.zones.hint": "مناطق التوصيل على الخريطة: شرح طريقة الرسم",
  "x.familyProfile.zones.draw": "مناطق التوصيل على الخريطة: زر بدء رسم منطقة",
  "x.familyProfile.zones.defaultName":
    "مناطق التوصيل على الخريطة: الاسم المبدئي للمنطقة الجديدة ({n} رقمها)",
  "x.familyProfile.zones.finish":
    "مناطق التوصيل على الخريطة: زر إنهاء الرسم ({count} عدد النقاط)",
  "x.familyProfile.zones.undo":
    "مناطق التوصيل على الخريطة: زر التراجع عن آخر نقطة",
  "x.familyProfile.zones.cancel": "مناطق التوصيل على الخريطة: زر إلغاء الرسم",
  "x.familyProfile.zones.locate":
    "مناطق التوصيل على الخريطة: زر الانتقال لموقعي",
  "x.familyProfile.zones.mapLabel":
    "مناطق التوصيل على الخريطة: وصف الخريطة (لقارئ الشاشة)",
  "x.familyProfile.zones.listLabel":
    "مناطق التوصيل على الخريطة: وصف قائمة المناطق (لقارئ الشاشة)",
  "x.familyProfile.zones.nameLabel":
    "مناطق التوصيل على الخريطة: عنوان حقل اسم المنطقة",
  "x.familyProfile.zones.remove":
    "مناطق التوصيل على الخريطة: زر حذف منطقة ({name} اسم المنطقة)",
  "x.familyProfile.zones.save": "مناطق التوصيل على الخريطة: زر الحفظ",
  "x.familyProfile.fulfillment.error.pickOne":
    "طرق التسليم: خطأ عدم اختيار أي طريقة",
  "x.familyProfile.fulfillment.saved": "طرق التسليم: رسالة نجاح الحفظ",
  "x.familyProfile.fulfillment.savedWithLocation":
    "طرق التسليم: رسالة نجاح الحفظ مع موقع الأسرة",
  "x.familyProfile.fulfillment.fromRegistration":
    "طرق التسليم: تنبيه أن الموقع مقترح من بيانات التسجيل",
  "x.familyProfile.fulfillment.title": "هوية الأسرة: عنوان بطاقة طرق التسليم",
  "x.familyProfile.fulfillment.hint": "طرق التسليم: الشرح تحت العنوان",
  "x.familyProfile.fulfillment.legend": "طرق التسليم: عنوان مجموعة الخيارات",
  "x.familyProfile.fulfillment.pickup": "طرق التسليم: خيار التسليم المباشر",
  "x.familyProfile.fulfillment.delivery": "طرق التسليم: خيار التوصيل",
  "x.familyProfile.fulfillment.locationLabel":
    "طرق التسليم: عنوان حقل موقع الأسرة",
  "x.familyProfile.fulfillment.locationHintPickup":
    "طرق التسليم: توضيح موقع الأسرة عند تفعيل التسليم المباشر",
  "x.familyProfile.fulfillment.locationHintDelivery":
    "طرق التسليم: توضيح موقع الأسرة عند التوصيل فقط",
  "x.familyProfile.fulfillment.publicLegend":
    "طرق التسليم: سؤال إعلان موقع الأسرة",
  "x.familyProfile.fulfillment.publicYes":
    "طرق التسليم: خيار إعلان الموقع للجميع",
  "x.familyProfile.fulfillment.publicNo":
    "طرق التسليم: خيار إخفاء الموقع عن العامة",
  "x.familyProfile.fulfillment.save": "طرق التسليم: زر الحفظ",
  "x.familyProfile.coverage.unselectAll":
    "نطاق التغطية: زر إلغاء تحديد كل الأحياء أو المراكز",
  "x.familyProfile.coverage.selectAll":
    "نطاق التغطية: زر تحديد كل الأحياء أو المراكز",
  "x.familyProfile.coverage.region": "نطاق التغطية: قائمة اختيار المنطقة",
  "x.familyProfile.coverage.governorate":
    "نطاق التغطية: وصف قائمة اختيار المحافظة (لقارئ الشاشة)",
  "x.familyProfile.coverage.governorateOptional":
    "نطاق التغطية: الخيار الأول في قائمة المحافظة",
  "x.familyProfile.coverage.regionCities":
    "نطاق التغطية: خيار «مدن المنطقة» في قائمة المحافظة",
  "x.familyProfile.coverage.city": "نطاق التغطية: قائمة اختيار المدينة",
  "x.familyProfile.coverage.neighborhoodsTitle":
    "نطاق التغطية: عنوان قائمة الأحياء",
  "x.familyProfile.coverage.centersTitle": "نطاق التغطية: عنوان قائمة المراكز",
  "x.familyProfile.coverage.addChosen":
    "نطاق التغطية: زر إضافة الأحياء والمراكز المحددة ({count} عددها)",
  "x.familyProfile.coverage.addAllNeighborhoods":
    "نطاق التغطية: زر إضافة جميع أحياء المدينة",
  "x.familyProfile.coverage.addAllCenters":
    "نطاق التغطية: زر إضافة جميع مراكز المدينة ({count} عددها)",
  "x.familyProfile.coverage.customLegend":
    "نطاق التغطية: عنوان إضافة حي أو مركز غير موجود ({city} اسم المدينة)",
  "x.familyProfile.coverage.customHint":
    "نطاق التغطية: شرح إضافة حي أو مركز غير موجود في القائمة",
  "x.familyProfile.coverage.customKind":
    "نطاق التغطية: وصف قائمة نوع النطاق (لقارئ الشاشة)",
  "x.familyProfile.coverage.kindNeighborhood":
    "نطاق التغطية: خيار «حي» في نوع النطاق",
  "x.familyProfile.coverage.kindCenter":
    "نطاق التغطية: خيار «مركز» في نوع النطاق",
  "x.familyProfile.coverage.centerName": "نطاق التغطية: عنوان حقل اسم المركز",
  "x.familyProfile.coverage.neighborhoodName":
    "نطاق التغطية: عنوان حقل اسم الحي",
  "x.familyProfile.coverage.centerPlaceholder":
    "نطاق التغطية: النص التوضيحي داخل حقل اسم المركز",
  "x.familyProfile.coverage.neighborhoodPlaceholder":
    "نطاق التغطية: النص التوضيحي داخل حقل اسم الحي",
  "x.familyProfile.coverage.addCenter": "نطاق التغطية: زر إضافة المركز المكتوب",
  "x.familyProfile.coverage.addNeighborhood":
    "نطاق التغطية: زر إضافة الحي المكتوب",
  "x.familyProfile.coverage.remove":
    "نطاق التغطية: زر إزالة نطاق مضاف ({name} اسم الحي أو المركز أو المدينة)",
  "x.familyProfile.coverage.title": "نطاق التغطية: عنوان الصفحة",
  "x.familyProfile.coverage.saved": "نطاق التغطية: رسالة نجاح الحفظ",
  "x.familyProfile.coverage.intro": "نطاق التغطية: الشرح أعلى النموذج",
  "x.familyProfile.coverage.legacy":
    "نطاق التغطية: سطر التغطية السابقة المحفوظة ({areas} أسماء المناطق)",
  "x.familyProfile.coverage.save": "نطاق التغطية: زر الحفظ",
  "x.familyProfile.views.loading": "المشاهدات: رسالة التحميل",
  "x.familyProfile.views.summaryLabel":
    "المشاهدات: وصف بطاقات الملخص (لقارئ الشاشة)",
  "x.familyProfile.views.pageViews": "المشاهدات: عنوان عدد مشاهدات صفحة الأسرة",
  "x.familyProfile.views.productsViews":
    "المشاهدات: عنوان إجمالي مشاهدات المنتجات",
  "x.familyProfile.views.total": "المشاهدات: عنوان الإجمالي الكلي",
  "x.familyProfile.views.perProduct": "المشاهدات: عنوان قائمة مشاهدات المنتجات",
  "x.familyProfile.views.listLabel":
    "المشاهدات: وصف قائمة المنتجات (لقارئ الشاشة)",
  "x.familyProfile.views.hidden": "المشاهدات: وسم المنتج المخفي بجانب اسمه",
  "x.familyProfile.views.count":
    "المشاهدات: عدد مشاهدات المنتج ({count} العدد)",
  "x.familyProfile.views.empty": "المشاهدات: رسالة لا توجد منتجات",
  "x.familyProfile.views.addProduct":
    "المشاهدات: رابط إضافة منتج عند عدم وجود منتجات",
  "x.familyProfile.views.note": "المشاهدات: شرح طريقة الحساب أسفل الصفحة",
  "x.familyProfile.views.public": "المشاهدات: جملة أن الأعداد ظاهرة للزوار",
  "x.familyProfile.views.private": "المشاهدات: جملة أن الأعداد مخفية عن الزوار",
  "x.familyProfile.views.myPage": "المشاهدات: رابط صفحة الأسرة العامة",
  "x.familyProfile.views.title": "المشاهدات: عنوان الصفحة",
  "x.familyProfile.insights.titleRegion":
    "لوحة الأسرة: عنوان بطاقة طلب منطقتك مع اسم المنطقة ({region} اسم المنطقة)",
  "x.familyProfile.insights.title":
    "لوحة الأسرة: عنوان بطاقة طلب منطقتك بلا اسم منطقة",
  "x.familyProfile.insights.empty": "طلب منطقتك: رسالة عدم كفاية الطلبات",
  "x.familyProfile.insights.popularTitle":
    "طلب منطقتك: عنوان الأقسام الأكثر طلبًا",
  "x.familyProfile.insights.orders":
    "طلب منطقتك (الأكثر طلبًا): عدد طلبات القسم ({orders} العدد)",
  "x.familyProfile.insights.oppTitle": "طلب منطقتك: عنوان الفرص",
  "x.familyProfile.insights.oppHint": "طلب منطقتك: شرح الفرص",
  "x.familyProfile.insights.oppOrders":
    "طلب منطقتك (الفرص): عدد طلبات القسم ({orders} العدد)",
  "x.familyProfile.insights.oppFamiliesOne":
    "طلب منطقتك (الفرص): عدد الأسر المقدِّمة عند أسرة واحدة ({count} العدد)",
  "x.familyProfile.insights.oppFamiliesMany":
    "طلب منطقتك (الفرص): عدد الأسر المقدِّمة عند أكثر من أسرة ({count} العدد)",
  "x.familyProfile.insights.oppNone": "طلب منطقتك (الفرص): لا أسرة تقدّم القسم",
  "x.familyProfile.insights.alsoTitle":
    "طلب منطقتك: عنوان ما يطلبه عملاؤك من أسر أخرى",
  "x.familyProfile.insights.alsoCount":
    "طلب منطقتك (عملاؤك يطلبون أيضًا): عدد العملاء ({count} العدد)",
  "x.familyProfile.status.head":
    "شارة وشريط حالة حساب الأسرة: العبارة قبل اسم الحالة",
  "x.familyProfile.status.bannerLabel":
    "شريط حالة الحساب: وصف الشريط (لقارئ الشاشة)",
  "x.familyProfile.status.reason":
    "شريط حالة الحساب: ملاحظة الإدارة ({reason} نص الملاحظة)",
  "x.familyProfile.status.stepsLabel":
    "شريط حالة الحساب: وصف قائمة المراحل (لقارئ الشاشة)",
  "x.familyProfile.status.step.incomplete":
    "شريط حالة الحساب: مرحلة «إكمال المطلوب»",
  "x.familyProfile.status.step.review":
    "شريط حالة الحساب: مرحلة «تحت المراجعة»",
  "x.familyProfile.status.step.active": "شريط حالة الحساب: مرحلة «نشط»",
  "x.familyProfile.status.step.trusted": "شريط حالة الحساب: مرحلة «موثوق»",
  "x.familyProfile.certificate.title":
    "لوحة الأسرة: عنوان بطاقة شهادة أسرة مميزة",
  "x.familyProfile.certificate.congrats":
    "بطاقة الشهادة: تهنئة الحصول على الشهادة",
  "x.familyProfile.certificate.view": "بطاقة الشهادة: زر عرض الشهادة",
  "x.familyProfile.certificate.ratings":
    "بطاقة الشهادة: العبارة قبل عدد التقييمات",
  "x.familyProfile.certificate.progress":
    "بطاقة الشهادة: عدد التقييمات من المطلوب ({count} الحالي، {needed} المطلوب)",
  "x.familyProfile.certificate.allFive": "بطاقة الشهادة: كل التقييمات 5 نجوم",
  "x.familyProfile.certificate.notAllFive":
    "بطاقة الشهادة: ليست كل التقييمات 5 نجوم",
  "x.familyProfile.certificate.progressLabel":
    "بطاقة الشهادة: وصف شريط التقدّم (لقارئ الشاشة)",
  "x.familyProfile.contact.saved": "ظهور بيانات التواصل: رسالة نجاح الحفظ",
  "x.familyProfile.contact.title":
    "هوية الأسرة: عنوان بطاقة ظهور بيانات التواصل",
  "x.familyProfile.contact.hint": "ظهور بيانات التواصل: الشرح تحت العنوان",
  "x.familyProfile.contact.legend":
    "ظهور بيانات التواصل: وصف مجموعة الخيارات (لقارئ الشاشة)",
  "x.familyProfile.contact.whatsapp":
    "ظهور بيانات التواصل: خيار إظهار واتساب (قبل الرقم)",
  "x.familyProfile.contact.phone":
    "ظهور بيانات التواصل: خيار إظهار الجوال (قبل الرقم)",
  "x.familyProfile.contact.whatsappNote":
    "ظهور بيانات التواصل: ملاحظة واتساب على رقم الجوال",
  "x.familyProfile.scope.legend":
    "بيانات الأسرة والمنتج: عنوان اختيار نطاق التوصيل",
  "x.familyProfile.scope.coverage": "نطاق التوصيل: خيار داخل نطاق التغطية",
  "x.familyProfile.scope.kingdom": "نطاق التوصيل: خيار جميع مناطق المملكة",
  "x.familyProfile.scope.shippingFee": "نطاق التوصيل: عنوان حقل رسوم الشحن",
  "x.familyProfile.scope.shippingFeePlaceholder":
    "نطاق التوصيل: النص التوضيحي داخل حقل رسوم الشحن",
  "x.familyProfile.fans.tab": "تبويب لوحة الأسرة «المعجبون والمتابعون»",
  "x.familyProfile.fans.title": "المعجبون والمتابعون: عنوان الصفحة",
  "x.familyProfile.fans.loading": "المعجبون والمتابعون: رسالة التحميل",
  "x.familyProfile.fans.followers":
    "المعجبون والمتابعون: عنوان قائمة المتابعين ({n} العدد)",
  "x.familyProfile.fans.likes":
    "المعجبون والمتابعون: عنوان قائمة المعجبين بالأسرة ({n} العدد)",
  "x.familyProfile.fans.productLikes":
    "المعجبون والمتابعون: عنوان قائمة المعجبين بالمنتجات ({n} العدد)",
  "x.familyProfile.fans.none": "المعجبون والمتابعون: قائمة فارغة",
  "x.familyProfile.fans.onProduct":
    "المعجبون والمتابعون: المنتج الذي أعجب العضو ({product})",
  "x.familyProfile.fans.notifyTitle":
    "المعجبون والمتابعون: عنوان خيارات الإشعارات",
  "x.familyProfile.fans.notifyHint":
    "المعجبون والمتابعون: شرح خيارات الإشعارات",
  "x.familyProfile.fans.notify.rating":
    "المعجبون والمتابعون: خيار إشعار التقييم",
  "x.familyProfile.fans.notify.like": "المعجبون والمتابعون: خيار إشعار الإعجاب",
  "x.familyProfile.fans.notify.follow":
    "المعجبون والمتابعون: خيار إشعار المتابعة",
  "x.familyProfile.fans.saved": "المعجبون والمتابعون: رسالة حفظ خيار الإشعار",
  "x.familyProfile.interest.tab": "تبويب لوحة الأسرة «قائمة المهتمين»",
  "x.familyProfile.interest.title": "قائمة المهتمين: عنوان الصفحة",
  "x.familyProfile.interest.intro": "قائمة المهتمين: الشرح أعلى الصفحة",
  "x.familyProfile.interest.loading": "قائمة المهتمين: رسالة التحميل",
  "x.familyProfile.interest.compose": "قائمة المهتمين: عنوان نموذج الرسالة",
  "x.familyProfile.interest.titleLabel": "قائمة المهتمين: حقل العنوان",
  "x.familyProfile.interest.bodyLabel": "قائمة المهتمين: حقل النص",
  "x.familyProfile.interest.productLabel":
    "قائمة المهتمين: اختيار منتج للرسالة",
  "x.familyProfile.interest.productNone":
    "قائمة المهتمين: الخيار الأول في قائمة المنتجات",
  "x.familyProfile.interest.send":
    "قائمة المهتمين: زر الإرسال ({n} عدد المنضمين)",
  "x.familyProfile.interest.remaining":
    "قائمة المهتمين: الرسائل المتبقية اليوم",
  "x.familyProfile.interest.delivered": "قائمة المهتمين: رسالة نجاح الإرسال",
  "x.familyProfile.interest.members": "قائمة المهتمين: عنوان قائمة المنضمين",
  "x.familyProfile.interest.invited": "قائمة المهتمين: عنوان قائمة المدعوين",
  "x.familyProfile.interest.contacts":
    "قائمة المهتمين: عنوان من طلب أو حادث أو تابع أو أعجب",
  "x.familyProfile.interest.invite": "قائمة المهتمين: زر دعوة عميل",
  "x.familyProfile.interest.none": "قائمة المهتمين: قائمة فارغة",
  "x.familyProfile.interest.noName": "قائمة المهتمين: من سجّل بلا اسم",
  "x.familyProfile.interest.history": "قائمة المهتمين: عنوان الرسائل السابقة",
  "x.familyProfile.interest.historyLine": "قائمة المهتمين: سطر الرسالة السابقة",
};

export const group = "لوحة الأسرة: الملف والإعدادات";
