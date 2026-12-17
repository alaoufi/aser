/**
 * «رسائل الأخطاء: الحساب والأسرة والعامة» في «نصوص الموقع» (طلب المالك 2026-12-17: مراجعة كل نصوص الموقع؛ النص المعروض وتعريف بمكانه).
 * كل نص هنا يطابق حرفيًا رسالة الخطأ في الخادم، فتعرض src/server/http.ts ما عدّلته الإدارة.
 */
export const texts = {
  "x.err.general.failed": "تعذر إكمال الطلب، يرجى المحاولة لاحقًا",
  "x.err.general.invalidLink": "تحقق من البيانات والارتباط بالسجلات المعتمدة",
  "x.err.general.duplicate": "السجل موجود بالفعل أو الرابط مستخدم",
  "x.err.general.badBody": "بيانات الطلب غير صحيحة",
  "x.err.auth.loginRequired": "يرجى تسجيل الدخول",
  "x.err.auth.noAccess": "لا تملك صلاحية الوصول",
  "x.err.auth.tooManyAttempts": "محاولات كثيرة، يرجى المحاولة لاحقًا",
  "x.err.auth.registrationClosed":
    "التسجيل غير متاح حتى اعتماد خدمات التحقق وحفظ المستندات",
  "x.err.auth.phoneRegistered":
    "الجوال مسجل؛ ادخل بكلمة المرور أو استخدم نسيت كلمة المرور",
  "x.err.auth.noAccountForPhone":
    "لا يوجد حساب لهذا الجوال؛ أنشئ حسابًا جديدًا",
  "x.err.auth.otpSendFailed": "تعذر إرسال رمز التحقق",
  "x.err.auth.verifyUnavailable": "خدمة التحقق غير متاحة",
  "x.err.auth.otpInvalid": "رمز التحقق غير صحيح أو منتهي الصلاحية",
  "x.err.auth.passwordMin": "كلمة المرور أربع خانات على الأقل",
  "x.err.auth.passwordMax": "كلمة المرور طويلة جدًا",
  "x.err.auth.usernameInvalid":
    "اسم المستخدم من 3 إلى 40 حرفًا أو رقمًا أو . _ - ولا يكون رقم جوال",
  "x.err.auth.accountSuspended": "هذا الحساب موقوف؛ تواصل مع إدارة المنصة",
  "x.err.auth.wrongCredentials": "اسم الدخول أو كلمة المرور غير صحيحة",
  "x.err.auth.loginLimit": "تجاوزت الحد المسموح من محاولات الدخول",
  "x.err.auth.freshOtpRequired": "يلزم تحقق جديد بالجوال لتعيين كلمة المرور",
  "x.err.auth.usernameTaken": "اسم المستخدم مستخدم، اختر اسمًا آخر",
  "x.err.account.nameMin": "الاسم حرفان على الأقل",
  "x.err.account.currentPasswordWrong": "كلمة المرور الحالية غير صحيحة",
  "x.err.account.notFound": "الحساب غير موجود",
  "x.err.account.memberNotFound": "العضو غير موجود",
  "x.err.account.courierNoSwitch": "حساب المندوب لا يتحول من هنا",
  "x.err.account.familySuspended": "ملف الأسرة موقوف من الإدارة",
  "x.err.account.typeUnknown": "نوع الحساب غير معروف",
  "x.err.familyFile.httpsUrl": "استخدم رابط HTTPS صحيحًا دون بيانات دخول",
  "x.err.familyFile.socialMismatch": "الرابط لا يطابق منصة التواصل المختارة",
  "x.err.familyFile.closeAfterOpen": "وقت الإغلاق يجب أن يلي وقت الفتح",
  "x.err.familyFile.nationalId": "رقم الهوية عشرة أرقام فقط",
  "x.err.familyFile.tradeNameMin": "اكتب الاسم التجاري المعلن حرفين على الأقل",
  "x.err.familyFile.workplaceMin": "أدخل مكان مزاولة العمل بالتفصيل",
  "x.err.familyFile.socialDuplicate": "تكرار منصة التواصل",
  "x.err.familyFile.dayDuplicate": "تكرار يوم العمل",
  "x.err.familyFile.cityDuplicate": "تكرار مدينة التوصيل",
  "x.err.familyFile.exceptionMin": "اشرح طلب الاستثناء في عشرة أحرف على الأقل",
  "x.err.familyFile.pickupRequired": "حدد وسيلة استلام واحدة على الأقل",
  "x.err.familyFile.profileFirst": "سجّل ملف الأسرة المنتجة أولًا",
  "x.err.familyFile.paletteMissing": "اللون غير موجود في المكتبة",
  "x.err.familyFile.patternMissing": "الزخرفة غير موجودة في المكتبة",
  "x.err.familyFile.brandPremium":
    "هذه من مكتبة الهويات المميزة، وستتاح قريبًا ضمن الهوية الاحترافية",
  "x.err.familyFile.brandTaken":
    "هذا اللون مع هذه الزخرفة لأسرة أخرى في مدينتك؛ غيّر اللون أو الزخرفة لتتميز",
  "x.err.familyFile.noFamilyForViews": "لا يوجد ملف أسرة منتجة لهذا الحساب",
  "x.err.familyFile.createProfileFirst": "أنشئ ملف الأسرة المنتجة أولًا",
  "x.err.familyFile.coverageCenterName": "أدخل اسم المركز أو الحي",
  "x.err.familyFile.coverageDuplicate": "لا تكرر نطاق التغطية",
  "x.err.familyFile.coverageMax": "يمكن حفظ مئة نطاق تغطية كحد أقصى",
  "x.err.familyFile.coverageCenterDuplicate":
    "لا تكرر المركز أو الحي في المدينة نفسها",
  "x.err.familyFile.coverageChooseNode": "اختر مدينة أو مركزًا أو حيًا قائمًا",
  "x.err.familyFile.coverageChooseCity": "اختر مدينة قائمة للأحياء والمراكز",
  "x.err.familyFile.zonePointOutside": "النقطة خارج المملكة",
  "x.err.familyFile.zoneName": "سمِّ المنطقة",
  "x.err.familyFile.zonePoints": "المنطقة تحتاج ثلاث نقاط على الأقل",
  "x.err.familyFile.zonesMax": "عشر مناطق كحد أقصى",
  "x.err.familyFile.zonesFamilyOnly": "مناطق التوصيل للأسر المنتجة المسجلة فقط",
  "x.err.file.productImageMax": "الحد الأعلى للصورة 5 ميجابايت",
  "x.err.file.productImageType": "الصورة يجب أن تكون JPEG أو PNG",
  "x.err.file.productImageUnreadable":
    "تعذر قراءة الصورة، استخدم صورة JPEG أو PNG سليمة",
  "x.err.file.productNotEditable": "المنتج غير موجود أو غير قابل للتعديل",
  "x.err.file.imageNotFound": "الصورة غير موجودة",
  "x.err.file.sizeNotAllowed": "حجم الملف غير مسموح",
  "x.err.file.typeNotAllowed": "نوع الملف أو محتواه غير مسموح",
  "x.err.file.documentMax": "الحد الأعلى للملف 10 ميجابايت",
  "x.err.file.documentNotFound": "المستند غير موجود",
  "x.err.file.documentRequestMax": "يلزم ملف بحد أقصى 10 ميجابايت",
  "x.err.file.documentRequired": "الملف ونوع المستند مطلوبان",
  "x.err.general.requestTooLarge": "حجم الطلب كبير",
  "x.err.general.invalidData": "بيانات غير صحيحة",
  "x.err.general.notFound": "غير موجود",
  "x.err.general.unknownPlacement": "مكان غير معروف",
  "x.err.general.pageNotFound": "الصفحة غير موجودة",
  "x.err.support.bodyMin": "اكتب رسالتك",
  "x.err.support.bodyMax": "الرسالة أطول من 3000 حرف",
  "x.err.support.subjectMin": "اكتب عنوانًا قصيرًا",
  "x.err.support.notFound": "الرسالة غير موجودة",
  "x.err.location.outsideKsa": "الموقع المختار خارج المملكة",
  "x.err.location.chooseCity": "اختر المدينة من القائمة",
  "x.err.share.notShareable": "لا يمكن مشاركة هذه الصفحة",
  "x.err.share.linkFailed": "تعذّر إنشاء رابط المشاركة؛ أعد المحاولة",
  "x.err.share.familyUnavailable": "الأسرة المنتجة غير متاحة",
  "x.err.share.targetRequired": "حدد المنتج أو الأسرة",
  "x.err.push.subscriptionInvalid": "رابط الاشتراك غير صالح",
  "x.err.suggestions.bodyMin": "اكتب اقتراحك في خمسة أحرف على الأقل",
  "x.err.reports.targetRequired": "حدد منتجًا أو أسرة واحدة للبلاغ",
  "x.err.reports.targetUnavailable": "المنتج أو الأسرة المنتجة غير متاح",
  "x.err.receipts.noneWaiting": "لا يوجد طلب ينتظر تأكيدك",
  "x.err.account.deleteConfirm": "اكتب «{phrase}» لتأكيد الحذف",
} as const;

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
};

export const group = "رسائل الأخطاء: الحساب والأسرة والعامة";
