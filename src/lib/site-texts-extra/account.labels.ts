/** أوصاف نصوص account.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./account";

export const labels: Record<keyof typeof texts, string> = {
  "x.account.kind.courier": "نوع الحساب تحت الاسم: مندوب",
  "x.account.kind.family": "نوع الحساب تحت الاسم: أسرة منتجة",
  "x.account.kind.customer": "نوع الحساب تحت الاسم: عميل",
  "x.account.memberNo": "رقم العضو فوق الاسم: الكلمة قبل الرقم وتلميحها",
  "x.account.nav.home": "قائمة حسابي: رابط الرئيسية",
  "x.account.nav.orders": "قائمة حسابي: رابط طلباتي",
  "x.account.nav.messages": "قائمة حسابي: رابط المحادثات",
  "x.account.nav.directory": "قائمة حسابي: رابط دليلي",
  "x.account.nav.familyRequests": "قائمة حسابي: رابط طلبات العملاء (للأسرة)",
  "x.account.nav.askFamilies": "قائمة حسابي: رابط اطلب من الأسر (للعميل)",
  "x.account.nav.subscriptions": "قائمة حسابي: رابط اشتراكاتي",
  "x.account.nav.me": "قائمة حسابي: رابط معلوماتي",
  "x.account.nav.courierPanel": "قائمة حسابي: رابط لوحة المندوب",
  "x.account.nav.dashboard": "قائمة حسابي: رابط لوحة الأسرة",
  "x.account.nav.myCouriers": "قائمة حسابي: رابط مندوبي الخاص (للأسرة)",
  "x.account.nav.offers": "قائمة حسابي: رابط العروض الخاصة",
  "x.account.nav.couriers": "قائمة حسابي: رابط المندوبين",
  "x.account.nav.familyDashboard": "قائمة حسابي: رابط لوحتي كأسرة (للمدير)",
  "x.account.nav.joinFamily": "قائمة حسابي: رابط طلب انضمام كأسرة",
  "x.account.nav.hello": "قائمة حسابي: التحية قبل اسم صاحب الحساب",
  "x.account.nav.aria": "قائمة حسابي: اسم القائمة لقارئ الشاشة",
  "x.account.nav.menuButton": "قائمة حسابي: نص زر فتح القائمة",
  "x.account.familyTabs.home": "تبويبات لوحة الأسرة: تبويب «الرئيسية»",
  "x.account.familyTabs.products": "تبويبات لوحة الأسرة: تبويب «المنتجات»",
  "x.account.familyTabs.orders": "تبويبات لوحة الأسرة: تبويب «الطلبات»",
  "x.account.familyTabs.offers": "تبويبات لوحة الأسرة: تبويب «العروض»",
  "x.account.familyTabs.subscriptions":
    "تبويبات لوحة الأسرة: تبويب «الاشتراكات»",
  "x.account.familyTabs.library": "تبويبات لوحة الأسرة: تبويب «مكتبة الصور»",
  "x.account.familyTabs.views": "تبويبات لوحة الأسرة: تبويب «المشاهدات»",
  "x.account.familyTabs.coverage": "تبويبات لوحة الأسرة: تبويب «التغطية»",
  "x.account.familyTabs.couriers": "تبويبات لوحة الأسرة: تبويب «مندوبي الخاص»",
  "x.account.familyTabs.aria": "تبويبات لوحة الأسرة: اسم الشريط لقارئ الشاشة",
  "x.account.checking": "صفحات الحساب والدخول: رسالة انتظار التحقق من الحساب",
  "x.account.guard.loginBefore":
    "صفحات الحساب لغير المسجَّل: الكلمة قبل رابط تسجيل الدخول",
  "x.account.guard.loginLink":
    "صفحات الحساب لغير المسجَّل: نص رابط تسجيل الدخول",
  "x.account.guard.loginAfter":
    "صفحات الحساب لغير المسجَّل: الكلمة بعد رابط تسجيل الدخول",
  "x.account.guard.adminOnly": "صفحات الإدارة: رسالة من لا يملك الصلاحية",
  "x.account.delete.done": "حذف الحساب: رسالة بعد اكتمال الحذف",
  "x.account.delete.doneHome": "حذف الحساب: رابط العودة للرئيسية بعد الحذف",
  "x.account.delete.loginBefore":
    "حذف الحساب لغير المسجَّل: النص قبل رابط الدخول",
  "x.account.delete.loginLink": "حذف الحساب لغير المسجَّل: نص رابط الدخول",
  "x.account.delete.loginAfter":
    "حذف الحساب لغير المسجَّل: النص بعد رابط الدخول",
  "x.account.delete.lastConfirm": "حذف الحساب: رسالة التأكيد الأخير قبل الحذف",
  "x.account.delete.confirmTitle": "حذف الحساب: عنوان نموذج التأكيد",
  "x.account.delete.accountLabel": "حذف الحساب: الكلمة قبل اسم الحساب وجواله",
  "x.account.delete.typeToConfirm":
    "حذف الحساب: عنوان خانة كتابة عبارة التأكيد ({word} العبارة المطلوبة، وبعدها الصيغة اللاتينية)",
  "x.account.delete.deleting": "حذف الحساب: نص الزر أثناء الحذف",
  "x.account.delete.submit": "حذف الحساب: زر الحذف النهائي",
  "x.account.delete.sectionAria":
    "حذف الحساب داخل الحساب: اسم القسم لقارئ الشاشة",
  "x.account.delete.open": "حذف الحساب داخل الحساب: زر بدء الحذف",
  "x.account.delete.askTitle": "حذف الحساب داخل الحساب: عنوان رسالة التحذير",
  "x.account.delete.askBody": "حذف الحساب داخل الحساب: نص التحذير بما يُحذف",
  "x.account.delete.keep":
    "حذف الحساب داخل الحساب: زر التراجع في رسالة التحذير",
  "x.account.delete.yes": "حذف الحساب داخل الحساب: زر المتابعة للحذف",
  "x.account.delete.cancel":
    "حذف الحساب داخل الحساب: زر الإلغاء تحت نموذج التأكيد",
  "x.account.password.hideAria": "حقل كلمة المرور: وصف زر الإخفاء لقارئ الشاشة",
  "x.account.password.showAria": "حقل كلمة المرور: وصف زر الإظهار لقارئ الشاشة",
  "x.account.password.hide": "حقل كلمة المرور: زر الإخفاء",
  "x.account.password.show": "حقل كلمة المرور: زر الإظهار",
  "x.account.issues.field": "رسالة نواقص النموذج: اسم الحقل إن لم يُعرف عنوانه",
  "x.account.issues.chooseOne":
    "رسالة نواقص النموذج: سبب خانة اختيار لم يُختر منها",
  "x.account.issues.notChosen": "رسالة نواقص النموذج: سبب قائمة لم يُختر منها",
  "x.account.issues.required": "رسالة نواقص النموذج: سبب حقل مطلوب فارغ",
  "x.account.issues.tooShort":
    "رسالة نواقص النموذج: سبب نص قصير ({n} أقل عدد أحرف)",
  "x.account.issues.exactDigits":
    "رسالة نواقص النموذج: سبب رقم بطول غير صحيح ({n} عدد الأرقام)",
  "x.account.issues.badFormat": "رسالة نواقص النموذج: سبب صيغة غير صحيحة",
  "x.account.issues.outOfRange":
    "رسالة نواقص النموذج: سبب رقم خارج الحد المسموح",
  "x.account.issues.incomplete": "رسالة نواقص النموذج: سبب عام لحقل غير مكتمل",
  "x.account.issues.leftOne": "رسالة نواقص النموذج: العنوان عند نقص واحد",
  "x.account.issues.leftMany":
    "رسالة نواقص النموذج: العنوان عند عدة نواقص ({n} عددها)",
  "x.account.share.button": "زر المشاركة في لوحة الأسرة: النص الافتراضي للزر",
  "x.account.share.copied": "زر المشاركة في لوحة الأسرة: رسالة نسخ الرابط",
  "x.account.share.copyFallback":
    "زر المشاركة في لوحة الأسرة: رسالة تعذر النسخ التلقائي",
  "x.account.share.whatsapp":
    "زر المشاركة في لوحة الأسرة: رابط المشاركة بواتساب",
  "x.account.login.usernameOptional":
    "إعداد بيانات الدخول: عنوان خانة اسم المستخدم الاختياري",
  "x.account.login.usernameHint":
    "إعداد بيانات الدخول: تلميح خانة اسم المستخدم",
  "x.account.login.clearUsername":
    "إعداد بيانات الدخول: خانة إلغاء اسم المستخدم المخصص",
  "x.account.login.newPassword":
    "إعداد بيانات الدخول: عنوان خانة كلمة المرور الجديدة",
  "x.account.login.newPasswordHint":
    "إعداد بيانات الدخول: تلميح خانة كلمة المرور الجديدة",
  "x.account.login.confirmPassword":
    "الدخول والتسجيل: عنوان خانة تأكيد كلمة المرور",
  "x.account.login.saveCredentials": "إعداد بيانات الدخول: زر الحفظ",
  "x.account.login.adminNotice": "دخول حساب الإدارة: تنبيه إرسال رمز الدخول",
  "x.account.login.adminCode": "دخول حساب الإدارة: عنوان خانة الرمز",
  "x.account.login.adminChecking": "دخول حساب الإدارة: نص الزر أثناء التحقق",
  "x.account.login.adminConfirm": "دخول حساب الإدارة: زر تأكيد الدخول",
  "x.account.login.adminBack": "دخول حساب الإدارة: زر الرجوع",
  "x.account.login.identifier":
    "الدخول بكلمة المرور: عنوان خانة اسم المستخدم أو الجوال",
  "x.account.login.password": "الدخول والتسجيل: عنوان خانة كلمة المرور",
  "x.account.login.entering": "الدخول بكلمة المرور: نص الزر أثناء الدخول",
  "x.account.login.enter": "الدخول بكلمة المرور: زر الدخول",
  "x.account.login.invite": "التسجيل: عنوان خانة رقم الدعوة",
  "x.account.login.invitePlaceholder":
    "التسجيل: النص الباهت داخل خانة رقم الدعوة",
  "x.account.login.phone":
    "التسجيل واستعادة كلمة المرور: عنوان خانة رقم الجوال",
  "x.account.login.code": "التسجيل واستعادة كلمة المرور: عنوان خانة رمز التحقق",
  "x.account.login.continuing":
    "التسجيل واستعادة كلمة المرور: نص الزر أثناء الانتظار",
  "x.account.login.verify": "التسجيل واستعادة كلمة المرور: زر التحقق من الرمز",
  "x.account.login.sendCode":
    "التسجيل واستعادة كلمة المرور: زر إرسال رمز التحقق",
  "x.account.login.resendIn":
    "التسجيل واستعادة كلمة المرور: زر إعادة الإرسال أثناء العد ({n} الثواني الباقية)",
  "x.account.login.resend":
    "التسجيل واستعادة كلمة المرور: زر إعادة إرسال الرمز",
  "x.account.login.changeNumber":
    "التسجيل واستعادة كلمة المرور: زر تغيير الرقم",
  "x.account.login.modePassword":
    "نموذج الدخول: زر الانتقال إلى الدخول بكلمة المرور",
  "x.account.login.modeSignup": "نموذج الدخول: زر الانتقال إلى إنشاء حساب",
  "x.account.login.modeRecover":
    "نموذج الدخول: زر الانتقال إلى استعادة كلمة المرور",
  "x.account.login.reverify":
    "إعداد بيانات الدخول: خطأ انتهاء إذن تعيين كلمة المرور",
  "x.account.login.mismatch": "الدخول والتسجيل: خطأ عدم تطابق كلمتي المرور",
  "x.account.login.noCredentialGrant":
    "التسجيل واستعادة كلمة المرور: خطأ تعذر إذن إعداد كلمة المرور",
  "x.account.login.already.title":
    "صفحة الدخول لمن هو مسجَّل: العنوان ({name} اسم العضو)",
  "x.account.login.already.body":
    "صفحة الدخول لمن هو مسجَّل: الجملة تحت العنوان",
  "x.account.login.already.go":
    "صفحة الدخول لمن هو مسجَّل: زر المتابعة إلى الحساب",
  "x.account.login.title.verified":
    "نموذج الدخول: العنوان بعد التحقق من الجوال",
  "x.account.login.title.password": "نموذج الدخول: عنوان الدخول بكلمة المرور",
  "x.account.login.title.signup": "نموذج الدخول: عنوان إنشاء حساب جديد",
  "x.account.login.title.recover": "نموذج الدخول: عنوان استعادة كلمة المرور",
  "x.account.login.intro.verified":
    "نموذج الدخول: الشرح تحت العنوان بعد التحقق من الجوال",
  "x.account.login.intro.password":
    "نموذج الدخول: الشرح تحت عنوان الدخول بكلمة المرور",
  "x.account.login.intro.recover":
    "نموذج الدخول: الشرح تحت عنوان استعادة كلمة المرور",
  "x.account.login.closed": "نموذج الدخول: تنبيه إغلاق التسجيل والتحقق بالجوال",
  "x.account.login.reverifyButton":
    "إعداد بيانات الدخول: زر إعادة التحقق من الجوال",
  "x.account.me.tab.profile": "معلوماتي: تبويب «البيانات الشخصية»",
  "x.account.me.tab.invite": "معلوماتي: تبويب «ادعُ صديقًا»",
  "x.account.me.tab.password": "معلوماتي: تبويب «كلمة المرور»",
  "x.account.me.tab.look": "معلوماتي: تبويب «المظهر»",
  "x.account.me.tab.delete": "معلوماتي: تبويب «حذف الحساب»",
  "x.account.me.title": "معلوماتي: عنوان الصفحة",
  "x.account.me.intro": "معلوماتي: الجملة التعريفية تحت العنوان",
  "x.account.me.introFamily": "معلوماتي: تتمة الجملة التعريفية لحساب الأسرة",
  "x.account.me.introAdmin":
    "معلوماتي: تتمة الجملة التعريفية لمن له صلاحية إدارة",
  "x.account.me.tabsAria": "معلوماتي: اسم شريط التبويبات لقارئ الشاشة",
  "x.account.me.profile.title": "معلوماتي ← البيانات الشخصية: عنوان النموذج",
  "x.account.me.profile.saved": "معلوماتي ← البيانات الشخصية: رسالة حفظ الاسم",
  "x.account.me.profile.name": "معلوماتي ← البيانات الشخصية: عنوان خانة الاسم",
  "x.account.me.profile.phone":
    "معلوماتي ← البيانات الشخصية: عنوان خانة رقم الجوال",
  "x.account.me.profile.username":
    "معلوماتي ← البيانات الشخصية: عنوان خانة اسم المستخدم",
  "x.account.me.profile.save": "معلوماتي ← البيانات الشخصية: زر حفظ الاسم",
  "x.account.me.password.title": "معلوماتي ← كلمة المرور: عنوان النموذج",
  "x.account.me.password.mismatch":
    "معلوماتي ← كلمة المرور: خطأ عدم تطابق الكلمتين",
  "x.account.me.password.changed": "معلوماتي ← كلمة المرور: رسالة نجاح التغيير",
  "x.account.me.password.current":
    "معلوماتي ← كلمة المرور: عنوان خانة الكلمة الحالية",
  "x.account.me.password.new":
    "معلوماتي ← كلمة المرور: عنوان خانة الكلمة الجديدة",
  "x.account.me.password.confirm":
    "معلوماتي ← كلمة المرور: عنوان خانة تأكيد الكلمة الجديدة",
  "x.account.me.password.submit": "معلوماتي ← كلمة المرور: زر التغيير",
  "x.account.me.delete.title": "معلوماتي ← حذف الحساب: عنوان القسم",
  "x.account.me.delete.body": "معلوماتي ← حذف الحساب: الشرح",
  "x.account.me.delete.link": "معلوماتي ← حذف الحساب: رابط صفحة الحذف",
  "x.account.me.look.title": "معلوماتي ← المظهر: عنوان القسم",
  "x.account.me.look.body": "معلوماتي ← المظهر: الشرح",
  "x.account.me.look.legend":
    "معلوماتي ← المظهر: اسم مجموعة الخيارات لقارئ الشاشة",
  "x.account.me.look.classic": "معلوماتي ← المظهر: اسم المظهر الكلاسيكي",
  "x.account.me.look.classicHint": "معلوماتي ← المظهر: وصف المظهر الكلاسيكي",
  "x.account.me.look.najdi": "معلوماتي ← المظهر: اسم مظهر الباب النجدي",
  "x.account.me.look.modern": "معلوماتي ← المظهر: اسم المظهر الحديث",
  "x.account.me.look.modernHint": "معلوماتي ← المظهر: وصف المظهر الحديث",
  "x.account.me.look.gate": "معلوماتي ← المظهر: اسم مظهر البوابة والمائدة",
  "x.account.me.look.gateHint": "معلوماتي ← المظهر: وصف مظهر البوابة والمائدة",
  "x.account.me.look.najdiHint": "معلوماتي ← المظهر: وصف مظهر الباب النجدي",
  "x.account.me.look.chosen": "معلوماتي ← المظهر: شارة المظهر المختار",
  "x.account.me.invite.loading": "معلوماتي ← ادعُ صديقًا: رسالة انتظار التحميل",
  "x.account.me.invite.shareTitle":
    "معلوماتي ← ادعُ صديقًا: عنوان المشاركة في قائمة مشاركة الجوال",
  "x.account.chatOrders.optionPrice":
    "الطلب داخل المحادثة: السعر والوحدة بجانب اسم المنتج في القائمة ({price} السعر، {unit} الوحدة)",
  "x.account.chat.tab.family": "صفحة المحادثات: تبويب محادثات الأسر المنتجة",
  "x.account.chat.tab.courier": "صفحة المحادثات: تبويب محادثات المندوبين",
  "x.account.chat.tab.customer": "صفحة المحادثات: تبويب محادثات العملاء",
  "x.account.chat.deletedNotice": "صفحة المحادثات: رسالة بعد حذف محادثة",
  "x.account.chat.listTitle": "صفحة المحادثات: عنوان قائمة المحادثات",
  "x.account.chat.tabsAria": "صفحة المحادثات: اسم شريط التبويبات لقارئ الشاشة",
  "x.account.chat.unreadTab":
    "صفحة المحادثات: الكلمة بعد عدد غير المقروء في التبويب (لقارئ الشاشة)",
  "x.account.chat.loadingList": "صفحة المحادثات: رسالة انتظار تحميل القائمة",
  "x.account.chat.empty.family": "صفحة المحادثات: رسالة لا محادثات مع الأسر",
  "x.account.chat.empty.familyLink":
    "صفحة المحادثات: رابط تصفح الأسر عند خلو القائمة",
  "x.account.chat.empty.courier":
    "صفحة المحادثات: رسالة لا محادثات مع المندوبين",
  "x.account.chat.empty.courierLink":
    "صفحة المحادثات: رابط تصفح المندوبين عند خلو القائمة",
  "x.account.chat.empty.customer":
    "صفحة المحادثات: رسالة لا محادثات مع العملاء",
  "x.account.chat.startPreview":
    "صفحة المحادثات: السطر تحت اسم محادثة بلا رسائل",
  "x.account.chat.unreadItem":
    "صفحة المحادثات: الكلمة بعد عدد غير المقروء في المحادثة (لقارئ الشاشة)",
  "x.account.chat.threadAria":
    "صفحة المحادثات: اسم منطقة المحادثة المفتوحة لقارئ الشاشة",
  "x.account.chat.choose": "صفحة المحادثات: رسالة قبل اختيار محادثة",
  "x.account.chat.notice.reported": "المحادثة: رسالة بعد إرسال البلاغ",
  "x.account.chat.notice.blocked": "المحادثة: رسالة بعد الحظر",
  "x.account.chat.notice.unblocked": "المحادثة: رسالة بعد إلغاء الحظر",
  "x.account.chat.gone": "المحادثة: رسالة حذفها من الطرف الآخر وهي مفتوحة",
  "x.account.chat.goneBack": "المحادثة: زر الرجوع للقائمة بعد حذفها",
  "x.account.chat.opening":
    "المحادثة وأزرار المراسلة: رسالة انتظار فتح المحادثة",
  "x.account.chat.backAria": "المحادثة: وصف زر الرجوع للقائمة لقارئ الشاشة",
  "x.account.chat.menuAria": "المحادثة: وصف زر الخيارات ⋮ لقارئ الشاشة",
  "x.account.chat.report":
    "المحادثة: خيار الإبلاغ في القائمة واسم نموذج البلاغ",
  "x.account.chat.unblock": "المحادثة: خيار إلغاء الحظر في القائمة",
  "x.account.chat.block": "المحادثة: خيار حظر المحادثة في القائمة",
  "x.account.chat.delete": "المحادثة: خيار حذف المحادثة في القائمة",
  "x.account.chat.deleteAsk.title":
    "تأكيد حذف المحادثة: العنوان ({name} اسم الطرف الآخر)",
  "x.account.chat.deleteAsk.body":
    "تأكيد حذف المحادثة: الشرح ({name} اسم الطرف الآخر)",
  "x.account.chat.deleteAsk.yes": "تأكيد حذف المحادثة: زر التأكيد",
  "x.account.chat.back": "تأكيد حذف المحادثة أو حظرها: زر التراجع",
  "x.account.chat.blockAsk.title":
    "تأكيد حظر المحادثة: العنوان ({name} اسم الطرف الآخر)",
  "x.account.chat.blockAsk.body": "تأكيد حظر المحادثة: الشرح",
  "x.account.chat.blockAsk.yes": "تأكيد حظر المحادثة: زر التأكيد",
  "x.account.chat.reportReason": "نموذج البلاغ عن المحادثة: عنوان خانة السبب",
  "x.account.chat.reportBlock":
    "نموذج البلاغ عن المحادثة: خانة حظر المحادثة مع البلاغ",
  "x.account.chat.reportSend": "نموذج البلاغ عن المحادثة: زر الإرسال",
  "x.account.chat.cancel":
    "المحادثة: زر الإلغاء في نموذج البلاغ وفي التسجيل الصوتي",
  "x.account.chat.first": "المحادثة: الجملة الظاهرة قبل أول رسالة",
  "x.account.chat.voiceAria":
    "المحادثة: وصف الرسالة الصوتية لقارئ الشاشة ({time} المدة)",
  "x.account.chat.sendingTick": "المحادثة: وصف علامة 🕓 على رسالة تُرسل الآن",
  "x.account.chat.blockedByMe":
    "المحادثة المحظورة: الجملة مكان خانة الكتابة لمن حظرها",
  "x.account.chat.blockedOther":
    "المحادثة المحظورة: الجملة مكان خانة الكتابة للطرف الآخر",
  "x.account.chat.write": "المحادثة: عنوان خانة الكتابة ونصها الباهت",
  "x.account.chat.sendAria": "المحادثة: وصف زر إرسال الرسالة لقارئ الشاشة",
  "x.account.chat.voice.unsupported":
    "التسجيل الصوتي في المحادثة: خطأ متصفح لا يدعم التسجيل",
  "x.account.chat.voice.denied":
    "التسجيل الصوتي في المحادثة: خطأ منع الميكروفون",
  "x.account.chat.voice.tooShort":
    "التسجيل الصوتي في المحادثة: خطأ تسجيل أقصر من ثانية",
  "x.account.chat.voice.startAria":
    "التسجيل الصوتي في المحادثة: وصف زر الميكروفون لقارئ الشاشة",
  "x.account.chat.voice.startTitle":
    "التسجيل الصوتي في المحادثة: تلميح زر الميكروفون",
  "x.account.chat.voice.sending":
    "التسجيل الصوتي في المحادثة: رسالة أثناء إرسال التسجيل",
  "x.account.chat.voice.recording":
    "التسجيل الصوتي في المحادثة: عدّاد التسجيل ({elapsed} المنقضي، {limit} الحد الأقصى)",
  "x.account.chat.voice.sendAria":
    "التسجيل الصوتي في المحادثة: وصف زر إرسال التسجيل لقارئ الشاشة",
  "x.account.chat.tick.read": "المحادثة: وصف علامة ✓✓ الزرقاء (قُرئت)",
  "x.account.chat.tick.delivered": "المحادثة: وصف علامة ✓✓ الرمادية (وصلت)",
  "x.account.chat.tick.sent": "المحادثة: وصف علامة ✓ (أُرسلت)",
  "x.account.chat.button.login":
    "زر مراسلة الأسرة في صفحة المنتج أو الأسرة: نصه لغير المسجَّل",
  "x.account.chat.button.default":
    "زر مراسلة الأسرة في صفحة المنتج أو الأسرة: نصه الافتراضي",
};

export const group = "المحادثات والحساب والدخول";
