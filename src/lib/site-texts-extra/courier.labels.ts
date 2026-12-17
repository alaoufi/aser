/** أوصاف نصوص courier.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./courier";

export const labels: Record<keyof typeof texts, string> = {
  "x.courier.panel.status.pending":
    "لوحة المندوب: اسم حالة الحساب (قيد المراجعة)",
  "x.courier.panel.status.pendingHint":
    "لوحة المندوب: شرح حالة الحساب (قيد المراجعة)",
  "x.courier.panel.status.approved": "لوحة المندوب: اسم حالة الحساب (معتمد)",
  "x.courier.panel.status.approvedHint":
    "لوحة المندوب: شرح حالة الحساب (معتمد)",
  "x.courier.panel.status.rejected":
    "لوحة المندوب: اسم حالة الحساب (بانتظار الاستكمال)",
  "x.courier.panel.status.rejectedHint":
    "لوحة المندوب: شرح حالة الحساب (بانتظار الاستكمال)",
  "x.courier.panel.status.suspended": "لوحة المندوب: اسم حالة الحساب (موقوف)",
  "x.courier.panel.status.suspendedHint":
    "لوحة المندوب: شرح حالة الحساب (موقوف)",
  "x.courier.panel.err.idImageType": "لوحة المندوب: خطأ نوع أو حجم صورة الهوية",
  "x.courier.panel.err.idImageMissing":
    "لوحة المندوب: خطأ عدم إرفاق صورة الهوية",
  "x.courier.panel.saved": "لوحة المندوب: رسالة نجاح الحفظ (حساب معتمد)",
  "x.courier.panel.savedPending":
    "لوحة المندوب: رسالة نجاح الحفظ والإرسال للمراجعة",
  "x.courier.panel.registerTitle": "تسجيل المندوب: العنوان قبل تسجيل الدخول",
  "x.courier.panel.registerIntro": "تسجيل المندوب: الشرح قبل تسجيل الدخول",
  "x.courier.panel.title": "لوحة المندوب: عنوان الصفحة",
  "x.courier.panel.statusRegion":
    "لوحة المندوب: الاسم المقروء لقسم حالة الحساب",
  "x.courier.panel.statusLabel":
    "لوحة المندوب: عبارة «حالة الحساب:» قبل اسم الحالة",
  "x.courier.panel.privateApproved":
    "لوحة المندوب الخاص: شرح الحالة وهو معتمد ({family} اسم الأسرة)",
  "x.courier.panel.privateStopped":
    "لوحة المندوب الخاص: شرح الحالة وهو موقوف ({family} اسم الأسرة)",
  "x.courier.panel.adminNote":
    "لوحة المندوب: ملاحظة الإدارة على الحساب ({note} نص الملاحظة)",
  "x.courier.panel.nowLabel":
    "لوحة المندوب: عبارة «الحالة الآن:» قبل نشط/غير نشط",
  "x.courier.panel.activePrivate": "لوحة المندوب الخاص: الحالة نشط",
  "x.courier.panel.active": "لوحة المندوب: الحالة نشط",
  "x.courier.panel.inactivePrivate": "لوحة المندوب الخاص: الحالة غير نشط",
  "x.courier.panel.inactive": "لوحة المندوب: الحالة غير نشط",
  "x.courier.panel.goInactive": "لوحة المندوب: زر إيقاف الظهور",
  "x.courier.panel.goActive": "لوحة المندوب: زر التفعيل «أنا متاح الآن»",
  "x.courier.panel.chatsLink": "لوحة المندوب: رابط المحادثات مع الأسر",
  "x.courier.form.title": "نموذج بيانات المندوب: العنوان",
  "x.courier.form.intro": "نموذج بيانات المندوب: الشرح أعلى النموذج",
  "x.courier.form.realName": "نموذج بيانات المندوب: حقل الاسم الحقيقي",
  "x.courier.form.phone": "نموذج بيانات المندوب: حقل الجوال",
  "x.courier.form.nationalId": "نموذج بيانات المندوب: حقل رقم الهوية",
  "x.courier.form.carType": "نموذج بيانات المندوب: حقل نوع السيارة",
  "x.courier.form.carTypeHint":
    "نموذج بيانات المندوب: مثال داخل حقل نوع السيارة",
  "x.courier.form.idImage": "نموذج بيانات المندوب: حقل صورة الهوية",
  "x.courier.form.idImageSaved":
    "نموذج بيانات المندوب: تلميح صورة الهوية وهي محفوظة",
  "x.courier.form.idImageHint":
    "نموذج بيانات المندوب: تلميح صورة الهوية قبل إرفاقها",
  "x.courier.form.viewIdImage":
    "نموذج بيانات المندوب: رابط عرض صورة الهوية المحفوظة",
  "x.courier.form.workCity": "نموذج بيانات المندوب: عنوان مجموعة مدينة العمل",
  "x.courier.form.pricing": "نموذج بيانات المندوب: عنوان مجموعة تسعيرة التوصيل",
  "x.courier.form.cityPrice":
    "نموذج بيانات المندوب: حقل سعر التوصيل داخل المدينة",
  "x.courier.form.cityPriceHint":
    "نموذج بيانات المندوب: تلميح داخل حقل سعر المدينة",
  "x.courier.form.cityPriceNote":
    "نموذج بيانات المندوب: ملاحظة تحت حقل سعر المدينة",
  "x.courier.form.centersIntro":
    "نموذج بيانات المندوب: شرح قائمة المراكز التابعة للمدينة",
  "x.courier.form.centerPrice":
    "نموذج بيانات المندوب: حقل سعر المركز ({name} اسم المركز)",
  "x.courier.form.centerPriceHint":
    "نموذج بيانات المندوب: تلميح داخل حقل سعر المركز",
  "x.courier.form.contactLegend":
    "نموذج بيانات المندوب: عنوان مجموعة طرق التواصل الظاهرة",
  "x.courier.whatsapp": "المندوبون: كلمة «واتساب» (خيار التواصل وزر المراسلة)",
  "x.courier.call": "المندوبون: كلمة «اتصال» (خيار التواصل وزر الاتصال)",
  "x.courier.form.chatAlways":
    "نموذج بيانات المندوب: ملاحظة أن المحادثة متاحة دائمًا",
  "x.courier.form.saving": "نموذج بيانات المندوب: الزر أثناء الحفظ",
  "x.courier.form.save": "نموذج بيانات المندوب: زر الحفظ (مندوب مسجّل)",
  "x.courier.form.submit": "نموذج بيانات المندوب: زر التسجيل والإرسال للمراجعة",
  "x.courier.dir.byAgreement": "صفحة المندوبين: السعر حين لا يحدده المندوب",
  "x.courier.sar": "صفحة المندوبين: رمز العملة بعد السعر",
  "x.courier.myPage.approvedLink":
    "صفحة مندوبي الخاص: رابط المندوبين المعتمدين في المدينة",
  "x.courier.dir.title": "صفحة المندوبين: عنوان الصفحة",
  "x.courier.dir.introFamily": "صفحة المندوبين: الشرح للأسرة",
  "x.courier.dir.introCustomer": "صفحة المندوبين: الشرح للعميل",
  "x.courier.dir.choosing": "صفحة المندوبين: تنبيه اختيار مندوب لتوصيل الطلب",
  "x.courier.dir.chosen":
    "صفحة المندوبين: تأكيد اختيار المندوب ({name} اسم المندوب)",
  "x.courier.dir.backToOrders":
    "صفحة المندوبين: رابط العودة إلى طلباتي بعد اختيار المندوب",
  "x.courier.dir.region": "صفحة المندوبين: فلتر المنطقة",
  "x.courier.dir.allRegions": "صفحة المندوبين: خيار كل المناطق",
  "x.courier.dir.city": "صفحة المندوبين: فلتر المدينة",
  "x.courier.dir.allCities": "صفحة المندوبين: خيار كل المدن",
  "x.courier.dir.loading": "صفحة المندوبين: رسالة التحميل",
  "x.courier.dir.emptyFamily": "صفحة المندوبين: لا يوجد مندوب (للأسرة)",
  "x.courier.dir.emptyCustomer": "صفحة المندوبين: لا يوجد مندوب (للعميل)",
  "x.courier.dir.listLabel": "صفحة المندوبين: الاسم المقروء لقائمة المندوبين",
  "x.courier.dir.pricesLabel":
    "صفحة المندوبين: الاسم المقروء لتسعيرة المندوب ({name} اسم المندوب)",
  "x.courier.dir.inCity": "صفحة المندوبين: عبارة «داخل المدينة:» قبل السعر",
  "x.courier.dir.choose": "صفحة المندوبين: زر اختيار المندوب لتوصيل الطلب",
  "x.courier.dir.chat": "صفحة المندوبين: زر المحادثة",
  "x.courier.deliveries.confirm": "طلبات التوصيل: سؤال تأكيد «تم التوصيل»",
  "x.courier.deliveries.title": "طلبات التوصيل (لوحة المندوب): عنوان القسم",
  "x.courier.deliveries.loading": "طلبات التوصيل: رسالة التحميل",
  "x.courier.deliveries.empty": "طلبات التوصيل: لا توجد طلبات مسندة",
  "x.courier.deliveries.order":
    "طلبات التوصيل: كلمة «طلب» حين لا يوجد اسم منتج",
  "x.courier.deliveries.deliveredMark":
    "طلبات التوصيل: علامة «تم التوصيل ✓» بجانب عنوان الطلب",
  "x.courier.deliveries.byCustomer":
    "طلبات التوصيل: شرح أن العميل اختار المندوب",
  "x.courier.deliveries.byFamily": "طلبات التوصيل: شرح أن الأسرة أسندت التوصيل",
  "x.courier.deliveries.familyLabel":
    "طلبات التوصيل: عبارة «الأسرة:» قبل اسمها",
  "x.courier.deliveries.callFamily": "طلبات التوصيل: زر الاتصال بالأسرة",
  "x.courier.deliveries.pickup": "طلبات التوصيل: رابط موقع الاستلام من الأسرة",
  "x.courier.deliveries.customerLabel":
    "طلبات التوصيل: عبارة «العميل:» قبل اسمه",
  "x.courier.deliveries.callCustomer": "طلبات التوصيل: زر الاتصال بالعميل",
  "x.courier.deliveries.chatCustomer": "طلبات التوصيل: زر مراسلة العميل",
  "x.courier.deliveries.dropoff": "طلبات التوصيل: رابط موقع التوصيل عند العميل",
  "x.courier.deliveries.noLocation": "طلبات التوصيل: العميل لم يرسل موقعه",
  "x.courier.deliveries.done": "طلبات التوصيل: زر «تم التوصيل»",
  "x.courier.requests.courierNotice": "طلبات العملاء: تنبيه يظهر للمندوب",
  "x.courier.requests.card.people":
    "بطاقة طلب العميل: عدد الأشخاص ({count} العدد)",
  "x.courier.requests.card.neededOn":
    "بطاقة طلب العميل: يوم الحاجة ({date} التاريخ)",
  "x.courier.requests.card.published":
    "بطاقة طلب العميل: تاريخ النشر ({date} التاريخ)",
  "x.courier.requests.card.anonymous":
    "بطاقة طلب العميل: الاسم حين لا يُظهر العميل اسمه",
  "x.courier.requests.card.closed": "بطاقة طلب العميل: حالة مغلق",
  "x.courier.requests.card.expired": "بطاقة طلب العميل: حالة انتهت مدته",
  "x.courier.requests.ask.toastPublished": "اطلب من الأسر: إشعار نشر الطلب",
  "x.courier.requests.ask.published": "اطلب من الأسر: رسالة نجاح نشر الطلب",
  "x.courier.requests.ask.title": "اطلب من الأسر: عنوان الصفحة",
  "x.courier.requests.ask.intro": "اطلب من الأسر: الشرح تحت العنوان",
  "x.courier.requests.ask.body": "اطلب من الأسر: حقل نص الطلب",
  "x.courier.requests.ask.bodyHint": "اطلب من الأسر: مثال داخل حقل نص الطلب",
  "x.courier.requests.ask.city": "اطلب من الأسر: حقل المدينة",
  "x.courier.requests.ask.chooseCity": "اطلب من الأسر: خيار «اختر المدينة»",
  "x.courier.requests.ask.category": "اطلب من الأسر: حقل القسم",
  "x.courier.requests.ask.noCategory": "اطلب من الأسر: خيار بلا قسم",
  "x.courier.requests.ask.people": "اطلب من الأسر: حقل عدد الأشخاص",
  "x.courier.requests.ask.consent": "اطلب من الأسر: عنوان مجموعة ما يظهر للأسر",
  "x.courier.requests.ask.showName": "اطلب من الأسر: خيار إظهار اسمي",
  "x.courier.requests.ask.showPhone": "اطلب من الأسر: خيار إظهار جوالي",
  "x.courier.requests.ask.whatsappNumber": "اطلب من الأسر: حقل رقم واتساب",
  "x.courier.requests.ask.consentNote":
    "اطلب من الأسر: ملاحظة تحت خيارات الظهور",
  "x.courier.requests.ask.publishing": "اطلب من الأسر: الزر أثناء النشر",
  "x.courier.requests.ask.publish": "اطلب من الأسر: زر نشر الطلب",
  "x.courier.requests.ask.mineTitle": "اطلب من الأسر: عنوان طلباتي المنشورة",
  "x.courier.loading": "طلبات العملاء والدليل: رسالة التحميل",
  "x.courier.requests.ask.empty": "اطلب من الأسر: لا طلبات منشورة بعد",
  "x.courier.requests.ask.closeConfirm":
    "اطلب من الأسر: سؤال تأكيد إغلاق الطلب",
  "x.courier.requests.ask.toastClosed": "اطلب من الأسر: إشعار إغلاق الطلب",
  "x.courier.requests.ask.close": "اطلب من الأسر: زر إغلاق الطلب",
  "x.courier.requests.board.title": "طلبات العملاء (للأسرة): عنوان الصفحة",
  "x.courier.requests.board.intro": "طلبات العملاء (للأسرة): الشرح تحت العنوان",
  "x.courier.requests.board.showMe":
    "طلبات العملاء (للأسرة): عنوان فلتر «اعرض لي»",
  "x.courier.requests.board.similar":
    "طلبات العملاء (للأسرة): خيار «مشابه لمنتجاتي»",
  "x.courier.requests.board.area": "طلبات العملاء (للأسرة): خيار «منطقتي»",
  "x.courier.requests.board.empty": "طلبات العملاء (للأسرة): لا طلبات مفتوحة",
  "x.courier.requests.board.emptyFiltered":
    "طلبات العملاء (للأسرة): لا طلبات مفتوحة بالخيارات المختارة",
  "x.courier.requests.board.message":
    "طلبات العملاء (للأسرة): زر مراسلة صاحب الطلب",
  "x.courier.directory.kind.family": "دليلي: عنوان مجموعة الأسر المنتجة",
  "x.courier.directory.kind.customer": "دليلي: عنوان مجموعة عملائي",
  "x.courier.directory.kind.courier": "دليلي: عنوان مجموعة المندوبون",
  "x.courier.directory.kind.contact":
    "دليلي: عنوان مجموعة جهاتي المضافة يدويًا",
  "x.courier.directory.import.added":
    "دليلي: نتيجة الاستيراد من جهات الجوال، عدد المضاف ({added} العدد)",
  "x.courier.directory.import.skipped":
    "دليلي: نتيجة الاستيراد، تكملة عدد المتروك ({skipped} العدد)",
  "x.courier.directory.import.over":
    "دليلي: نتيجة الاستيراد، تكملة ما زاد على الحد ({over} العدد)",
  "x.courier.directory.title": "دليلي: عنوان الصفحة",
  "x.courier.directory.introFamily": "دليلي: الشرح للأسرة",
  "x.courier.directory.introCustomer": "دليلي: الشرح للعميل",
  "x.courier.directory.addManual": "دليلي: زر الإضافة اليدوية",
  "x.courier.directory.fromPhone": "دليلي: زر الإضافة من جهات الجوال",
  "x.courier.directory.toastAdded": "دليلي: إشعار إضافة جهة يدويًا",
  "x.courier.directory.added": "دليلي: رسالة نجاح إضافة جهة يدويًا",
  "x.courier.directory.empty": "دليلي: رسالة الدليل الفارغ",
  "x.courier.directory.noNumber": "دليلي: تنبيه الجهة بلا رقم ظاهر",
  "x.courier.directory.closeEdit": "دليلي: زر إغلاق نموذج التعديل",
  "x.courier.directory.edit": "دليلي: زر تعديل الجهة",
  "x.courier.directory.deleteConfirm":
    "دليلي: سؤال تأكيد حذف الجهة ({name} اسم الجهة)",
  "x.courier.directory.toastDeleted": "دليلي: إشعار حذف الجهة",
  "x.courier.directory.deleted": "دليلي: رسالة نجاح حذف الجهة",
  "x.courier.directory.delete": "دليلي: زر حذف الجهة",
  "x.courier.directory.toastSaved": "دليلي: إشعار حفظ تعديلات الجهة",
  "x.courier.directory.saved": "دليلي: رسالة نجاح حفظ تعديلات الجهة",
  "x.courier.directory.form.name": "نموذج جهة الدليل: حقل الاسم",
  "x.courier.directory.form.phone": "نموذج جهة الدليل: حقل الجوال",
  "x.courier.directory.form.note": "نموذج جهة الدليل: حقل الملاحظة",
  "x.courier.directory.form.save": "نموذج جهة الدليل: زر حفظ التعديلات",
  "x.courier.directory.form.add": "نموذج جهة الدليل: زر الإضافة",
  "x.courier.directory.form.cancel": "نموذج جهة الدليل: زر الإلغاء",
  "x.courier.directory.button.saved":
    "زر «أضف إلى دليلي»: الحالة بعد الحفظ (رابط إلى الدليل)",
  "x.courier.directory.button.toastAdded":
    "زر «أضف إلى دليلي»: إشعار نجاح الإضافة",
  "x.courier.directory.button.add": "زر «أضف إلى دليلي»: نص الزر",
};

export const group = "المندوبون وطلبات العملاء والدليل";
