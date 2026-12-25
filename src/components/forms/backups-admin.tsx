"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { useEffect, useState } from "react";
import { Message, api, s } from "./shared";
import r from "./security-report.module.css";

type Kind = "full" | "media" | "codedb";
const kinds: [Kind, string, string][] = [
  [
    "codedb",
    "الكود مع قاعدة البيانات",
    "مصدر الإصدار المنشور وقاعدة البيانات كاملة",
  ],
  ["media", "الصور والمستندات", "صور المنتجات والمستندات والتسجيلات الصوتية"],
  [
    "full",
    "نسخة كاملة",
    "قاعدة البيانات والإعدادات والصور معًا، كالنسخة اليومية",
  ],
];
const kindLabel: Record<Kind | "daily" | "delete", string> = {
  daily: "يومية (5:00 فجرًا)",
  full: "كاملة (يدوية)",
  delete: "حذف نسخة",
  media: "صور ومستندات",
  codedb: "كود وقاعدة بيانات",
};
type Backup = {
  file: string;
  kind: Kind | "daily";
  createdAt: string;
  sizeBytes: number;
  databaseBytes: number;
  mediaBytes: number;
  codeBytes: number;
  sha256: string | null;
  remote: boolean;
  onServer: boolean;
  downloadable: boolean;
};
type Request = {
  id: string;
  kind: Kind | "delete";
  target: string | null;
  status: "pending" | "running" | "done" | "failed";
  requestedAt: string;
  finishedAt: string | null;
  file: string | null;
  error: string | null;
};
type Data = {
  backups: Backup[];
  requests: Request[];
  remoteReady: boolean;
  downloadEnabled: boolean;
  latestAt: string | null;
  offsite: {
    ok: boolean | null;
    checkedAt: string | null;
    file: string | null;
    fileAt: string | null;
    sizeBytes: number | null;
    reason: string;
    lastOkAt: string | null;
  } | null;
};
const size = (n: number) =>
  n >= 1024 ** 3
    ? `${(n / 1024 ** 3).toFixed(2)} ج.ب`
    : n >= 1024 ** 2
      ? `${(n / 1024 ** 2).toFixed(1)} م.ب`
      : `${Math.max(1, Math.round(n / 1024))} ك.ب`;
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

const contents: Record<Kind | "daily", string> = {
  daily: "قاعدة البيانات، الإعدادات، الصور والمستندات، والكود",
  full: "قاعدة البيانات، الإعدادات، الصور والمستندات، والكود",
  media: "الصور والمستندات والتسجيلات",
  codedb: "كود الإصدار المنشور وقاعدة البيانات",
};

type SavePicker = (options: {
  suggestedName: string;
}) => Promise<{ createWritable: () => Promise<WritableStream> }>;

/**
 * حفظ النسخة على جهاز المالك في مكان يختاره (طلب المالك 2026-12-15): نافذة «حفظ باسم» في المتصفح
 * (كروم وإيدج على الكمبيوتر)، ويُكتب الملف تدفقًا مباشرة إلى القرص فيصلح للنسخ الكبيرة. غير ذلك
 * تحميل عادي إلى مجلد التنزيلات. مع البصمة (sha256) للتحقق من الملف على الجهاز.
 */
function SaveToDevice({
  file,
  sha256,
}: {
  file: string;
  sha256: string | null;
}) {
  const [state, setState] = useState("");
  const url = `/api/admin/backups/${encodeURIComponent(file)}`;
  const picker = (globalThis as unknown as { showSaveFilePicker?: SavePicker })
    .showSaveFilePicker;
  async function save() {
    if (!picker) return;
    try {
      const target = await picker({ suggestedName: file });
      setState("جارٍ الحفظ…");
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error("تعذّر تحميل النسخة");
      const total = Number(res.headers.get("content-length") ?? 0);
      let done = 0;
      const progress = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, c) {
          done += chunk.byteLength;
          if (total)
            setState(`جارٍ الحفظ… ${Math.floor((done / total) * 100)}%`);
          c.enqueue(chunk);
        },
      });
      await res.body
        .pipeThrough(progress)
        .pipeTo(await target.createWritable());
      setState("حُفظت ✓ في المكان الذي اخترته");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setState((e as Error).message);
      else setState("");
    }
  }
  return (
    <>
      {picker && (
        <button type="button" className={r.refresh} onClick={() => void save()}>
          حفظ في مكان أختاره
        </button>
      )}
      <a className={r.refresh} href={url} download={file}>
        تحميل
      </a>
      {state && (
        <small role="status" className={r.muted}>
          {state}
        </small>
      )}
      {sha256 && (
        <details className={r.restore}>
          <summary>البصمة وتجربة الاستعادة</summary>
          <p className={r.muted}>
            البصمة (sha256) للتأكد أن الملف على جهازك سليم:
          </p>
          <code dir="ltr" className={r.mono}>
            {sha256}
          </code>
          <p className={r.muted}>
            تجربة استعادة كاملة دون لمس الموقع، على أي جهاز لينكس (أو الخادم)
            فيه نسختك من مفتاح التشفير:
          </p>
          <code dir="ltr" className={r.mono}>
            {`bash backup-drill.sh ${file} /path/to/backup-key`}
          </code>
        </details>
      )}
    </>
  );
}

