/** أوصاف نصوص errorsB.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./errorsB";

export const labels: Record<keyof typeof texts, string> = {
  "x.err.general.failed": "عام: خطأ غير متوقع في الخادم",
  "x.err.general.invalidLink": "عام: بيانات لا تطابق السجلات",
  "x.err.general.duplicate": "عام: محاولة حفظ شيء موجود مسبقًا",
  "x.err.general.badBody": "عام: بيانات الطلب المرسلة غير مقروءة",
  "x.err.auth.loginRequired":
    "أي إجراء يحتاج حسابًا: الزائر غير مسجّل الدخول أو انتهت جلسته",
  "x.err.auth.noAccess": "فتح صفحة أو إجراء لا يخص نوع حسابك (عميل/أسرة/مندوب)",
  "x.err.auth.tooManyAttempts":
    "الدخول ورمز التحقق والإرسال المتكرر: محاولات كثيرة في وقت قصير",
  "x.err.auth.registrationClosed":
    "طلب رمز التحقق: التسجيل متوقف مؤقتًا حتى اعتماد خدمات التحقق",
  "x.err.auth.phoneRegistered": "إنشاء حساب: الجوال مسجّل من قبل بكلمة مرور",
  "x.err.auth.noAccountForPhone": "نسيت كلمة المرور: لا يوجد حساب بهذا الجوال",
  "x.err.auth.otpSendFailed":
    "طلب رمز التحقق: تعذّر إرسال الرمز بالرسالة أو واتساب",
  "x.err.auth.verifyUnavailable":
    "إدخال رمز التحقق: خدمة التحقق غير متاحة الآن",
  "x.err.auth.otpInvalid": "إدخال رمز التحقق: الرمز خطأ أو انتهت صلاحيته",
  "x.err.auth.passwordMin": "تعيين أو تغيير كلمة المرور: أقل من أربع خانات",
  "x.err.auth.passwordMax": "تعيين أو تغيير كلمة المرور: أطول من 128 خانة",
  "x.err.auth.usernameInvalid":
    "تعيين اسم المستخدم: صيغة غير مقبولة أو يشبه رقم جوال",
  "x.err.auth.accountSuspended": "الدخول بكلمة المرور: الحساب موقوف من الإدارة",
  "x.err.auth.wrongCredentials":
    "الدخول بكلمة المرور: اسم الدخول أو كلمة المرور خطأ",
  "x.err.auth.loginLimit":
    "الدخول بكلمة المرور: تجاوز حد المحاولات الخاطئة من هذا الجهاز",
  "x.err.auth.freshOtpRequired":
    "تعيين كلمة المرور: انتهت مهلة التحقق بالجوال، يلزم رمز جديد",
  "x.err.auth.usernameTaken": "تعيين اسم المستخدم: الاسم مستخدم لحساب آخر",
  "x.err.account.nameMin": "معلوماتي: تعديل الاسم بأقل من حرفين",
  "x.err.account.currentPasswordWrong":
    "معلوماتي: تغيير كلمة المرور والكلمة الحالية خطأ",
  "x.err.account.notFound":
    "حذف الحساب أو «ادعُ صديقًا»: الحساب غير موجود أو محذوف",
  "x.err.account.memberNotFound":
    "معلوماتي: تغيير نوع الحساب والحساب غير موجود",
  "x.err.account.courierNoSwitch": "معلوماتي: محاولة تغيير نوع حساب المندوب",
  "x.err.account.familySuspended":
    "معلوماتي: التحويل إلى عميل وملف الأسرة موقوف من الإدارة",
  "x.err.account.typeUnknown": "معلوماتي: تغيير نوع الحساب بنوع غير معروف",
  "x.err.familyFile.httpsUrl":
    "ملف الأسرة: الموقع الإلكتروني أو رابط التواصل ليس رابط HTTPS صحيحًا",
  "x.err.familyFile.socialMismatch":
    "ملف الأسرة: رابط التواصل لا يطابق المنصة المختارة",
  "x.err.familyFile.closeAfterOpen":
    "ملف الأسرة: ساعات العمل ووقت الإغلاق قبل وقت الفتح",
  "x.err.familyFile.nationalId": "تسجيل الأسرة: رقم الهوية ليس عشرة أرقام",
  "x.err.familyFile.tradeNameMin": "تسجيل الأسرة: الاسم التجاري أقل من حرفين",
  "x.err.familyFile.workplaceMin": "تسجيل الأسرة: مكان مزاولة العمل قصير جدًا",
  "x.err.familyFile.socialDuplicate":
    "ملف الأسرة: المنصة نفسها مضافة مرتين في روابط التواصل",
  "x.err.familyFile.dayDuplicate": "ملف الأسرة: اليوم نفسه مكرر في ساعات العمل",
  "x.err.familyFile.cityDuplicate":
    "ملف الأسرة: المدينة نفسها مكررة في مدن التوصيل",
  "x.err.familyFile.exceptionMin":
    "تسجيل الأسرة: شرح طلب الاستثناء من المستند أقل من عشرة أحرف",
  "x.err.familyFile.pickupRequired":
    "ملف الأسرة: لم تُختر وسيلة استلام (توصيل أو استلام)",
  "x.err.familyFile.profileFirst":
    "هوية الأسرة (الألوان والزخرفة): لا يوجد ملف أسرة بعد",
  "x.err.familyFile.paletteMissing":
    "هوية الأسرة: اللون المختار غير موجود في المكتبة",
  "x.err.familyFile.patternMissing":
    "هوية الأسرة: الزخرفة المختارة غير موجودة في المكتبة",
  "x.err.familyFile.brandPremium":
    "هوية الأسرة: اختيار من المكتبة المميزة (الهوية الاحترافية)",
  "x.err.familyFile.brandTaken":
    "هوية الأسرة: اللون والزخرفة نفسهما لأسرة أخرى في المدينة",
  "x.err.familyFile.noFamilyForViews":
    "إحصاءات زيارات الأسرة: لا يوجد ملف أسرة لهذا الحساب",
  "x.err.familyFile.createProfileFirst": "نطاقات التغطية: لا يوجد ملف أسرة بعد",
  "x.err.familyFile.coverageCenterName":
    "نطاقات التغطية: إضافة مركز أو حي بلا اسم",
  "x.err.familyFile.coverageDuplicate": "نطاقات التغطية: النطاق نفسه مكرر",
  "x.err.familyFile.coverageMax": "نطاقات التغطية: أكثر من مئة نطاق",
  "x.err.familyFile.coverageCenterDuplicate":
    "نطاقات التغطية: المركز أو الحي نفسه مكرر في المدينة",
  "x.err.familyFile.coverageChooseNode":
    "نطاقات التغطية: المدينة أو المركز أو الحي غير موجود في القائمة",
  "x.err.familyFile.coverageChooseCity":
    "نطاقات التغطية: إضافة حي أو مركز لمدينة غير موجودة",
  "x.err.familyFile.zonePointOutside":
    "مناطق التوصيل على الخريطة: نقطة خارج المملكة",
  "x.err.familyFile.zoneName": "مناطق التوصيل على الخريطة: منطقة بلا اسم",
  "x.err.familyFile.zonePoints":
    "مناطق التوصيل على الخريطة: منطقة بأقل من ثلاث نقاط",
  "x.err.familyFile.zonesMax": "مناطق التوصيل على الخريطة: أكثر من عشر مناطق",
  "x.err.familyFile.zonesFamilyOnly":
    "مناطق التوصيل على الخريطة: الحساب ليس أسرة مسجلة أو ملفها موقوف",
  "x.err.file.productImageMax": "رفع صورة منتج: الصورة أكبر من 5 ميجابايت",
  "x.err.file.productImageType": "رفع صورة منتج: الصورة ليست JPEG أو PNG",
  "x.err.file.productImageUnreadable":
    "رفع صورة منتج: الصورة تالفة أو لا تُقرأ",
  "x.err.file.productNotEditable":
    "رفع صورة منتج: المنتج غير موجود أو الملف موقوف",
  "x.err.file.imageNotFound": "فتح صورة منتج: الصورة غير موجودة",
  "x.err.file.sizeNotAllowed":
    "رفع ملف أو صورة: الحجم غير مسموح (فارغ أو كبير)",
  "x.err.file.typeNotAllowed": "رفع ملف أو صورة: النوع أو المحتوى غير مسموح",
  "x.err.file.documentMax":
    "رفع مستند الأسرة أو المندوب: الملف أكبر من 10 ميجابايت",
  "x.err.file.documentNotFound": "فتح مستند: المستند غير موجود",
  "x.err.file.documentRequestMax": "رفع مستند: حجم الطلب أكبر من 10 ميجابايت",
  "x.err.file.documentRequired":
    "رفع مستند: لم يُرفق ملف أو لم يُحدد نوع المستند",
  "x.err.general.requestTooLarge": "أي إرسال للموقع: حجم البيانات المرسلة كبير",
  "x.err.general.invalidData": "أي نموذج: بيانات غير صحيحة دون رسالة أوضح",
  "x.err.general.notFound": "عام: العنصر المطلوب غير موجود (مثل إعلان انتهى)",
  "x.err.general.unknownPlacement": "الإعلانات: مكان إعلان غير معروف في الطلب",
  "x.err.general.pageNotFound": "عدّاد الزيارات: الصفحة غير عامة أو غير موجودة",
  "x.err.support.bodyMin": "تواصل معنا: الرسالة أو الرد أقل من حرفين",
  "x.err.support.bodyMax": "تواصل معنا: الرسالة أطول من 3000 حرف",
  "x.err.support.subjectMin": "تواصل معنا: العنوان أقل من ثلاثة أحرف",
  "x.err.support.notFound": "رسائلي (تواصل معنا): الرسالة غير موجودة",
  "x.err.location.outsideKsa":
    "تحديد موقعي أو منطقة التوصيل: الموقع خارج المملكة",
  "x.err.location.chooseCity": "تحديد موقعي: المدينة غير مختارة من القائمة",
  "x.err.share.notShareable": "زر المشاركة: الصفحة غير عامة فلا تُشارك",
  "x.err.share.linkFailed": "زر المشاركة: تعذّر إنشاء رابط المشاركة",
  "x.err.share.familyUnavailable": "زر المشاركة: الأسرة غير متاحة",
  "x.err.share.targetRequired": "زر المشاركة: لم يُحدد منتج أو أسرة",
  "x.err.push.subscriptionInvalid":
    "تفعيل الإشعارات: رابط اشتراك المتصفح غير صالح",
  "x.err.suggestions.bodyMin": "صفحة الاقتراحات: الاقتراح أقل من خمسة أحرف",
  "x.err.reports.targetRequired": "الإبلاغ: لم يُحدد منتج أو أسرة واحدة",
  "x.err.reports.targetUnavailable": "الإبلاغ: المنتج أو الأسرة غير متاح",
  "x.err.receipts.noneWaiting": "تأكيد استلام الطلب: لا يوجد طلب ينتظر تأكيدك",
  "x.err.account.deleteConfirm":
    "حذف حسابي: عبارة التأكيد غير مكتوبة كما هي ({phrase} عبارة التأكيد)",
  "x.err.chat.imageTooBig": "المحادثات: صورة أكبر من الحد المسموح",
  "x.err.chat.imageUnreadable": "المحادثات والسند: صورة تالفة أو غير مدعومة",
  "x.err.family.privateSetup": "ملف الأسرة: حفظ المستندات غير مهيأ على الخادم",
  "x.err.family.categoryMissing": "ملف الأسرة أو المنتج: قسم غير موجود",
  "x.err.family.docPhoneMismatch": "ملف الأسرة: رقم المستند لا يطابق الجوال",
  "x.err.family.docInvalid": "ملف الأسرة: مستند الأهلية غير صالح",
  "x.err.family.suspendedEdit": "ملف الأسرة: محاولة التعديل والحساب موقوف",
  "x.err.family.categoryRequired": "ملف الأسرة: لم تُختر أقسام",
  "x.err.family.tradeName": "ملف الأسرة: الاسم التجاري فارغ",
  "x.err.product.idRequired": "المنتجات: طلب بلا منتج",
  "x.err.product.detailsShort": "المنتجات: وصف المنتج قصير",
  "x.err.product.noProfile": "المنتجات: الأسرة بلا ملف معتمد",
  "x.err.product.foreignCategory": "المنتجات: قسم ليس من أقسام الأسرة",
  "x.err.product.libraryPhoto": "المنتجات: صورة ليست من مكتبة الأسرة",
  "x.err.family.docExpired": "ملف الأسرة: المستند منتهي",
  "x.err.product.hiddenByAdmin": "المنتجات: إظهار منتج أخفته الإدارة",
  "x.err.product.hiddenUntilDocs": "المنتجات: إظهار منتج قبل رفع المستندات",
  "x.err.general.badOrigin": "عام: طلب من خارج الموقع",
  "x.err.general.securitySetup": "عام: إعداد الأمان ناقص على الخادم",
  "x.err.general.storageSetup": "عام: التخزين الخاص غير مهيأ على الخادم",
  "x.err.general.storageUnsafe": "عام: إعداد التخزين غير آمن على الخادم",
  "x.err.review.passwordOnly": "مراجعة المتجر: طلب رمز لحساب مراجعة",
  "x.err.review.closed": "مراجعة المتجر: الدخول ووضع المراجعة مغلق",
  "x.err.review.chatUnavailable": "مراجعة المتجر: محادثة خارج حسابات المراجعة",
  "x.err.family.deliveryMode": "ملف الأسرة: لم تُختر طريقة تسليم",
  "x.err.family.pickupLocation": "ملف الأسرة: موقع التسليم المباشر فارغ",
  "x.err.family.location": "ملف الأسرة: موقع الأسرة ناقص",
  "x.err.recipes.notFound":
    "مكتبة الطبخات: تقييم طبخة غير موجودة أو غير منشورة",
  "x.err.recipes.likersOwner": "مكتبة الطبخات: غير الكاتب يطلب قائمة المعجبين",
  "x.err.recipes.likeOwn": "مكتبة الطبخات: الكاتب يعجب بطبخته",
  "x.err.recipes.rateOwn": "مكتبة الطبخات: الكاتب يقيّم طبخته",
  "x.err.interest.familyOnly": "قائمة المهتمين: الصفحة لغير الأسرة المعتمدة",
  "x.err.interest.ownFamily": "قائمة المهتمين: الأسرة تنضم لقائمتها",
  "x.err.interest.contactsOnly": "قائمة المهتمين: دعوة من لم يتعامل مع الأسرة",
  "x.err.interest.already": "قائمة المهتمين: دعوة عضو منضم",
  "x.err.interest.dailyLimit": "قائمة المهتمين: تجاوز حد الرسائل اليومي",
  "x.err.interest.empty": "قائمة المهتمين: إرسال لقائمة فارغة",
};

export const group = "رسائل الأخطاء: الحساب والأسرة والعامة";
