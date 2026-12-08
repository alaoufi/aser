import { T } from "@/components/site-texts";

/** شاشة التحميل المشتركة لصفحات التصفح والمنتج والأسرة: تظهر فور الضغط حتى تصل الصفحة. */
export function PageLoading() {
  return (
    <div className="wrap page-space" role="status" aria-live="polite">
      <p className="eyebrow">
        <T k="p.browseLoading.t1" />
      </p>
      <div className="loading-skeleton" />
      <span>
        <T k="p.browseLoading.t2" />
      </span>
    </div>
  );
}
