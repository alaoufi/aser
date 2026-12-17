"use client";
import { useEffect, useState } from "react";
import type { FamilyState } from "@/lib/family-status";
import s from "./account.module.css";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import { api, dropWarm, knownSession, loadSession, warmApi } from "./session";

export const FAMILY_STATUS_CHANGED = "jdatna:family-status";
/** نصوص الحالة كما يرسلها الخادم (src/lib/family-status.ts) ← مفتاحها في «نصوص الموقع». */
const STATE_TEXT_KEYS: Record<string, SiteTextKey> = {
  "مكتمل الشروط": "x.misc.familyState.labelComplete",
  موثوق: "x.misc.familyState.labelTrusted",
  نشط: "x.misc.familyState.labelActive",
  "بانتظار إكمال المطلوب": "x.misc.familyState.labelIncomplete",
  "تحوّلت إلى عميل": "x.misc.familyState.labelClosed",
  "مخفية مؤقتًا": "x.misc.familyState.labelHidden",
  موقوف: "x.misc.familyState.labelSuspended",
  "تحت المراجعة": "x.misc.familyState.labelReview",
  "حسابك معتمد ومكتمل الشروط. منتجاتك ظاهرة للعملاء بعلامة المراجعة.":
    "x.misc.familyState.detailComplete",
  "حسابك معتمد ومستند الأهلية موثّق. منتجاتك ظاهرة للعملاء بعلامة المراجعة.":
    "x.misc.familyState.detailTrusted",
  "حسابك معتمد ونشط، ومنتجاتك ظاهرة للعملاء.":
    "x.misc.familyState.detailActive",
  "راجعت الإدارة طلبك ويحتاج استكمالًا. عدّل البيانات المطلوبة ثم احفظها ليعود للمراجعة.":
    "x.misc.familyState.detailRejected",
  "حسابك الآن حساب عميل، وصفحة أسرتك ومنتجاتها مخفية ومحفوظة. تعود كما كانت من «معلوماتي».":
    "x.misc.familyState.detailClosed",
  "أخفت الإدارة أسرتك ومنتجاتها عن الزوار مؤقتًا. أصلح ما طلبته الإدارة، وتعود ظاهرة بعد مراجعتها.":
    "x.misc.familyState.detailHidden",
  "الحساب موقوف مؤقتًا ولا تظهر منتجاتك للعملاء. تواصل مع الإدارة.":
    "x.misc.familyState.detailSuspended",
  "مستند الأهلية منتهي الصلاحية. ارفع مستندًا ساريًا لإكمال المراجعة.":
    "x.misc.familyState.detailExpired",
  "تم التسجيل وطلبك الآن تحت المراجعة. نبلغك عند الاعتماد، ويمكنك تجهيز منتجاتك خلال ذلك.":
    "x.misc.familyState.detailReviewDoc",
  "تم التسجيل وطلبك الآن تحت المراجعة. إرفاق شهادة أو صورة الهوية الوطنية يسرّع الاعتماد، ويمكنك تجهيز منتجاتك خلال ذلك.":
    "x.misc.familyState.detailReviewNoDoc",
};
/** يعرض اسم الحالة وشرحها المعدَّلين من «نصوص الموقع»، والنص كما جاء إن لم يكن له مفتاح. */
function useStateText() {
  const { txb } = useTx();
  return (text: string) => {
    const k = STATE_TEXT_KEYS[text];
    return k ? txb(k) : text;
  };
}
const steps: FamilyState["key"][] = [
  "incomplete",
  "review",
  "active",
  "trusted",
];

