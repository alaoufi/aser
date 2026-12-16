"use client";
import { T, useTx } from "@/components/site-texts";
import { useId, useState } from "react";
import Link from "next/link";
type ReportTarget =
  | { productId: string; producerId?: never }
  | { producerId: string; productId?: never };
export function ReportButton(target: ReportTarget) {
  const id = useId();
  const { tx, txb } = useTx();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [login, setLogin] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || sent) return;
    const cleaned = reason.trim();
    if (cleaned.length < 10 || cleaned.length > 2000) {
      setMessage(txb("x.widgets.report.errReason"));
      return;
    }
    setPending(true);
    setMessage("");
    setLogin(false);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, reason: cleaned }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 401) {
        setLogin(true);
        setMessage(txb("x.widgets.report.errLogin"));
        return;
      }
      if (!response.ok) {
        setMessage(
          typeof data?.error === "string"
            ? data.error
            : txb("x.widgets.report.errSend"),
        );
        return;
      }
      if (!data || typeof data.id !== "string" || !data.id.trim()) {
        setMessage(txb("x.widgets.report.errConfirm"));
        return;
      }
      setSent(true);
      setReason("");
      setMessage(txb("x.widgets.report.success"));
    } catch {
      setMessage(txb("x.widgets.report.errNetwork"));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="report-control">
      <button
        type="button"
        className="report-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {target.productId
          ? txb("x.widgets.report.toggleProduct")
          : txb("x.widgets.report.toggleFamily")}
      </button>
      {open && (
        <div id={id} className="report-panel">
          <h3>
            <T k="c.report.t1" />
          </h3>
          <p className="muted">
            <T k="c.report.t2" />
          </p>
          {!sent && (
            <form onSubmit={submit}>
              <label htmlFor={`${id}-reason`}>
                {txb("x.widgets.report.reasonLabel")}
              </label>
              <textarea
                id={`${id}-reason`}
                name="reason"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={pending}
                aria-describedby={`${id}-hint`}
                placeholder={txb("x.widgets.report.placeholder")}
              />
              <small id={`${id}-hint`}>{tx("x.widgets.report.hint")}</small>
              <button
                className="button secondary"
                type="submit"
                disabled={pending}
              >
                {pending
                  ? txb("x.widgets.common.sending")
                  : txb("x.widgets.report.submit")}
              </button>
            </form>
          )}
          <p
            role="status"
            aria-live="polite"
            className={sent ? "report-success" : "report-message"}
          >
            {message}
          </p>
          {login && (
            <Link className="text-link" href="/login">
              <T k="c.report.t3" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
