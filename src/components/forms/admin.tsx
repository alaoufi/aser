"use client";
import Link from "next/link";
import { useTx } from "@/components/site-texts";
import { AdminInsights } from "./admin-insights";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdminSummary,
  AppLinksAdmin,
  DomainVerificationAdmin,
  StoreReviewAdmin,
  SuggestionsAdmin,
  ProductFieldsAdmin,
  CategoriesAdmin,
  LocationsAdmin,
  OrdersAdmin,
  ProductsAdmin,
  ReportsAdmin,
  TemplateAdmin,
  TextsAdmin,
} from "./admin-tools";
import { familyAccountState, type FamilyState } from "@/lib/family-status";
import { Guard, Message, api, s, showSaved, useSession } from "./shared";
import { canAny, isManager } from "@/lib/permissions";
import { NAV_GROUPS, allowedItem } from "@/lib/admin-nav";
import { MembersAdmin } from "./members";
import { AdminDocuments } from "./admin-documents";
import { APPROVALS_CHANGED } from "@/components/admin/admin-frame";
import { AdminCouriers } from "./courier";
import { ApprovalAlertsAdmin } from "@/components/admin/approval-alerts";
import { DateParts } from "./date-parts";
import { ContractsAdmin } from "./subscriptions";
import { SecurityLog } from "./security-log";
import { BackupsAdmin } from "./backups-admin";
import { DeletedChatsAdmin } from "./deleted-chats";
import { AllChatsAdmin } from "./all-chats";
import { ViewsAdmin } from "./views-admin";

/** أقسام اللوحة بحسب القائمة الجانبية (src/lib/admin-nav.ts): /admin/<القسم>. */
const SECTIONS = NAV_GROUPS.flatMap((g) => g.items).filter((it) =>
  /^\/admin\/[a-z-]+$/.test(it.to),
);
type Application = {
  id: string;
  name: string;
  tradeName?: string | null;
  status: string;
  verified?: boolean;
  ownerName?: string;
  phone?: string;
  cityName?: string;
  description?: string;
  documentType?: string;
  documentNumber?: string;
  documentExpiresAt?: string;
  documents?: {
    id: string;
    type?: string;
    fileName?: string;
    createdAt?: string;
  }[];
  documentId?: string;
  reviewReason?: string;
  /** تعهدت بتقديم المستندات حتى هذا التاريخ (قرار المالك 2026-11-26). */
  docsDueAt?: string | null;
  /** منتجاتها مخفية حتى ترفع المستندات. */
  docsHiddenAt?: string | null;
  /** complete: مكتمل الشروط؛ exempt: مستثنى من الشروط. */
  docsStatus?: string | null;
  nationalId?: string | null;
  workLocation?: string | null;
  /** علامة التوثيق اليدوية من الإدارة (2026-11-28). */
  adminVerifiedAt?: string | null;
  /** سبب «الإخفاء» من الإدارة. */
  hiddenReason?: string | null;
};
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(
    new Date(),
  );
/** اسم الأسرة في رسائل الحفظ: كل رسالة تقول ماذا حُفظ ولمن (طلب المالك 2026-12-20). */
const familyName = (p: { tradeName?: string | null; name: string }) =>
  p.tradeName || p.name;
const dayOf = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
        dateStyle: "long",
        timeZone: "Asia/Riyadh",
      }).format(new Date(iso))
    : "";
const MONTHS: Record<number, string> = {
  1: "شهرًا",
  2: "شهرين",
  3: "ثلاثة أشهر",
};
/** معتمدة لكن الإدارة كتبت لها نواقص عند الاعتماد (لا تُطالَب بها الأسرة؛ للمتابعة هنا). */
function hasMissing(p: Application) {
  return p.status === "approved" && Boolean(p.reviewReason?.trim());
}
/**
 * «من لديهم نواقص» (طلب المالك 2026-12-20): كل أسرة نشطة ينقصها المستند الرسمي (غير المستثناة)،
 * أو كتبت لها الإدارة نواقص عند الاعتماد. تُرتَّب بأقرب مهلة.
 */
