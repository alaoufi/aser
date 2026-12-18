/** أوصاف نصوص seo.ts لشاشة «نصوص الموقع» (منفصلة عن النصوص حتى لا تُحمَّل للزوار). */
import type { texts } from "./seo";

export const labels: Record<keyof typeof texts, string> = {
  "seo.home.shareTitle": "الرئيسية: عنوان الصفحة عند مشاركة رابطها",
  "seo.app.description": "صفحة تحميل التطبيق: وصف الصفحة في نتائج محركات البحث",
  "seo.offers.description": "العروض الخاصة: وصف الصفحة في نتائج محركات البحث",
  "seo.accountDelete.description":
    "حذف الحساب: وصف الصفحة في نتائج محركات البحث",
  "seo.producers.description":
    "الأسر المنتجة: وصف الصفحة في نتائج محركات البحث",
  "seo.suggestions.description": "الاقتراحات: وصف الصفحة في نتائج محركات البحث",
  "seo.login.description": "الدخول: وصف الصفحة في نتائج محركات البحث",
  "seo.terms.description": "شروط الاستخدام: وصف الصفحة في نتائج محركات البحث",
  "seo.support.description": "الدعم والتواصل: وصف الصفحة في نتائج محركات البحث",
  "seo.guide.description": "دليل المستخدم: وصف الصفحة في نتائج محركات البحث",
  "seo.guide.shareTitle": "دليل المستخدم: عنوان الصفحة عند مشاركة رابطها",
  "seo.privacy.description": "سياسة الخصوصية: وصف الصفحة في نتائج محركات البحث",
  "seo.table.description": "مائدة اليوم: وصف الصفحة في نتائج محركات البحث",
  "seo.about.description": "حكايتنا: وصف الصفحة في نتائج محركات البحث",
  "seo.subscriptions.description":
    "الاشتراكات: وصف الصفحة في نتائج محركات البحث",
  "seo.subscriptions.shareTitle": "الاشتراكات: عنوان الصفحة عند مشاركة رابطها",
  "seo.recipes.description":
    "مكتبة أكلات جدتنا: وصف الصفحة في نتائج محركات البحث",
  "seo.browse.categoryShare": "طبخات اليوم بقسم: عنوان المشاركة ({name} القسم)",
  "seo.browse.categoryDescription":
    "طبخات اليوم بقسم: وصف الصفحة لمحركات البحث ({name} القسم)",
  "seo.browse.familyShare": "منتجات أسرة: عنوان المشاركة ({name} الأسرة)",
  "seo.browse.familyDescription":
    "منتجات أسرة: وصف الصفحة لمحركات البحث ({name} الأسرة، {city} المدينة)",
  "seo.browse.regionShare": "طبخات منطقة: عنوان المشاركة ({region} المنطقة)",
  "seo.browse.regionDescription":
    "طبخات منطقة: وصف الصفحة لمحركات البحث ({region} المنطقة)",
  "seo.browse.queryShare": "بحث بكلمة: عنوان المشاركة ({q} الكلمة)",
  "seo.browse.queryDescription":
    "بحث بكلمة: وصف الصفحة لمحركات البحث ({q} الكلمة)",
  "seo.browse.share": "طبخات اليوم: عنوان المشاركة",
  "seo.browse.description": "طبخات اليوم: وصف الصفحة لمحركات البحث",
  "seo.product.share":
    "صفحة المنتج: عنوان المشاركة ({name} المنتج، {family} الأسرة، {city} المدينة)",
  "seo.product.description":
    "صفحة المنتج: وصف الصفحة لمحركات البحث، ويتبعه وصف المنتج ({price} جملة السعر إن وُجد)",
  "seo.product.price":
    "صفحة المنتج: جملة السعر داخل الوصف ({price} السعر، {unit} الوحدة)",
  "seo.family.share":
    "صفحة الأسرة: عنوان المشاركة ({name} الأسرة، {city} المدينة)",
  "seo.family.description":
    "صفحة الأسرة: وصف الصفحة لمحركات البحث، ويتبعه وصف الأسرة ({district} الحي، {region} المنطقة، {ways} التوصيل والاستلام)",
  "seo.family.district": "صفحة الأسرة: اسم الحي داخل الوصف ({name} الحي)",
  "seo.family.delivery": "صفحة الأسرة: كلمة التوصيل داخل الوصف",
  "seo.family.pickup": "صفحة الأسرة: كلمة الاستلام داخل الوصف",
  "seo.akalat.share": "الأكلات الشعبية: عنوان المشاركة",
  "seo.akalat.description": "الأكلات الشعبية: وصف الصفحة لمحركات البحث",
  "seo.dish.share": "صفحة أكلة: عنوان المشاركة ({name} الأكلة)",
  "seo.dish.description":
    "صفحة أكلة: وصف الصفحة لمحركات البحث ({lead} تعريف الأكلة، {name} اسمها)",
  "seo.site.description":
    "كل الصفحات: الوصف العام للموقع في محركات البحث وعند المشاركة",
  "seo.site.imageAlt": "كل الصفحات: وصف صورة المشاركة",
  "footer.popularSearches":
    "أسفل كل صفحة: كلمات «يبحث الناس عن»، مفصولة بفاصلة (،)",
  "app.install.title": "دعوة تثبيت التطبيق من المتصفح: العنوان",
  "app.install.hint": "دعوة تثبيت التطبيق: الشرح تحت العنوان",
  "app.install.iosSteps": "دعوة تثبيت التطبيق على آيفون من Safari: الخطوات",
  "app.install.button": "دعوة تثبيت التطبيق: زر التثبيت من المتصفح",
  "app.install.play": "دعوة تثبيت التطبيق على أندرويد: زر Google Play",
  "app.install.appStore": "دعوة تثبيت التطبيق على آيفون: زر App Store",
  "app.install.later": "دعوة تثبيت التطبيق: زر الإخفاء أسبوعين",
  "app.manifest.name": "التطبيق عند تثبيته على الجوال: الاسم",
  "app.manifest.description": "التطبيق عند تثبيته على الجوال: الوصف",
  "app.manifest.table":
    "التطبيق عند تثبيته على الجوال: اختصار مائدة اليوم (ضغطة مطوّلة على الأيقونة)",
  "app.manifest.chats": "التطبيق عند تثبيته على الجوال: اختصار المحادثات",
  "app.manifest.orders": "التطبيق عند تثبيته على الجوال: اختصار طلباتي",
  "x.err.flood.api": "عام: طلبات كثيرة متتالية من الجهاز نفسه",
  "x.err.flood.page": "عام: صفحة تُفتح مرات كثيرة جدًا من الاتصال نفسه",
  "courier.nationality.option1": "نموذج المندوب: الجنسية رقم 1 في القائمة",
  "courier.nationality.option2": "نموذج المندوب: الجنسية رقم 2 في القائمة",
  "courier.nationality.option3": "نموذج المندوب: الجنسية رقم 3 في القائمة",
  "courier.nationality.option4": "نموذج المندوب: الجنسية رقم 4 في القائمة",
  "courier.nationality.option5": "نموذج المندوب: الجنسية رقم 5 في القائمة",
  "courier.nationality.option6": "نموذج المندوب: الجنسية رقم 6 في القائمة",
  "courier.nationality.option7": "نموذج المندوب: الجنسية رقم 7 في القائمة",
  "courier.nationality.option8": "نموذج المندوب: الجنسية رقم 8 في القائمة",
  "courier.nationality.option9": "نموذج المندوب: الجنسية رقم 9 في القائمة",
  "courier.nationality.option10": "نموذج المندوب: الجنسية رقم 10 في القائمة",
  "courier.nationality.option11": "نموذج المندوب: الجنسية رقم 11 في القائمة",
  "courier.nationality.option12": "نموذج المندوب: الجنسية رقم 12 في القائمة",
  "courier.nationality.option13": "نموذج المندوب: الجنسية رقم 13 في القائمة",
  "courier.nationality.option14": "نموذج المندوب: الجنسية رقم 14 في القائمة",
  "courier.nationality.option15": "نموذج المندوب: الجنسية رقم 15 في القائمة",
  "courier.nationality.option16": "نموذج المندوب: الجنسية رقم 16 في القائمة",
  "courier.nationality.option17": "نموذج المندوب: الجنسية رقم 17 في القائمة",
  "courier.nationality.option18": "نموذج المندوب: الجنسية رقم 18 في القائمة",
  "courier.nationality.option19": "نموذج المندوب: الجنسية رقم 19 في القائمة",
  "courier.nationality.option20": "نموذج المندوب: الجنسية رقم 20 في القائمة",
  "courier.nationality.option21": "نموذج المندوب: الجنسية رقم 21 في القائمة",
  "courier.nationality.option22": "نموذج المندوب: الجنسية رقم 22 في القائمة",
  "courier.nationality.option23": "نموذج المندوب: الجنسية رقم 23 في القائمة",
};

export const group = "محركات البحث والمشاركة والتطبيق";