/**
 * أمر الاستعادة الجاهز لنسخة (قرار المالك 2026-11-21): يُنسخ ويُشغَّل على الخادم. السكربت يأخذ
 * نسخة من الوضع الحالي أولًا، ويطلب كتابة «استعادة»، ويستعيد القاعدة في معاملة واحدة.
 * لا زر استعادة في الموقع: الاستعادة تستبدل البيانات الحية.
 */
function RestoreCommand({ file }: { file: string }) {
  const [copied, setCopied] = useState(false);
  const command = `ssh -t root@84.247.166.216 "bash /opt/jdatna/infra/backup-restore.sh ${file}"`;
  return (
    <details className={r.restore}>
      <summary>أمر الاستعادة</summary>
      <p className={r.muted}>
        يأخذ نسخة من الوضع الحالي أولًا، ثم يطلب كتابة «استعادة». كل ما أُضيف
        بعد تاريخ هذه النسخة يُزال من الموقع (ويبقى في نسخة الأمان).
      </p>
      <code dir="ltr" className={r.mono}>
        {command}
      </code>
      <button
        type="button"
        className={r.refresh}
        onClick={() =>
          navigator.clipboard
            ?.writeText(command)
            .then(() => setCopied(true))
            .catch(() => {})
        }
      >
        {copied ? "نُسخ ✓" : "نسخ الأمر"}
      </button>
    </details>
  );
}

/**
 * الإدارة ← التقارير ← «النسخ الاحتياطية»: كل نسخة وما تحتويه (قاعدة البيانات والوسائط)
 * وحجمها وتحميلها. الكود ليس في هذه النسخ؛ محفوظ في GitHub مع فرع احتياطي قبل كل نشر.
 */
