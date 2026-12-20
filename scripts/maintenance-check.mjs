#!/usr/bin/env node
/**
 * الصيانة الدورية على الموقع الحي (قرار المالك 2026-12-06): «التحقق من كافة الإحصائيات والمدخلات والتقارير
 * والروابط». يعمل من خوادم GitHub يوميًا (.github/workflows/maintenance.yml)، ويمكن تشغيله محليًا:
 *   node scripts/maintenance-check.mjs https://jdtna.sa
 * قراءة فقط: طلبات GET للصفحات العامة، بلا تسجيل دخول ولا كتابة.
 * يفحص: صحة الخادم والإصدار، وكل صفحات خريطة الموقع، وكل رابط داخلي فيها، وكل صورة داخلية،
 * وrobots.txt، وبطء الصفحات، وأرقام «إحصائيات المنصة» أسفل الموقع (أرقام لا سالبة ولا ناقصة).
 * يطبع التقرير (Markdown) على المخرج القياسي، ويخرج بـ1 إن وُجد خلل. لا يكتب ملفات: سير العمل يحفظ المخرج.
 */

const base = (
  process.argv[2] ||
  process.env.SITE_URL ||
  "https://jdtna.sa"
).replace(/\/$/, "");
const MAX_PAGES = Number(process.env.MAX_PAGES || 400);
const SLOW_MS = Number(process.env.SLOW_MS || 4000);
const origin = new URL(base).origin;
const problems = [];
const slow = [];
const checked = new Map();
const add = (kind, url, detail, from) =>
  problems.push({ kind, url, detail, ...(from ? { from } : {}) });

async function get(url, { text = false, follow = true } = {}) {
  const started = Date.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, {
        redirect: follow ? "follow" : "manual",
        headers: { "user-agent": "jdatna-maintenance/1.0 (+https://jdtna.sa)" },
        signal: AbortSignal.timeout(20_000),
      });
      const body = text ? await r.text() : (await r.arrayBuffer(), "");
      return {
        status: r.status,
        ms: Date.now() - started,
        body,
        type: r.headers.get("content-type") ?? "",
        finalUrl: r.url,
      };
    } catch (e) {
      if (attempt === 1)
        return {
          status: 0,
          ms: Date.now() - started,
          body: "",
          type: "",
          error: String(e?.message ?? e),
        };
    }
  }
}

