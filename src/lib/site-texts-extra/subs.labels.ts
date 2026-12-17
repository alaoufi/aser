/** أوصاف نصوص subs.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./subs";

export const labels: Record<keyof typeof texts, string> = {
  "x.subs.plan.daily": "الاشتراكات: اسم نوع الاشتراك اليومي",
  "x.subs.plan.weekly": "الاشتراكات: اسم نوع الاشتراك الأسبوعي",
  "x.subs.plan.monthly": "الاشتراكات: اسم نوع الاشتراك الشهري",
  "x.subs.plan.period": "الاشتراكات: اسم نوع الاشتراك لمدة محددة",
  "x.subs.meal.breakfast": "الاشتراكات وتنبيه الطلب الجديد: اسم وجبة الفطور",
  "x.subs.meal.lunch": "الاشتراكات وتنبيه الطلب الجديد: اسم وجبة الغداء",
  "x.subs.meal.dinner": "الاشتراكات وتنبيه الطلب الجديد: اسم وجبة العشاء",
  "x.subs.status.new": "الاشتراكات: حالة الطلب الجديد",
  "x.subs.status.agreed": "الاشتراكات: حالة الطلب المتفق عليه",
  "x.subs.status.declined": "الاشتراكات: حالة الطلب المعتذر عنه",
  "x.subs.status.cancelled": "الاشتراكات: حالة الطلب الملغى",
  "x.subs.menuExample.breakfast":
    "اشتراكات الأسرة: مثال داخل خانة إضافة طبق الفطور",
  "x.subs.menuExample.lunch":
    "اشتراكات الأسرة: مثال داخل خانة إضافة طبق الغداء",
  "x.subs.menuExample.dinner":
    "اشتراكات الأسرة: مثال داخل خانة إضافة طبق العشاء",
  "x.subs.common.withDelivery":
    "الاشتراكات: خيار ووصف «مع التوصيل» (إعدادات الأسرة ونموذج الطلب والطلبات وبطاقة الأسرة)",
  "x.subs.common.pickup":
    "الاشتراكات: وصف «استلام» بلا توصيل (الطلبات وجدول الغد وبطاقة الأسرة)",
  "x.subs.common.delivery":
    "الاشتراكات: كلمة «توصيل» في جدول الغد وفي بند التسليم بالعقد",
  "x.subs.common.daysParen":
    "الاشتراكات: عدد أيام المدة المحددة بعد نوع الاشتراك ({days} عدد الأيام)",
  "x.subs.common.starts":
    "الاشتراكات: كلمة «يبدأ» قبل تاريخ البداية (طلبات الأسرة وعقود الإدارة)",
  "x.subs.common.status": "الاشتراكات: عنوان حالة الطلب قبل قيمتها",
  "x.subs.common.from":
    "الاشتراكات وتنبيه الطلب الجديد: كلمة «من» قبل تاريخ البداية",
  "x.subs.common.to": "الاشتراكات: كلمة «إلى» قبل تاريخ النهاية",
  "x.subs.common.ongoing": "الاشتراكات: وصف الاشتراك بلا تاريخ نهاية",
  "x.subs.common.contractLink":
    "الاشتراكات: رابط عقد الاشتراك (طلبات الأسرة واشتراكاتي)",
  "x.subs.common.mealsLegend":
    "الاشتراكات: عنوان «الوجبات» (إعدادات الأسرة ونموذج الطلب والعقد)",
  "x.subs.common.planType":
    "الاشتراكات: عنوان «نوع الاشتراك» (نموذج الطلب ورسالة الحقل الناقص والعقد)",
  "x.subs.family.title": "اشتراكات الأسرة: عنوان الصفحة",
  "x.subs.family.savedOn": "اشتراكات الأسرة: رسالة الحفظ والاشتراكات مفعّلة",
  "x.subs.family.savedOff": "اشتراكات الأسرة: رسالة الحفظ والاشتراكات متوقفة",
  "x.subs.family.notApproved": "اشتراكات الأسرة: تنبيه الأسرة غير المعتمدة",
  "x.subs.family.acceptStrong":
    "اشتراكات الأسرة: خيار قبول الطلبات (النص العريض)",
  "x.subs.family.acceptRest":
    "اشتراكات الأسرة: خيار قبول الطلبات (بقية الجملة)",
  "x.subs.family.plansLegend": "اشتراكات الأسرة: عنوان أنواع الاشتراك",
  "x.subs.family.deliveryOffHint": "اشتراكات الأسرة: تلميح تعطّل خيار التوصيل",
  "x.subs.family.notesLabel": "اشتراكات الأسرة: عنوان خانة الملاحظات",
  "x.subs.family.notesPlaceholder": "اشتراكات الأسرة: مثال داخل خانة الملاحظات",
  "x.subs.family.saving": "اشتراكات الأسرة: زر الحفظ أثناء الحفظ",
  "x.subs.family.save": "اشتراكات الأسرة: زر الحفظ",
  "x.subs.family.menuTitle": "اشتراكات الأسرة: عنوان قسم قائمة الأطباق",
  "x.subs.family.menuHint": "اشتراكات الأسرة: شرح قائمة الأطباق",
  "x.subs.family.menuEmpty": "اشتراكات الأسرة: وجبة بلا أطباق",
  "x.subs.family.menuDeleteAria":
    "اشتراكات الأسرة: وصف زر حذف الطبق لقارئ الشاشة ({name} اسم الطبق)",
  "x.subs.family.menuDelete": "اشتراكات الأسرة: زر حذف الطبق",
  "x.subs.family.menuNewDish":
    "اشتراكات الأسرة: عنوان خانة الطبق الجديد لقارئ الشاشة ({meal} اسم الوجبة)",
  "x.subs.family.menuAdd": "اشتراكات الأسرة: زر إضافة طبق ({meal} اسم الوجبة)",
  "x.subs.family.tomorrowTitle":
    "اشتراكات الأسرة: عنوان قسم جدول الغد (يليه التاريخ)",
  "x.subs.family.tomorrowEmpty": "اشتراكات الأسرة: جدول الغد فارغ",
  "x.subs.family.noDish": "اشتراكات الأسرة: جدول الغد، المشترك لم يختر طبقًا",
  "x.subs.family.requestsTitle": "اشتراكات الأسرة: عنوان قسم طلبات الاشتراك",
  "x.subs.family.requestsEmpty": "اشتراكات الأسرة: لا طلبات اشتراك",
  "x.subs.family.customerAgreedNotice":
    "اشتراكات الأسرة: تنبيه أن العميل ضغط «تم الاتفاق»",
  "x.subs.family.approvedSaved":
    "اشتراكات الأسرة: رسالة نجاح الموافقة على الاتفاق",
  "x.subs.family.approve": "اشتراكات الأسرة: زر الموافقة على الاتفاق",
  "x.subs.family.waitingCustomer":
    "اشتراكات الأسرة: بانتظار ضغط العميل «تم الاتفاق»",
  "x.subs.family.decline": "اشتراكات الأسرة: زر الاعتذار عن الطلب",
  "x.subs.family.chatLink": "اشتراكات الأسرة: رابط المحادثة مع العميل",
  "x.subs.request.loginCta":
    "طلب الاشتراك (بطاقة الأسرة): زر الزائر غير المسجّل",
  "x.subs.request.open": "طلب الاشتراك (بطاقة الأسرة): زر فتح النموذج",
  "x.subs.request.mealRequired": "طلب الاشتراك: خطأ عدم اختيار وجبة",
  "x.subs.request.formAria":
    "طلب الاشتراك: اسم النموذج لقارئ الشاشة ({name} اسم الأسرة)",
  "x.subs.request.startLabel":
    "طلب الاشتراك: عنوان تاريخ البدء ({plan} نوع الاشتراك)",
  "x.subs.request.days": "طلب الاشتراك: عنوان خانة عدد الأيام للمدة المحددة",
  "x.subs.request.locationLabel": "طلب الاشتراك: عنوان خانة موقع التوصيل",
  "x.subs.request.locationHint": "طلب الاشتراك: تلميح خانة موقع التوصيل",
  "x.subs.request.notes": "طلب الاشتراك: عنوان خانة الملاحظات",
  "x.subs.request.sending": "طلب الاشتراك: زر الإرسال أثناء الإرسال",
  "x.subs.request.submit": "طلب الاشتراك: زر الإرسال",
  "x.subs.request.cancel": "طلب الاشتراك: زر الإلغاء",
  "x.subs.mine.title": "اشتراكاتي: عنوان الصفحة",
  "x.subs.mine.empty": "اشتراكاتي: لا اشتراكات",
  "x.subs.mine.browse": "اشتراكاتي: رابط تصفح الأسر عند عدم وجود اشتراكات",
  "x.subs.mine.cardAria":
    "اشتراكاتي: اسم بطاقة الاشتراك لقارئ الشاشة ({name} اسم الأسرة)",
  "x.subs.mine.chat": "اشتراكاتي: رابط المحادثة مع الأسرة",
  "x.subs.mine.agreedWaiting": "اشتراكاتي: تنبيه بانتظار موافقة الأسرة",
  "x.subs.mine.agreeSaved": "اشتراكاتي: رسالة نجاح ضغط «تم الاتفاق»",
  "x.subs.mine.agree": "اشتراكاتي: زر «تم الاتفاق مع الأسرة»",
  "x.subs.mine.agreeHint": "اشتراكاتي: تلميح تحت زر «تم الاتفاق»",
  "x.subs.mine.pickAfter": "اشتراكاتي: تنبيه اختيار الأطباق بعد موافقة الأسرة",
  "x.subs.mine.defaultsTitle": "اشتراكاتي: عنوان الأطباق الدائمة",
  "x.subs.mine.defaultSaved":
    "اشتراكاتي: رسالة حفظ الطبق الدائم ({meal} اسم الوجبة)",
  "x.subs.mine.pickDish": "اشتراكاتي: الخيار الأول في قائمة الطبق الدائم",
  "x.subs.mine.noDishes": "اشتراكاتي: قائمة الطبق الدائم والأسرة بلا أطباق",
  "x.subs.mine.goneDish":
    "اشتراكاتي: طبق دائم حُذف من قائمة الأسرة ({name} اسم الطبق)",
  "x.subs.mine.upcomingTitle": "اشتراكاتي: عنوان الأيام القادمة",
  "x.subs.mine.upcomingHintBefore":
    "اشتراكاتي: شرح الأيام القادمة، ما قبل تاريخ اليوم",
  "x.subs.mine.upcomingHintAfter":
    "اشتراكاتي: شرح الأيام القادمة، ما بعد تاريخ اليوم",
  "x.subs.mine.daySaved":
    "اشتراكاتي: رسالة تعديل طبق يوم ({meal} اسم الوجبة، {day} اليوم)",
  "x.subs.mine.defaultOption":
    "اشتراكاتي: خيار الطبق الدائم في قائمة اليوم ({name} اسم الطبق)",
  "x.subs.mine.defaultUnset":
    "اشتراكاتي: خيار الطبق الدائم في قائمة اليوم قبل اختياره",
  "x.subs.contract.aria": "صفحة العقد: اسم العقد لقارئ الشاشة",
  "x.subs.contract.title": "صفحة العقد: العنوان ({number} رقم العقد)",
  "x.subs.contract.lock": "صفحة العقد: سطر العقد المحفوظ",
  "x.subs.contract.family": "صفحة العقد: عنوان بند الأسرة",
  "x.subs.contract.customer": "صفحة العقد: عنوان بند العميل",
  "x.subs.contract.duration": "صفحة العقد: عنوان بند المدة",
  "x.subs.contract.handover": "صفحة العقد: عنوان بند التسليم",
  "x.subs.contract.deliveryTo":
    "صفحة العقد: التسليم بالتوصيل مع الموقع ({location} موقع التوصيل)",
  "x.subs.contract.pickupFamily": "صفحة العقد: التسليم بالاستلام",
  "x.subs.contract.notes": "صفحة العقد: عنوان بند الملاحظات",
  "x.subs.contract.customerAgreed": "صفحة العقد: عنوان وقت موافقة العميل",
  "x.subs.contract.familyAgreed": "صفحة العقد: عنوان وقت موافقة الأسرة",
  "x.subs.contract.transcript": "صفحة العقد: عنوان نسخة المحادثة",
  "x.subs.contract.hash": "صفحة العقد: عنوان بصمة العقد",
  "x.subs.contract.print": "صفحة العقد: زر الطباعة",
  "x.subs.contractsAdmin.title": "الإدارة، عقود الاشتراكات: عنوان القسم",
  "x.subs.contractsAdmin.intro": "الإدارة، عقود الاشتراكات: الشرح",
  "x.subs.contractsAdmin.loading": "الإدارة، عقود الاشتراكات: رسالة التحميل",
  "x.subs.contractsAdmin.item":
    "الإدارة، عقود الاشتراكات: عنوان العقد في القائمة ({number} رقم العقد)",
  "x.subs.contractsAdmin.signed":
    "الإدارة، عقود الاشتراكات: كلمة «وُقّع» قبل وقت التوقيع",
  "x.subs.contractsAdmin.view": "الإدارة، عقود الاشتراكات: رابط عرض العقد",
  "x.subs.contractsAdmin.empty": "الإدارة، عقود الاشتراكات: لا عقود",
  "x.subs.page.emptyTitle": "صفحة الاشتراكات: عنوان الحالة الفارغة",
  "x.subs.page.emptyText": "صفحة الاشتراكات: نص الحالة الفارغة",
  "x.subs.page.listAria": "صفحة الاشتراكات: اسم قائمة الأسر لقارئ الشاشة",
  "x.subs.duration.label": "مدة صلاحية العرض أو الإعلان: العنوان الافتراضي",
  "x.subs.duration.forever": "مدة الصلاحية: خيار دائم",
  "x.subs.duration.hours": "مدة الصلاحية: خيار بالساعات",
  "x.subs.duration.until": "مدة الصلاحية: خيار حتى تاريخ",
  "x.subs.duration.hoursLabel": "مدة الصلاحية: عنوان خانة عدد الساعات",
  "x.subs.duration.endsAt": "مدة الصلاحية: عنوان خانة تاريخ الانتهاء",
  "x.subs.duration.endsSummary":
    "مدة الصلاحية: ملخص وقت الانتهاء ({date} التاريخ والوقت)",
  "x.subs.duration.foreverSummary": "مدة الصلاحية: ملخص الخيار الدائم",
  "x.subs.date.month1": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 1",
  "x.subs.date.month2": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 2",
  "x.subs.date.month3": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 3",
  "x.subs.date.month4": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 4",
  "x.subs.date.month5": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 5",
  "x.subs.date.month6": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 6",
  "x.subs.date.month7": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 7",
  "x.subs.date.month8": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 8",
  "x.subs.date.month9": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 9",
  "x.subs.date.month10": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 10",
  "x.subs.date.month11": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 11",
  "x.subs.date.month12": "قوائم التاريخ (يوم/شهر/سنة): اسم الشهر 12",
  "x.subs.orderAlert.mealOccasion":
    "تنبيه الطلب الجديد للأسرة: اسم وجبة المناسبة",
  "x.subs.orderAlert.titleMany":
    "تنبيه الطلب الجديد للأسرة: العنوان لأكثر من طلب ({count} عدد الطلبات)",
  "x.subs.orderAlert.titleOne": "تنبيه الطلب الجديد للأسرة: العنوان لطلب واحد",
  "x.subs.orderAlert.more":
    "تنبيه الطلب الجديد للأسرة: عدد الطلبات الزائدة عن الثلاثة المعروضة ({count} العدد)",
};

export const group = "صفحات الاشتراكات";