export function BackupsAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<Kind>("codedb");
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<Data>("/api/admin/backups")
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    void load();
  }, []);
  const open = data?.requests.find(
    (q) => q.status === "pending" || q.status === "running",
  );
  // أثناء تنفيذ نسخة: يتحدّث التقرير كل 10 ثوانٍ حتى تنتهي.
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [open?.id]);
  async function take() {
    setBusy(true);
    setError("");
    try {
      setData(
        await api<Data>("/api/admin/backups", {
          method: "POST",
          saved: "بدأ إنشاء النسخة الاحتياطية",
          body: JSON.stringify({ kind }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // أحدث نسخة كاملة أو يومية على الخادم لا تُحذف (الخادم يتحقق أيضًا).
  const newest = data?.backups.find(
    (b) => b.onServer && (b.kind === "full" || b.kind === "daily"),
  )?.file;
  async function remove(file: string) {
    if (
      !(await askConfirm(
        `حذف النسخة ${file} نهائيًا من الخادم والتخزين الخارجي (R2)؟ لا تُسترجع بعد حذفها.`,
        { danger: true },
      ))
    )
      return;
    setBusy(true);
    setError("");
    try {
      setData(
        await api<Data>(`/api/admin/backups/${encodeURIComponent(file)}`, {
          method: "DELETE",
          saved: "حُذفت النسخة الاحتياطية",
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const last = data?.requests[0];
  const hoursSince = data?.latestAt
    ? (Date.now() - Date.parse(data.latestAt)) / 3600_000
    : null;
  return (
    <section aria-label="النسخ الاحتياطية" className={r.report}>
      <h2>النسخ الاحتياطية</h2>
      <p className={s.muted}>
        يأخذ الخادم نسخة واحدة{" "}
        <strong>يومية الساعة 5:00 فجرًا بتوقيت الرياض</strong> ويحفظ آخر 10 منها
        (الأحدث تحل محل الأقدم). قبل كل نشر يأخذ نسخة أمان مؤقتة لا تظهر هنا،
        ويحذفها بعد نجاح النشر. يتحقق من سلامة كل نسخة. كل نسخة ملف واحد مشفّر
        يضم <strong>البيانات</strong> (قاعدة البيانات والإعدادات) و
        <strong>الميديا</strong> (الصور والمستندات والتسجيلات) و
        <strong>الكود</strong> (الإصدار المنشور)، تحفظه على جهازك بزر «حفظ في
        مكان أختاره»، ويبقى مرفوعًا إلى التخزين الخارجي (R2). دليل الاستعادة
        وتجربتها في docs/BACKUP_RESTORE.md.
      </p>
      <Message error={error} />
      {!data && !error && <p role="status">جارٍ تحميل النسخ…</p>}
      {data && (
        <>
          <form
            className={r.panel}
            aria-label="خذ نسخة الآن"
            onSubmit={(e) => {
              e.preventDefault();
              void take();
            }}
          >
            <fieldset className={s.lookChoices}>
              <legend>
                <strong>خذ نسخة الآن</strong>
              </legend>
              {kinds.map(([id, label, hint]) => (
                <label key={id}>
                  <input
                    type="radio"
                    name="kind"
                    checked={kind === id}
                    onChange={() => setKind(id)}
                  />{" "}
                  <strong>{label}</strong>
                  <small className={r.muted}> — {hint}</small>
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className={s.button}
              disabled={busy || Boolean(open)}
            >
              {open ? "جارٍ أخذ النسخة…" : "خذ نسخة الآن"}
            </button>
            {open && (
              <p role="status" className={s.notice}>
                طلبك «{kindLabel[open.kind]}»
                {open.target ? ` ${open.target}` : ""}{" "}
                {open.status === "pending"
                  ? "بانتظار الخادم (يبدأ خلال دقيقة)."
                  : "قيد التنفيذ على الخادم."}{" "}
                {open.kind === "delete"
                  ? "تختفي النسخة من الجدول عند اكتماله."
                  : "تظهر النسخة في الجدول عند اكتمالها."}
              </p>
            )}
            {!open && last?.status === "done" && (
              <p role="status" className={s.notice}>
                تم ✓ آخر طلب «{kindLabel[last.kind]}» اكتمل{" "}
                {last.finishedAt ? when(last.finishedAt) : ""}.
              </p>
            )}
            {!open && last?.status === "failed" && (
              <p role="alert" className={s.error}>
                تعذّر تنفيذ آخر طلب «{kindLabel[last.kind]}»
                {last.error ? `: ${last.error}` : "."}
              </p>
            )}
          </form>
          <ul className={r.cards} aria-label="ملخص النسخ">
            <li
              className={
                hoursSince === null || hoursSince > 36 ? r.alert : r.ok
              }
            >
              <strong>{data.latestAt ? when(data.latestAt) : "لا توجد"}</strong>
              <span>آخر نسخة</span>
            </li>
            <li>
              <strong>{data.backups.length}</strong>
              <span>نسخ محفوظة</span>
            </li>
            <li>
              <strong>
                {size(data.backups.reduce((n, b) => n + b.sizeBytes, 0))}
              </strong>
              <span>الحجم الكلي</span>
            </li>
          </ul>
          {/* الفحص الآلي: يسأل R2 نفسه عن آخر نسخة يومية وحجمها كل 15 دقيقة (2026-12-25). */}
          <div
            className={r.panel}
            role="status"
            aria-label="التحقق الآلي من R2"
            data-offsite={
              data.offsite?.ok == null ? "unknown" : String(data.offsite.ok)
            }
          >
            <strong>التحقق الآلي من وصول النسخ إلى R2</strong>
            {!data.offsite?.checkedAt ? (
              <p className={s.muted}>
                لم يُجرَ فحص بعد. يعمل مع الصيانة كل 15 دقيقة إذا كان R2 مهيأً
                في التطبيق.
              </p>
            ) : data.offsite.ok ? (
              <p>
                ✓ آخر نسخة يومية (
                {data.offsite.fileAt && when(data.offsite.fileAt)}) موجودة في R2
                بالحجم المسجّل
                {data.offsite.sizeBytes != null &&
                  ` (${size(data.offsite.sizeBytes)})`}
                . آخر فحص: {when(data.offsite.checkedAt)}.
              </p>
            ) : (
              <p className={s.error}>
                ✗ {data.offsite.reason}. آخر فحص: {when(data.offsite.checkedAt)}
                {data.offsite.lastOkAt &&
                  `، وآخر فحص ناجح: ${when(data.offsite.lastOkAt)}`}
                . يصلك إشعار، ويتكرر يوميًا حتى يُحل.
              </p>
            )}
          </div>
          {hoursSince !== null && hoursSince > 36 && (
            <p role="alert" className={s.error}>
              آخر نسخة مضى عليها أكثر من 36 ساعة. تحقق من خدمة النسخ على الخادم.
            </p>
          )}
          {data.backups.length ? (
            <div className={r.tableWrap}>
              <table className={r.table} aria-label="النسخ">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>النوع وما تحتويه</th>
                    <th>الحجم</th>
                    <th>الملف</th>
                    <th>التحميل</th>
                    <th>حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {data.backups.map((b) => (
                    <tr key={b.file}>
                      <td>{when(b.createdAt)}</td>
                      <td>
                        <strong>{kindLabel[b.kind]}</strong>
                        <br />
                        <small className={r.muted}>{contents[b.kind]}</small>
                        <br />
                        {b.codeBytes > 0 && (
                          <span className={`${r.badge} ${r.blocked}`}>
                            كود: {size(b.codeBytes)}
                          </span>
                        )}{" "}
                        {b.databaseBytes > 0 && (
                          <span className={`${r.badge} ${r.success}`}>
                            بيانات: {size(b.databaseBytes)}
                          </span>
                        )}{" "}
                        {b.mediaBytes > 0 && (
                          <span className={`${r.badge} ${r.failed}`}>
                            ميديا: {size(b.mediaBytes)}
                          </span>
                        )}
                      </td>
                      <td className={r.count}>{size(b.sizeBytes)}</td>
                      <td dir="ltr" className={r.mono}>
                        {b.file}
                      </td>
                      <td>
                        {b.downloadable ? (
                          <SaveToDevice file={b.file} sha256={b.sha256} />
                        ) : (
                          <span className={r.muted}>
                            {data.downloadEnabled
                              ? "حُذفت من الخادم"
                              : "من الخادم فقط"}
                          </span>
                        )}
                        <small className={r.muted}>
                          {b.remote ? "مرفوعة إلى R2 ✓" : "على الخادم فقط"}
                        </small>
                        {data.offsite?.file === b.file &&
                          data.offsite.checkedAt && (
                            <small
                              className={data.offsite.ok ? r.muted : s.error}
                              data-testid="offsite-row"
                            >
                              {data.offsite.ok
                                ? `تحقق آلي من R2 ✓ ${when(data.offsite.checkedAt)}`
                                : `تحقق آلي: لم تصل إلى R2 (${when(data.offsite.checkedAt)})`}
                            </small>
                          )}
                        {b.onServer &&
                          (b.kind === "daily" || b.kind === "full") && (
                            <RestoreCommand file={b.file} />
                          )}
                      </td>
                      <td>
                        {b.file === newest ? (
                          <small className={r.muted}>أحدث نسخة، لا تُحذف</small>
                        ) : (
                          <button
                            type="button"
                            className={s.buttonSecondary}
                            onClick={() => void remove(b.file)}
                            disabled={busy || Boolean(open)}
                            aria-label={`حذف النسخة ${b.file}`}
                          >
                            حذف
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={s.notice}>
              لم يُسجَّل أي نسخة هنا بعد. يظهر السجل بعد أول نسخة يأخذها الخادم
              بسكربت النسخ المحدَّث.
            </p>
          )}
          <p className={r.note}>
            <strong>التشفير:</strong> كل ملف مشفّر (AES-256) ولا يُفتح إلا
            بمفتاح محفوظ على الخادم وحده، فاحتفظ بنسخة من المفتاح خارج الخادم؛
            بدونه لا تُسترجع أي نسخة. <strong>الكود</strong> محفوظ كذلك في
            GitHub مع فرع احتياطي قبل كل نشر. كل طلب نسخة وكل تحميل يُسجَّل في
            سجل الإدارة.
            {!data.remoteReady &&
              " التخزين الخارجي (R2) غير مهيأ في الموقع بعد، فالتحميل منه غير متاح."}
          </p>
        </>
      )}
    </section>
  );
}