function lacking(p: Application) {
  return (
    p.status === "approved" &&
    p.docsStatus !== "exempt" &&
    (!p.documentId || hasMissing(p))
  );
}
/** تعهدت بالمستندات خلال 15 يومًا ومضت المدة ولم ترفعها: للمتابعة (الأسرة تبقى ظاهرة). */
function docsLate(p: Application) {
  return Boolean(
    p.docsDueAt && !p.documentId && Date.parse(p.docsDueAt) < Date.now(),
  );
}
function stateOf(p: Application): FamilyState {
  return familyAccountState(
    {
      status: p.status,
      verified: Boolean(p.verified),
      documentId: p.documentId,
      documentType: p.documentType,
      documentExpiresAt: p.documentExpiresAt,
      reviewReason: p.reviewReason,
      docsStatus: p.docsStatus,
      hiddenReason: p.hiddenReason,
    },
    today(),
  );
}
const documentLabels: Record<string, string> = {
  producer_certificate: "شهادة أسرة منتجة",
  national_id: "صورة الهوية الوطنية",
  freelance: "وثيقة عمل حر",
  commercial_registration: "سجل تجاري",
  other_document: "شهادة أو مستند آخر",
  exception: "طلب استثناء إداري",
};
/**
 * مهلة المستندات (قرار المالك 2026-11-26): تمديدها، أو إخفاء منتجات الأسرة حتى ترفعها (تعود كما كانت
 * عند الرفع)، أو إظهارها. الأسرة تُنبَّه بكل قرار.
 */
