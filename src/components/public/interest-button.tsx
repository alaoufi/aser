"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";

/**
 * «قائمة المهتمين مع أسرة …» في صفحة الأسرة (طلب المالك 2026-12-18): العضو ينضم بنفسه ويخرج متى شاء،
 * والمدعو يرى الدعوة فيقبل أو يرفض. صاحب الأسرة لا يرى الزر.
 */
type State = {
  family: string;
  status: "member" | "invited" | "declined" | null;
  members: number;
  own: boolean;
};

export function InterestButton({ producerId }: { producerId: string }) {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // تأكيد الخروج داخل الصفحة بتصميم الموقع، لا نافذة المتصفح (ملاحظة المالك 2026-12-18).
  const [confirming, setConfirming] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: يُعاد الجلب عند تغيّر الحساب
  useEffect(() => {
    api<State>(`/api/interest?producer=${encodeURIComponent(producerId)}`)
      .then(setState)
      .catch(() => {});
  }, [producerId, user?.id]);
  async function set(join: boolean) {
    setBusy(true);
    setError("");
    const vars = {
      family: state?.family ?? "",
      list: txb("interest.name"),
    };
    // رسالة أسفل الشاشة بمعناها، لا «تم الحفظ» (ملاحظة المالك 2026-12-18).
    const saved = join
      ? txb("interest.added", vars)
      : state?.status === "invited"
        ? txb("interest.declinedNote", vars)
        : txb("interest.left", vars);
    try {
      setState(
        await api<State>("/api/interest", {
          method: "POST",
          body: JSON.stringify({ producer: producerId, join }),
          saved,
        }),
      );
      setConfirming(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!ready || !state || state.own) return null;
  const vars = { family: state.family, list: txb("interest.name") };
  if (!user)
    return (
      <p className="interest-box">
        <Link href="/login">{txb("interest.login", vars)}</Link>
      </p>
    );
  return (
    <div className="interest-box" data-status={state.status ?? "none"}>
      {state.status === "invited" ? (
        <>
          <p>{txb("interest.invited", vars)}</p>
          <div className="interest-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => set(true)}
            >
              {txb("interest.accept")}
            </button>
            <button
              type="button"
              className="button light"
              disabled={busy}
              onClick={() => set(false)}
            >
              {txb("interest.decline")}
            </button>
          </div>
        </>
      ) : state.status === "member" && confirming ? (
        <>
          <p role="alert">{txb("interest.leaveConfirm", vars)}</p>
          <div className="interest-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => set(false)}
            >
              {txb("interest.leave")}
            </button>
            <button
              type="button"
              className="button light"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              {txb("interest.stay")}
            </button>
          </div>
        </>
      ) : state.status === "member" ? (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          aria-pressed="true"
          onClick={() => setConfirming(true)}
        >
          {txb("interest.joined", vars)}
        </button>
      ) : (
        <>
          <button
            type="button"
            className="button"
            disabled={busy}
            aria-pressed="false"
            onClick={() => set(true)}
          >
            {txb("interest.join", vars)}
          </button>
          <small>{txb("interest.hint", vars)}</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