// طلب واحد مشترك لكل مكونات الصفحة (الترويسة، القائمة، الشريط)، ويُعاد عند تغيّر الحالة.
let shared: Promise<FamilyState | null> | null = null;
const STATUS_URL = "/api/producer/status";
// القراءة نفسها يستعملها زر المشاركة في لوحة الأسرة، فتُطلب مرة واحدة.
function readState() {
  warmApi(STATUS_URL);
  return api<{ state: FamilyState | null }>(STATUS_URL).then(
    (x) => x.state,
    () => null,
  );
}
function fetchState(force = false) {
  if (force) dropWarm(STATUS_URL);
  if (!shared || force)
    // الزوار والعملاء لا يطلبون حالة الأسرة المنتجة أصلًا: نتحقق من دور الجلسة أولًا.
    // عند تغيّر الحالة (مثل التسجيل كأسرة) يُطلب دور الجلسة من جديد لا من الذاكرة.
    // الدور المعروف في الجهاز يكفي لبدء الطلب فورًا؛ بلا جلسة معروفة، أو عند تغيّر الحالة، يُسأل الخادم.
    shared = (
      !force && knownSession()
        ? Promise.resolve(knownSession() as { user: { role?: string } | null })
        : loadSession(force)
    )
      .catch(() => ({ user: null }))
      .then((d: { user: { role?: string } | null }) =>
        d.user?.role === "producer" ? readState() : null,
      )
      .catch(() => null);
  return shared;
}
export function useFamilyState() {
  const [state, setState] = useState<FamilyState | null>(null);
  useEffect(() => {
    let active = true;
    const apply = (force: boolean) =>
      fetchState(force).then((v) => {
        if (active) setState(v);
      });
    apply(false);
    const refresh = () => apply(true);
    window.addEventListener(FAMILY_STATUS_CHANGED, refresh);
    return () => {
      active = false;
      window.removeEventListener(FAMILY_STATUS_CHANGED, refresh);
    };
  }, []);
  return state;
}

/** شارة حالة الحساب المختصرة: في الترويسة (حيث يتسع) وأعلى قائمة الجوال. */
export function FamilyStatusChip({ place }: { place: "header" | "menu" }) {
  const state = useFamilyState();
  const { txb } = useTx();
  const st = useStateText();
  if (!state) return null;
  return (
    <a
      href="/dashboard"
      className={`family-chip family-chip-${state.key} family-chip-${place}`}
      title={st(state.detail)}
    >
      <span className="family-chip-dot" aria-hidden="true" />
      {txb("x.familyProfile.status.head")} <strong>{st(state.label)}</strong>
    </a>
  );
}

/** شريط حالة الحساب المفصّل (الشرح والمراحل وملاحظة الإدارة) — في لوحة الأسرة المنتجة والتسجيل. */
export function FamilyStatusBanner() {
  const state = useFamilyState();
  const { txb } = useTx();
  const st = useStateText();
  if (!state) return null;
  const reached = steps.indexOf(state.key);
  return (
    <section
      className={`${s.familyStatus} ${s["familyStatus_" + state.key] ?? ""}`}
      aria-label={txb("x.familyProfile.status.bannerLabel")}
    >
      <p className={s.familyStatusHead}>
        {txb("x.familyProfile.status.head")} <strong>{st(state.label)}</strong>
      </p>
      {state.congrats && (
        <p className={s.familyStatusCongrats}>{state.congrats}</p>
      )}
      <p>{st(state.detail)}</p>
      {state.reason && (
        <p className={s.familyStatusReason}>
          {txb("x.familyProfile.status.reason", { reason: state.reason })}
        </p>
      )}
      {reached >= 0 && (
        <ol
          className={`${s.stepper} ${s.stepper4}`}
          aria-label={txb("x.familyProfile.status.stepsLabel")}
        >
          {(
            [
              ["incomplete", "x.familyProfile.status.step.incomplete"],
              ["review", "x.familyProfile.status.step.review"],
              ["active", "x.familyProfile.status.step.active"],
              ["trusted", "x.familyProfile.status.step.trusted"],
            ] as [string, SiteTextKey][]
          ).map(([key, labelKey], i) => (
            <li
              key={key}
              className={i <= reached ? s.stepDone : undefined}
              aria-current={i === reached ? "step" : undefined}
            >
              {txb(labelKey)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