/** «انتهاء الرخصة» تكتبه الإدارة أو تصححه، ومنه «مرخّصة» أو «تحتاج تجديد» (قرار المالك 2026-11-29). */
function LicenseExpiry({
  producer,
  onSaved,
}: {
  producer: Application;
  onSaved: () => Promise<void>;
}) {
  const { tx, txb } = useTx();
  const [value, setValue] = useState(
    producer.documentExpiresAt?.slice(0, 10) ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Riyadh",
  });
  const saved = producer.documentExpiresAt?.slice(0, 10) ?? "";
  return (
    <fieldset className={s.docsControls} disabled={busy}>
      <legend>{txb("license.adminTitle")}</legend>
      <p>
        {saved
          ? saved >= today
            ? tx("license.adminValid", { date: saved })
            : tx("license.adminExpired", { date: saved })
          : tx("license.adminNone")}
      </p>
      <Message error={error} success={done} />
      <div className={s.actions}>
        <DateParts
          label={tx("license.field")}
          defaultValue={producer.documentExpiresAt}
          onChange={setValue}
          fromYear={new Date().getFullYear() - 5}
          toYear={new Date().getFullYear() + 15}
        />
        <button
          type="button"
          className={s.button}
          disabled={!value || value === saved}
          onClick={async () => {
            setBusy(true);
            setError("");
            setDone("");
            try {
              await api(`/api/admin/producers/${producer.id}/license`, {
                method: "POST",
                saved: `حُفظ تاريخ انتهاء رخصة «${familyName(producer)}»: ${value}`,
                body: JSON.stringify({ expiresAt: value }),
              });
              setDone(tx("license.saved"));
              await onSaved();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {txb("license.save")}
        </button>
      </div>
    </fieldset>
  );
}

function DocsControls({
  producer,
  onSaved,
}: {
  producer: Application;
  onSaved: () => Promise<void>;
}) {
  const { tx, txb } = useTx();
  // التمديد بالأشهر (طلب المالك 2026-12-20): شهر أو شهران أو ثلاثة، ويُضاف إلى المهلة الحالية.
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const act = async (body: {
    action: "extend" | "hide" | "show";
    months?: number;
  }) => {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await api<{ docsDueAt: string | null; hidden: number }>(
        `/api/admin/producers/${producer.id}/docs`,
        { method: "POST", saved: false, body: JSON.stringify(body) },
      );
      const name = familyName(producer);
      const text =
        body.action === "extend"
          ? `تم تمديد مهلة مستندات أسرة «${name}» ${MONTHS[body.months ?? 1]}، حتى ${dayOf(r.docsDueAt)}. وصلها إشعار بذلك.`
          : body.action === "hide"
            ? `أُخفيت منتجات أسرة «${name}» (${r.hidden ?? 0} منتج) حتى ترفع المستندات. وصلها إشعار بذلك.`
            : `أُظهرت منتجات أسرة «${name}» من جديد. وصلها إشعار بذلك.`;
      setDone(text);
      showSaved(text);
      await onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className={s.docsControls} disabled={busy}>
      <legend>{txb("docs.admin.title")}</legend>
      {producer.docsHiddenAt && (
        <p className={s.notice}>{tx("docs.admin.hiddenNow")}</p>
      )}
      {producer.docsDueAt && (
        <p className={s.muted}>
          المهلة الحالية حتى {dayOf(producer.docsDueAt)}.
        </p>
      )}
      <Message error={error} success={done} />
      <div className={s.actions}>
        <label className={s.inlineField}>
          <span className="sr-only">{tx("docs.admin.days")}</span>
          <select
            aria-label={tx("docs.admin.days")}
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          >
            {[1, 2, 3].map((m) => (
              <option key={m} value={m}>
                {MONTHS[m]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={s.button}
          onClick={() => act({ action: "extend", months })}
        >
          {txb("docs.admin.extend")}
        </button>
        {producer.docsHiddenAt ? (
          <button
            type="button"
            className={s.buttonSecondary}
            onClick={() => act({ action: "show" })}
          >
            {txb("docs.admin.show")}
          </button>
        ) : (
          <button
            type="button"
            className={s.danger}
            onClick={() => act({ action: "hide" })}
          >
            {txb("docs.admin.hide")}
          </button>
        )}
      </div>
    </fieldset>
  );
}

/**
 * قرار الأسرة الجديدة بانتظار الموافقة (طلب المالك 2026-12-31): ثلاثة خيارات فقط، ولكل منها رسالة
 * للإدارة بعد الحفظ وإشعار للأسرة يوضح الإجراء. الأسر المعتمدة تبقى بخياراتها كما كانت.
 */
const NEW_FAMILY_CHOICES = [
  {
    value: "complete",
    title: "مكتملة المستندات، ويُصرَّح لها",
    hint: "تُعتمد وتظهر للعملاء فورًا، بلا مهلة.",
  },
  {
    value: "grace",
    title: "غير مكتملة المستندات، وتُعطى مهلة",
    hint: "تُعتمد وتظهر للعملاء، ومهلة 15 يومًا لإكمال المستندات.",
  },
  {
    value: "rejected",
    title: "غير مكتملة المستندات، وتُحجب حتى تُكملها",
    hint: "لا تظهر للعملاء. اكتب لها المطلوب، وتعود للمراجعة حين ترفعه.",
  },
] as const;
const dayAr = (iso: string) =>
  new Date(iso).toLocaleDateString("ar-SA-u-nu-latn", {
    timeZone: "Asia/Riyadh",
    dateStyle: "long",
  });
function Review({
  producer,
  onSaved,
  onDone,
}: {
  producer: Application;
  onSaved: () => Promise<void>;
  /** بعد الحفظ: تُغلق بطاقة الأسرة ويعود المشرف للقائمة. */
  onDone?: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState("");
  const awaiting =
    producer.status === "pending" || producer.status === "rejected";
  const activating = ["approved", "grace", "complete", "exempt"].includes(
    decision,
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const name = familyName(producer);
      const r = await api<{ status: string; docsDueAt: string | null }>(
        `/api/admin/producers/${encodeURIComponent(producer.id)}/review`,
        {
          method: "POST",
          // رسالة النتيجة تُبنى بعد الرد (فيها تاريخ المهلة)، فلا رسالة حفظ عامة هنا.
          saved: awaiting
            ? false
            : ((
                {
                  approved: `فُعّل حساب أسرة «${familyName(producer)}»`,
                  complete: `اعتُمدت أسرة «${familyName(producer)}» مكتملة الشروط`,
                  exempt: `فُعّلت أسرة «${familyName(producer)}» مستثناة من الشروط`,
                  rejected: `طُلب من أسرة «${familyName(producer)}» استكمال النواقص`,
                  suspended: `أُوقف حساب أسرة «${familyName(producer)}»`,
                } as Record<string, string>
              )[String(f.get("decision"))] ?? "حُفظ قرار المراجعة"),
          body: JSON.stringify({
            decision: f.get("decision"),
            reason: f.get("reason"),
            eligibilityConfirmed: f.has("eligibilityConfirmed"),
          }),
        },
      );
      if (awaiting)
        showSaved(
          {
            complete: `✓ تمت الموافقة على أسرة «${name}»: مكتملة المستندات، وظهرت للعملاء. وصلها إشعار بذلك.`,
            grace: `✓ تمت الموافقة على أسرة «${name}» مع مهلة لإكمال المستندات حتى ${r.docsDueAt ? dayAr(r.docsDueAt) : "15 يومًا"}. ظهرت للعملاء، ووصلها إشعار بالمهلة.`,
            rejected: `لم تتم الموافقة على أسرة «${name}»: محجوبة عن العملاء حتى تُكمل مستنداتها. وصلها إشعار بالمطلوب.`,
          }[String(f.get("decision"))] ?? "حُفظ قرار المراجعة",
        );
      await onSaved();
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
      // اعتمدها مشرف آخر: تُحدَّث الحالة فتظهر «معتمدة».
      if ((e as { status?: number }).status === 409)
        await onSaved().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={s.card} id={`family-${producer.id}`} tabIndex={-1}>
      <span className={s.tag}>{stateOf(producer).label}</span>
      {producer.docsStatus === "exempt" && (
        <span className={s.tag}> مستثنى من الشروط</span>
      )}
      <h2>{producer.tradeName || producer.name}</h2>
      {(producer.ownerName || producer.phone) && (
        <p>
          صاحب الحساب: {producer.ownerName}{" "}
          {producer.phone && <bdi dir="ltr">{producer.phone}</bdi>}
        </p>
      )}
      <p>
        الاسم التجاري المعلن: {producer.tradeName || "لم يُحدد بعد"} · الاسم
        الحقيقي (للإدارة): {producer.name}
      </p>
      <p>{producer.cityName}</p>
      <p>{producer.description}</p>
      {producer.nationalId && (
        <p>
          رقم الهوية (خاص): <bdi>{producer.nationalId}</bdi>
        </p>
      )}
      {producer.workLocation && (
        <p style={{ overflowWrap: "anywhere" }}>
          موقع العمل (خاص): {producer.workLocation}
        </p>
      )}
      {producer.documentId ? (
        <p>
          نوع المرفق:{" "}
          {documentLabels[producer.documentType ?? ""] ?? producer.documentType}
        </p>
      ) : (
        <p className={s.tag}>لم ترفق مستندات بعد</p>
      )}
      {producer.docsDueAt && !producer.documentId && (
        <p className={docsLate(producer) ? s.notice : s.muted}>
          {docsLate(producer)
            ? "تأخرت في المستندات: "
            : "تعهدت بتقديم المستندات الرسمية حتى "}
          {new Date(producer.docsDueAt).toLocaleDateString("ar-SA-u-nu-latn", {
            timeZone: "Asia/Riyadh",
          })}
        </p>
      )}
      {producer.docsDueAt && !producer.documentId && (
        <DocsControls producer={producer} onSaved={onSaved} />
      )}
      {producer.documentType === "exception" && (
        <p>تفاصيل طلب الاستثناء: {producer.reviewReason || "دون تفاصيل"}</p>
      )}
      {hasMissing(producer) && producer.documentType !== "exception" && (
        <p className={s.notice}>
          النواقص المكتوبة عند الاعتماد: {producer.reviewReason}
        </p>
      )}
      <p>رقم المستند: {producer.documentNumber || "غير مسجل"}</p>
      {producer.documentId && producer.documentType !== "exception" && (
        <LicenseExpiry producer={producer} onSaved={onSaved} />
      )}
      <div className={s.actions}>
        {(
          producer.documents ||
          (producer.documentId ? [{ id: producer.documentId }] : [])
        ).map((d) => (
          <a
            key={d.id}
            href={`/api/documents/${encodeURIComponent(d.id)}`}
            target="_blank"
            // بلا noreferrer: الخادم يعرف من الصفحة أن الطلب من اللوحة فيستعمل جلستها.
            rel="noopener"
          >
            عرض المستند الخاص {("fileName" in d && d.fileName) || ""}
          </a>
        ))}
      </div>
      <Message error={error} />
      <form className={s.form} onSubmit={submit}>
        {awaiting ? (
          <fieldset className={s.lookChoices} aria-label="قرار الموافقة">
            <legend>
              <strong>قرار الموافقة</strong>
            </legend>
            {NEW_FAMILY_CHOICES.map((c) => (
              <label
                key={c.value}
                className={s.checks}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "10px 0",
                }}
              >
                <input
                  type="radio"
                  name="decision"
                  value={c.value}
                  required
                  checked={decision === c.value}
                  onChange={() => setDecision(c.value)}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{c.title}</strong>
                  <br />
                  <small className={s.muted}>{c.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <label className={s.field}>
            <span className="sr-only">القرار</span>
            <select
              name="decision"
              required
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
            >
              <option value="" disabled>
                اختر القرار
              </option>
              <option value="approved">
                تفعيل الحساب (ولو دون مستندات، مع ذكر النواقص في الملاحظة)
              </option>
              {/* قرار المالك 2026-11-27 */}
              <option value="complete">
                تم استكمال المطلوب (مكتمل الشروط)
              </option>
              <option value="exempt">
                يُستثنى من الشروط (يظهر مع النواقص، ولا يُوقف حسابه بمهلة)
              </option>
              <option value="rejected">
                طلب استكمال النواقص قبل التفعيل (الحساب لا يظهر للعملاء)
              </option>
              <option value="suspended">إيقاف الحساب</option>
            </select>
          </label>
        )}
        <label className={s.field}>
          {decision === "rejected"
            ? "المستندات المطلوبة من الأسرة (مطلوبة؛ تصلها في الإشعار وتظهر أعلى صفحتها)"
            : "ملاحظة للأسرة المنتجة (اختيارية؛ تظهر لها أعلى صفحتها)"}
          <textarea
            name="reason"
            required={decision === "rejected"}
            minLength={decision === "rejected" ? 5 : undefined}
            maxLength={2000}
            placeholder={
              producer.documentId
                ? "مثال: تم التفعيل، أهلًا بكم."
                : "مثال: تم التفعيل. نرجو إرفاق شهادة الأسرة المنتجة أو صورة الهوية الوطنية من صفحة بيانات الأسرة."
            }
          />
        </label>
        <label className={s.checks}>
          <input
            name="eligibilityConfirmed"
            type="checkbox"
            required={activating}
          />
          راجعت بيانات الأسرة المنتجة وأوافق على تفعيل حسابها.
        </label>
        <button disabled={busy} className={s.button}>
          {busy ? "جارٍ حفظ القرار…" : "حفظ قرار المراجعة"}
        </button>
      </form>
    </article>
  );
}
type FamilyAct =
  "activate" | "verify" | "unverify" | "suspend" | "hide" | "unhide";
/**
 * سطر أسرة مضغوط في «الأسر المنتجة» (قرار المالك 2026-11-28): الاسم وحالة الحساب وعلامة التوثيق،
 * وأمامه ⋮ فيه: تفاصيل، تنشيط، توثيق، إيقاف، إخفاء — وكل إجراء برسالة تأكيد.
 */
function FamilyRow({
  producer: p,
  onSaved,
}: {
  producer: Application;
  onSaved: () => Promise<void>;
}) {
  const { tx } = useTx();
  const [details, setDetails] = useState(false);
  const [confirm, setConfirm] = useState<FamilyAct | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const state = stateOf(p);
  const name = p.tradeName || p.name;
  // تفتح بطاقة الأسرة كاملة من الرابط (?family=) كنافذة الأسر المنتظرة والتذكير الأسبوعي.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("family") !== p.id)
      return;
    setDetails(true);
    requestAnimationFrame(() =>
      document
        .getElementById(`family-row-${p.id}`)
        ?.scrollIntoView({ block: "start" }),
    );
  }, [p.id]);
  const acts: FamilyAct[] = [
    ...(p.status === "hidden"
      ? (["unhide"] as const)
      : p.status !== "approved"
        ? (["activate"] as const)
        : []),
    ...(p.status === "approved"
      ? ([p.adminVerifiedAt ? "unverify" : "verify"] as const)
      : []),
    ...(p.status !== "suspended" ? (["suspend"] as const) : []),
    ...(p.status === "approved" ? (["hide"] as const) : []),
  ];
  const needsReason = confirm === "suspend" || confirm === "hide";
  const close = (e: React.MouseEvent) =>
    (
      e.currentTarget.closest("details") as HTMLDetailsElement | null
    )?.removeAttribute("open");
  async function run() {
    if (!confirm) return;
    setBusy(true);
    setError("");
    try {
      const id = encodeURIComponent(p.id);
      if (confirm === "activate" || confirm === "suspend")
        await api(`/api/admin/producers/${id}/review`, {
          method: "POST",
          saved:
            confirm === "activate"
              ? `فُعّل حساب أسرة «${familyName(p)}»`
              : `أُوقف حساب أسرة «${familyName(p)}»`,
          body: JSON.stringify(
            confirm === "activate"
              ? { decision: "approved", eligibilityConfirmed: true }
              : { decision: "suspended", reason: reason.trim() },
          ),
        });
      else
        await api(`/api/admin/producers/${id}/action`, {
          method: "POST",
          saved: (
            {
              verify: `وُثّقت أسرة «${familyName(p)}» (شارة التوثيق)`,
              unverify: `أُزيل توثيق أسرة «${familyName(p)}»`,
              hide: `أُخفيت أسرة «${familyName(p)}» عن العملاء`,
              unhide: `أُظهرت أسرة «${familyName(p)}» للعملاء`,
            } as Record<string, string>
          )[confirm],
          body: JSON.stringify(
            confirm === "hide"
              ? { action: "hide", reason: reason.trim() }
              : { action: confirm },
          ),
        });
      setConfirm(null);
      setReason("");
      await onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="family-row" id={`family-row-${p.id}`}>
      <div className="family-row-line">
        <span className="family-row-name">
          <strong>{name}</strong>
          <small>{[p.ownerName, p.cityName].filter(Boolean).join(" — ")}</small>
        </span>
        <span className="family-row-tags">
          <span className="family-row-state" data-key={state.key}>
            {state.label}
          </span>
          {p.adminVerifiedAt && (
            <span className="family-row-verified">
              {tx("familyList.verifiedTag")}
            </span>
          )}
        </span>
        <details className="family-row-menu">
          <summary aria-label={tx("familyList.menu", { name })}>⋮</summary>
          <div className="family-row-menu-list">
            <button
              type="button"
              onClick={(e) => {
                close(e);
                setDetails((d) => !d);
              }}
            >
              {details
                ? tx("familyList.hideDetails")
                : tx("familyList.details")}
            </button>
            {acts.map((a) => (
              <button
                key={a}
                type="button"
                data-danger={a === "suspend" || a === "hide" || undefined}
                onClick={(e) => {
                  close(e);
                  setError("");
                  setConfirm(a);
                }}
              >
                {tx(`familyList.${a}`)}
              </button>
            ))}
          </div>
        </details>
      </div>
      {confirm && (
        <div
          className="family-row-confirm"
          role="alertdialog"
          aria-label={tx(`familyList.${confirm}`)}
        >
          <p>{tx(`familyList.confirm.${confirm}`, { name })}</p>
          {needsReason && (
            <label>
              {tx("familyList.reason")}
              <textarea
                value={reason}
                maxLength={1000}
                rows={2}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <div className="family-row-confirm-actions">
            <button
              type="button"
              className={s.button}
              disabled={busy}
              onClick={run}
            >
              {busy ? tx("familyList.saving") : tx("familyList.yes")}
            </button>
            <button
              type="button"
              className={s.buttonSecondary}
              onClick={() => {
                setConfirm(null);
                setReason("");
              }}
            >
              {tx("familyList.no")}
            </button>
          </div>
        </div>
      )}
      {error && <Message error={error} />}
      {details && (
        <Review
          producer={p}
          onSaved={onSaved}
          onDone={() => {
            // يخرج من بطاقة الأسرة (طلب المالك 2026-12-31): تُغلق، ويُزال رابط ?family، ويعود لأعلى القائمة.
            setDetails(false);
            const url = new URL(window.location.href);
            if (url.searchParams.has("family")) {
              url.searchParams.delete("family");
              window.history.replaceState(null, "", url);
            }
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </article>
  );
}
/**
 * لوحة الإدارة: بلا قسم (/admin) لوحة التحكم وملخصها، ومع قسم (/admin/orders…) ذلك القسم.
 * التنقل بين الأقسام من القائمة الجانبية (AdminFrame)، والصلاحية يفرضها الخادم في كل طلب.
 */
export function Admin({ section }: { section?: string } = {}) {
  const session = useSession();
  const { tx } = useTx();
  const router = useRouter();
  const [producers, setProducers] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("all");
  // «الأسر المنتجة» تفتح على تصفية من الرابط (?filter=review من «اعتماد المندوبين»).
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("filter");
    if (f) setFilter(f);
  }, []);
  const [query, setQuery] = useState("");
  const item = section
    ? SECTIONS.find((it) => it.to === `/admin/${section}`)
    : undefined;
  const active =
    item &&
    (allowedItem(session.user, item) ||
      (section === "producers" && canAny(session.user, "approvals")))
      ? section
      : undefined;
  const open = (tab: string) => router.push(`/admin/${tab}`);
  async function load() {
    const d = await api<{ producers: Application[] }>("/api/admin/producers");
    setProducers(d.producers);
  }
  // الروابط القديمة (إشعار «أسرة تنتظر الاعتماد»: /admin?tab=approvals) تفتح القسم بمساره الجديد.
  useEffect(() => {
    if (section) return;
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (wanted && SECTIONS.some((it) => it.to === `/admin/${wanted}`))
      router.replace(`/admin/${wanted}`);
  }, [section, router]);
  const waiting = producers.filter((p) => p.status === "pending");
  // ?family=<id> (نافذة «أسر تنتظر الموافقة» والتذكير الأسبوعي): تُفتح بطاقة الأسرة كاملة.
  useEffect(() => {
    if (!loaded) return;
    const wanted = new URLSearchParams(window.location.search).get("family");
    if (!wanted) return;
    const card = document.getElementById(`family-${wanted}`);
    if (!card) return;
    card.scrollIntoView({ block: "start" });
    card.focus({ preventScroll: true });
  }, [loaded, section]);
  // قائمة الأسر كاملة لا تُحمَّل إلا حيث تُعرض: لوحة التحكم (عدد المنتظرة) و«الاعتماد» و«الأسر المنتجة».
  // كانت تُحمَّل مع كل قسم (الطلبات والأعضاء…) فتُبطئ اللوحة (ملاحظة المالك 2026-12-05).
  const needsFamilies =
    !section || active === "approvals" || active === "producers";
  useEffect(() => {
    if (needsFamilies && canAny(session.user, "approvals", "producers"))
      load()
        .catch((e) => setError(e.message))
        .finally(() => setLoaded(true));
  }, [session.user, needsFamilies]);
  return (
    // داخل إطار اللوحة (AdminFrame): القائمة الجانبية تتنقل بين الأقسام.
    <>
      <Guard {...session} admin />
      {isManager(session.user) && !section && (
        <>
          {/* العنوان ظاهر في رأس اللوحة؛ هنا لقارئ الشاشة فقط. */}
          <h1 className="sr-only">لوحة التحكم</h1>
          <AdminSummary onOpen={open} />
          <AdminInsights />
          {waiting.length > 0 && (
            <p className={s.notice}>
              {waiting.length} أسرة تنتظر الاعتماد.{" "}
              <button
                type="button"
                className={s.buttonSecondary}
                onClick={() => open("approvals")}
              >
                افتح الاعتماد
              </button>
            </p>
          )}
        </>
      )}
      {isManager(session.user) &&
        section &&
        (active === "members" ? (
          <MembersAdmin />
        ) : active === "orders" ? (
          <OrdersAdmin />
        ) : active === "products" ? (
          <ProductsAdmin />
        ) : active === "categories" ? (
          <CategoriesAdmin />
        ) : active === "product-fields" ? (
          <ProductFieldsAdmin />
        ) : active === "locations" ? (
          <LocationsAdmin />
        ) : active === "reports" ? (
          <ReportsAdmin />
        ) : active === "contracts" ? (
          <ContractsAdmin />
        ) : active === "security" ? (
          <SecurityLog />
        ) : active === "backups" ? (
          <BackupsAdmin />
        ) : active === "deleted-chats" ? (
          <DeletedChatsAdmin />
        ) : active === "chats" ? (
          <AllChatsAdmin />
        ) : active === "views" ? (
          <ViewsAdmin />
        ) : active === "template" ? (
          <TemplateAdmin />
        ) : active === "texts" ? (
          <TextsAdmin />
        ) : active === "app" ? (
          <AppLinksAdmin />
        ) : active === "verification" ? (
          <DomainVerificationAdmin />
        ) : active === "review" ? (
          <StoreReviewAdmin />
        ) : active === "suggestions" ? (
          <SuggestionsAdmin />
        ) : active === "approvals" ? (
          <div>
            {/* الأسر كلها في «الأسر المنتجة» (قرار المالك 2026-11-28)؛ هنا رابط للمنتظرة منها. */}
            {loaded && (
              <p className={s.notice}>
                {waiting.length
                  ? tx("familyHub.waitingThere", { n: waiting.length })
                  : tx("familyHub.noneWaiting")}{" "}
                <Link href="/admin/producers?filter=review">
                  {tx("familyHub.open")} ←
                </Link>
              </p>
            )}
            <AdminCouriers
              onChanged={() =>
                window.dispatchEvent(new Event(APPROVALS_CHANGED))
              }
            />
            {session.user?.role === "admin" && <ApprovalAlertsAdmin />}
          </div>
        ) : active !== "producers" ? (
          <p className={s.notice}>
            {item
              ? "هذا القسم ليس ضمن صلاحيات حسابك؛ تواصل مع مدير المنصة."
              : "هذا القسم غير موجود. اختر قسمًا من القائمة."}
          </p>
        ) : (
          <>
            <p className={s.notice}>
              الهوية الوطنية ليست ترخيصًا. الاستثناء الإداري لا يعفي من التراخيص
              الإلزامية. قرار التوثيق إداري ولا يمثل اعتمادًا حكوميًا. المستندات
              خاصة ومخصصة للمراجعة فقط.
            </p>
            <Message error={error} success={success} />
            <div className={s.actions} role="group" aria-label="تصفية الأسر">
              {(
                [
                  ["missing", "من لديهم نواقص"],
                  ["review", "تحت المراجعة"],
                  ["incomplete", "بانتظار إكمال المطلوب"],
                  ["active", "نشط"],
                  ["trusted", "موثوق"],
                  ["suspended", "موقوف"],
                  ["hidden", "مخفية"],
                  ["verified", "موثّقة"],
                  ["late", "تأخرت في المستندات"],
                  ["exempt", "مستثنى من الشروط"],
                  ["all", "الكل"],
                ] as const
              ).map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className={s.buttonSecondary}
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                >
                  {label} (
                  {id === "all"
                    ? producers.length
                    : producers.filter((p) =>
                        id === "missing"
                          ? lacking(p)
                          : id === "late"
                            ? docsLate(p)
                            : id === "exempt"
                              ? p.docsStatus === "exempt"
                              : id === "verified"
                                ? Boolean(p.adminVerifiedAt)
                                : stateOf(p).key === id,
                      ).length}
                  )
                </button>
              ))}
              {/* تبويب «عرض المستندات» (قرار المالك 2026-11-27): كل مستندات كل أسرة. */}
              <button
                type="button"
                className={s.buttonSecondary}
                aria-pressed={filter === "documents"}
                onClick={() => setFilter("documents")}
              >
                عرض المستندات
              </button>
            </div>
            {filter === "documents" ? (
              <AdminDocuments labels={documentLabels} />
            ) : (
              <>
                <label className={s.field}>
                  بحث باسم الأسرة المنتجة أو صاحبها أو الجوال أو المدينة
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                {!loaded ? (
                  <p role="status">جارٍ تحميل طلبات المراجعة…</p>
                ) : (
                  (() => {
                    const q = query.trim().toLowerCase();
                    const shown = producers.filter(
                      (p) =>
                        (filter === "all" ||
                          (filter === "missing"
                            ? lacking(p)
                            : filter === "late"
                              ? docsLate(p)
                              : filter === "exempt"
                                ? p.docsStatus === "exempt"
                                : stateOf(p).key === filter)) &&
                        (!q ||
                          [
                            p.name,
                            p.tradeName,
                            p.ownerName,
                            p.phone,
                            p.cityName,
                          ]
                            .filter(Boolean)
                            .some((v) => String(v).toLowerCase().includes(q))),
                    );
                    // النواقص: الأقرب مهلةً أولًا، ثم بلا مهلة.
                    if (filter === "missing")
                      shown.sort(
                        (a, b) =>
                          (a.docsDueAt ? Date.parse(a.docsDueAt) : Infinity) -
                          (b.docsDueAt ? Date.parse(b.docsDueAt) : Infinity),
                      );
                    return shown.length ? (
                      shown.map((p) => (
                        <FamilyRow
                          key={p.id}
                          producer={p}
                          onSaved={async () => {
                            await load();
                            window.dispatchEvent(new Event(APPROVALS_CHANGED));
                            // لا رسالة عامة هنا: كل إجراء يعلن ما فعله بالتحديد (طلب المالك 2026-12-20).
                          }}
                        />
                      ))
                    ) : (
                      <p className={s.notice}>لا توجد أسر في هذا التصنيف.</p>
                    );
                  })()
                )}
              </>
            )}
          </>
        ))}
    </>
  );
}