function internalLinks(html, pageUrl) {
  const out = new Set();
  for (const m of html.matchAll(/\s(?:href|src)="([^"#]+)"/g)) {
    const raw = m[1].replace(/&amp;/g, "&");
    if (/^(mailto:|tel:|javascript:|data:|whatsapp:|sms:)/i.test(raw)) continue;
    let u;
    try {
      u = new URL(raw, pageUrl);
    } catch {
      continue;
    }
    if (u.origin !== origin) continue;
    // الصور المحسّنة من Next تُفحص بمصدرها، ونقاط API المحمية لا تُطلب.
    if (u.pathname.startsWith("/_next/image")) {
      const src = u.searchParams.get("url");
      if (src) {
        try {
          u = new URL(src, origin);
        } catch {
          continue;
        }
      }
    }
    if (u.pathname.startsWith("/api/") && !u.pathname.startsWith("/api/media/"))
      continue;
    if (
      /^\/(admin|dashboard|courier|orders|messages|me|account|notifications|my-subscriptions)(\/|$)/.test(
        u.pathname,
      )
    )
      continue;
    u.hash = "";
    out.add(u.toString());
  }
  return out;
}

async function checkUrl(url, from) {
  if (checked.has(url)) return checked.get(url);
  // التحويل لموقع خارجي (مثل شهادة المركز السعودي للأعمال) لا يُتبع: يكفي أن الرابط يحوّل.
  const r = await get(url, { follow: false });
  checked.set(url, r.status);
  if (r.status === 0) add("لا رد", url, r.error, from);
  else if (r.status >= 400) add(`رد ${r.status}`, url, "", from);
  return r.status;
}

const started = Date.now();
// 1) الصحة والإصدار.
const health = await get(`${base}/api/health`, { text: true });
let version = null;
try {
  const h = JSON.parse(health.body);
  version = h.version ?? null;
  if (h.status !== "ready" || !h.database)
    add("الخادم غير جاهز", `${base}/api/health`, health.body.slice(0, 200));
} catch {
  add("الخادم لا يرد بصحة صالحة", `${base}/api/health`, `رد ${health.status}`);
}
// 2) robots وخريطة الموقع.
const robots = await get(`${base}/robots.txt`, { text: true });
if (robots.status !== 200 || !/sitemap/i.test(robots.body))
  add("robots.txt ناقص", `${base}/robots.txt`, `رد ${robots.status}`);
const sitemap = await get(`${base}/sitemap.xml`, { text: true });
const pages = new Set([
  `${base}/`,
  `${base}/browse`,
  `${base}/producers`,
  `${base}/offers`,
  `${base}/subscriptions`,
  `${base}/about`,
  `${base}/guide`,
  `${base}/suggestions`,
  `${base}/support`,
  `${base}/privacy`,
  `${base}/terms`,
]);
if (sitemap.status !== 200)
  add("خريطة الموقع لا تفتح", `${base}/sitemap.xml`, `رد ${sitemap.status}`);
else
  for (const m of sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    try {
      const u = new URL(m[1].trim());
      pages.add(`${base}${u.pathname}${u.search}`);
    } catch {
      add("رابط غير صالح في خريطة الموقع", m[1], "");
    }
  }
// 3) كل صفحة، وروابطها الداخلية وصورها.
let stats = null;
const list = [...pages].slice(0, MAX_PAGES);
const links = new Map();
const shares = new Map();
for (const page of list) {
  const r = await get(page, { text: true });
  checked.set(page, r.status);
  if (r.status === 0) {
    add("لا رد", page, r.error);
    continue;
  }
  if (r.status >= 400) {
    add(`رد ${r.status}`, page, "خريطة الموقع أو الصفحات الأساسية");
    continue;
  }
  if (r.ms > SLOW_MS) slow.push({ url: page, ms: r.ms });
  if (/text\/html/.test(r.type)) {
    if (
      /Application error|Internal Server Error|حدث خطأ غير متوقع/.test(r.body)
    )
      add("خطأ ظاهر في الصفحة", page, "");
    for (const l of internalLinks(r.body, page))
      if (!links.has(l)) links.set(l, page);
    // روابط المشاركة المختصرة (في زر «مشاركة»، لا في href) تُفحص أيضًا (طلب المالك 2026-12-07).
    for (const m of r.body.matchAll(/\/s\/([2-9a-zA-Z]{6,12})(?![\w/])/g)) {
      const share = `${base}/s/${m[1]}`;
      if (!shares.has(share)) shares.set(share, page);
    }
    // «إحصائيات المنصة» أسفل الصفحة الرئيسية.
    if (page === `${base}/` && !stats) {
      const block = r.body.match(/class="site-stats"[\s\S]*?<\/dl>/)?.[0] ?? "";
      const nums = [...block.matchAll(/<dd[^>]*>([\d,٠-٩]+)<\/dd>/g)].map(
        (m) => m[1],
      );
      stats = nums;
      // المربع يختفي إذا لم تكن أسر ولا منتجات؛ إن ظهر فأرقامه الثلاثة لازمة.
      if (block && nums.length < 3)
        add("إحصائيات المنصة ناقصة", page, `وُجد ${nums.length} من 3`);
    }
  }
}
for (const [link, from] of links) await checkUrl(link, from);
// الرابط المختصر يحوّل إلى صفحة المنتج أو الأسرة نفسها، وتفتح الصفحة. التحويل إلى «طبخات اليوم» يعني رمزًا لا يُعرف.
let sharesChecked = 0;
for (const [share, from] of [...shares].slice(0, 60)) {
  sharesChecked++;
  const hop = await get(share, { follow: false });
  if (hop.status === 0) {
    add("رابط مشاركة لا يرد", share, hop.error, from);
    continue;
  }
  const final = await get(share);
  const path = final.finalUrl ? new URL(final.finalUrl).pathname : "";
  if (
    hop.status !== 301 ||
    final.status !== 200 ||
    !/^\/(products|producers)\//.test(path)
  )
    add(
      "رابط مشاركة لا يفتح صفحته",
      share,
      `تحويل ${hop.status} ثم ${final.status} إلى ${path || "لا شيء"}`,
      from,
    );
  else if (final.ms > SLOW_MS) slow.push({ url: share, ms: final.ms });
}

const report = {
  site: base,
  at: new Date().toISOString(),
  seconds: Math.round((Date.now() - started) / 1000),
  version,
  pagesChecked: list.length,
  linksChecked: checked.size,
  sharesChecked,
  footerStats: stats,
  problems,
  slow: slow.sort((a, b) => b.ms - a.ms).slice(0, 20),
};
const md = [
  `# الصيانة الدورية: ${base}`,
  ``,
  `- الوقت: ${report.at} (${report.seconds} ث)`,
  `- الإصدار الحي: ${version ?? "غير معروف"}`,
  `- الصفحات: ${report.pagesChecked}، والروابط والصور المفحوصة: ${report.linksChecked}، وروابط المشاركة: ${report.sharesChecked}`,
  `- إحصائيات المنصة أسفل الرئيسية: ${stats ? stats.join(" · ") : "لم تُقرأ"}`,
  ``,
  problems.length ? `## الخلل (${problems.length})` : "## لا خلل",
  ...problems.map(
    (p) =>
      `- **${p.kind}**: ${p.url}${p.detail ? ` (${p.detail})` : ""}${p.from ? ` ← في ${p.from}` : ""}`,
  ),
  ...(slow.length
    ? [
        "",
        `## صفحات بطيئة (أكثر من ${SLOW_MS / 1000} ث)`,
        ...report.slow.map((s) => `- ${s.url}: ${(s.ms / 1000).toFixed(1)} ث`),
      ]
    : []),
].join("\n");
console.log(md);
process.exit(problems.length ? 1 : 0);
