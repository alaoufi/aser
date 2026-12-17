import { PageLoading } from "@/components/public/page-loading";

/**
 * يظهر فور الضغط على الرابط حتى تصل الصفحة (طلب المالك 2026-12-18: «سريع جدًا في التنقل»).
 * Next يجلبه مسبقًا مع الرابط، فيتغير المشهد لحظة اللمس بدل انتظار الخادم.
 * لا يوضع في الجذر: يجعل «غير موجودة» ترد 200 بدل 404 (انظر nav-progress).
 */
export default PageLoading;
