import { NextResponse, type NextRequest } from "next/server";
import { floodBucket, floodCheck } from "./lib/flood";

/**
 * الحماية من الإغراق أمام كل الصفحات والـ API: حد في الدقيقة لكل عنوان زائر (lib/flood).
 * عنوان الزائر آخر قيمة في X-Forwarded-For تضعها البوابة؛ بلا عنوان (تشغيل محلي) لا حد.
 */
export function proxy(request: NextRequest) {
  // التطبيق القديم (قبل jdtna.sa) يفتح jdatna.com/?source=app أو ?source=ios: يُحوَّل لشاشة التحديث
  // فلا يواصل بالنسخة القديمة (طلب المالك 2026-11-25). النسختان الجديدتان تفتحان jdtna.sa.
  const source = request.nextUrl.searchParams.get("source");
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  if (
    request.nextUrl.pathname === "/" &&
    (source === "app" || source === "ios") &&
    /^(www\.)?jdatna\.com$/.test(host)
  ) {
    // عنوان مطلق من ترويسة الزائر (jdatna.com تحقق منه الشرط أعلاه)، لا العنوان الداخلي خلف البوابة.
    const target = new URL(
      `/update-app?p=${source === "ios" ? "ios" : "android"}`,
      `https://${host}`,
    );
    const res = NextResponse.redirect(target, 302);
    res.headers.set("cache-control", "no-store");
    return res;
  }
  // jdtna.sa هو العنوان المعتمد في عموم الموقع (قرار المالك 2026-12-06، 9.18.5.0): صفحات jdatna.com
  // تُحوَّل دائمًا (301) للصفحة نفسها على jdtna.sa بمسارها ومعاملاتها (ومنها utm للإعلانات).
  // لا يُحوَّل: الـAPI (التطبيقات القديمة وخدمات الربط)، و/.well-known (ربط التطبيقات والأمان)،
  // وشاشة تحديث التطبيق القديم، وغير GET/HEAD.
  const path0 = request.nextUrl.pathname;
  if (
    /^(www\.)?jdatna\.com$/.test(host) &&
    (request.method === "GET" || request.method === "HEAD") &&
    !path0.startsWith("/api/") &&
    !path0.startsWith("/.well-known/") &&
    path0 !== "/update-app"
  ) {
    const target = new URL(
      `${path0}${request.nextUrl.search}`,
      "https://jdtna.sa",
    );
    // التحويل لا يخرج من jdtna.sa أبدًا، ولو جاء مسار غريب («//موقع») تجاوز حماية Next (فحص الأمان 2026-12-25).
    if (target.host !== "jdtna.sa") target.href = "https://jdtna.sa/";
    return NextResponse.redirect(target, 301);
  }
  const ip = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .at(-1);
  if (!ip) return NextResponse.next();
  // اختبارات المتصفح بقاعدة معزولة: كل طلباتها من عنوان واحد (127.0.0.1)، فتتراكم في الدقيقة وتُحجب بين
  // اختبار وآخر (الفحص الكامل 2026-12-24). خادم التطوير فقط، فلا يمس الإنتاج.
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.JDATNA_TEST_DB === "true"
  )
    return NextResponse.next();
  const path = request.nextUrl.pathname;
  // صفحة «لا يوجد اتصال» يطلبها عامل الخدمة: لا تُحسب ولا تُحجب.
  if (path === "/offline.html") return NextResponse.next();
  const prefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("sec-purpose")?.includes("prefetch") === true;
  const bucket = floodBucket(request.method, path, prefetch);
  const result = floodCheck(ip, bucket);
  if (result.ok) return NextResponse.next();
  if (result.first) {
    // أول رفض في النافذة فقط يُسجَّل في «التقرير الأمني».
    void import("./server/security-events")
      .then(({ recordSecurityEvent }) =>
        recordSecurityEvent("rate_limited", {
          request,
          detail: `flood-${bucket}`,
        }),
      )
      .catch(() => {});
  }
  const headers = {
    "Retry-After": String(result.retryAfter),
    "Cache-Control": "no-store",
  };
  return path.startsWith("/api/")
    ? NextResponse.json(
        // النص المعدَّل من «نصوص الموقع» يضعه المتصفح بالمفتاح (الحارس لا يقرأ قاعدة البيانات).
        {
          error: "طلبات كثيرة جدًا، انتظر قليلًا ثم حاول مجددًا",
          textKey: "x.err.flood.api",
        },
        { status: 429, headers },
      )
    : new NextResponse(
        "طلبات كثيرة جدًا من هذا الاتصال. انتظر دقيقة ثم أعد المحاولة.",
        {
          status: 429,
          headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
        },
      );
}

export const config = {
  // كل شيء عدا ملفات Next الداخلية (_next: الثابتة وإعادة التحميل في التطوير) والملفات الثابتة.
  matcher: [
    "/((?!_next/|__nextjs|favicon|brand/|food/|fonts/|icons/|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif|woff2?|txt|xml|js|css|json|webmanifest)$).*)",
  ],
};
