"use client";
import { askConfirm } from "@/components/public/confirm-host";
import Link from "next/link";
import { useState } from "react";
import { api, useSession } from "./session";
import { useTx } from "@/components/site-texts";
import { stopPushOnLogout } from "@/components/public/push-setup";
import {
  DELETE_CONFIRMATION as CONFIRM,
  DELETE_CONFIRMATION_LATIN,
  isDeleteConfirmation,
} from "@/lib/delete-confirmation";

/** نموذج حذف الحساب: يكتب المستخدم «حذف حسابي» ثم يؤكد. */
export function DeleteAccount({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const session = useSession();
  const { txb } = useTx();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  if (done)
    return (
      <p role="status" className="notice">
        {txb("x.account.delete.done")}{" "}
        <Link href="/">{txb("x.account.delete.doneHome")}</Link>
      </p>
    );
  if (!session.ready) return <p role="status">{txb("x.account.checking")}</p>;
  if (!session.user)
    return (
      <p className="notice">
        {txb("x.account.delete.loginBefore")}{" "}
        <Link href="/login">{txb("x.account.delete.loginLink")}</Link>{" "}
        {txb("x.account.delete.loginAfter")}
      </p>
    );
  return (
    <form
      className="delete-account"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        // التأكيد الأخير قبل الحذف النهائي.
        if (
          !(await askConfirm(txb("x.account.delete.lastConfirm"), {
            danger: true,
          }))
        ) {
          setBusy(false);
          return;
        }
        try {
          await stopPushOnLogout();
          await api("/api/account/delete", {
            method: "POST",
            body: JSON.stringify({ confirm: text }),
          });
          setDone(true);
          setTimeout(() => window.location.assign("/"), 2500);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      {!embedded && <h2>{txb("x.account.delete.confirmTitle")}</h2>}
      <p>
        {txb("x.account.delete.accountLabel")}{" "}
        <strong>{session.user.name}</strong> (<bdi>{session.user.phone}</bdi>)
      </p>
      <label htmlFor="delete-confirm">
        {txb("x.account.delete.typeToConfirm", { word: CONFIRM })}{" "}
        <bdi dir="ltr">{DELETE_CONFIRMATION_LATIN}</bdi>)
      </label>
      <input
        id="delete-confirm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
      />
      {error && (
        <p role="alert" className="delete-account-error">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="button danger"
        disabled={busy || !isDeleteConfirmation(text)}
      >
        {busy
          ? txb("x.account.delete.deleting")
          : txb("x.account.delete.submit")}
      </button>
    </form>
  );
}

/**
 * «حذف حسابي» داخل الحساب: زر ثم تحذير بما يُحذف، ثم كتابة «حذف حسابي»،
 * ثم تأكيد أخير — ثلاث رسائل تأكيد قبل الحذف النهائي.
 */
export function DeleteAccountSection() {
  const { tx, txb } = useTx();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  return (
    <section
      className="delete-account-section"
      aria-label={txb("x.account.delete.sectionAria")}
    >
      {step === 0 && (
        <button
          type="button"
          className="delete-account-open"
          onClick={() => setStep(1)}
        >
          {txb("x.account.delete.open")}
        </button>
      )}
      {step === 1 && (
        <div
          className="delete-account"
          role="alertdialog"
          aria-label={txb("x.account.delete.askTitle")}
        >
          <h2>{txb("x.account.delete.askTitle")}</h2>
          <p>{tx("x.account.delete.askBody")}</p>
          <div className="delete-account-actions">
            <button type="button" className="button" onClick={() => setStep(0)}>
              {txb("x.account.delete.keep")}
            </button>
            <button
              type="button"
              className="button danger"
              onClick={() => setStep(2)}
            >
              {txb("x.account.delete.yes")}
            </button>
          </div>
        </div>
      )}
      {step === 2 && (
        <>
          <DeleteAccount embedded />
          <button
            type="button"
            className="delete-account-cancel"
            onClick={() => setStep(0)}
          >
            {txb("x.account.delete.cancel")}
          </button>
        </>
      )}
    </section>
  );
}
