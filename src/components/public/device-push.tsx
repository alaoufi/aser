"use client";
import { useEffect, useState } from "react";
import { api, showSaved } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import {
  type DevicePush,
  deviceTail,
  devicePushState,
  enableDevicePush,
  relinkDevicePush,
} from "./push-setup";

type Report = {
  kind: "web" | "iphone";
  tail: string;
  service: string;
  lastAttemptAt: string | null;
  lastStatus: number | null;
  lastError: string | null;
};
/** اسم الخدمة التي تحمل الإشعار، كما يعرفه العضو. المطابقة بالنطاق نفسه أو نطاق فرعي منه. */
const within = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);
const serviceName = (host: string) =>
  within(host, "googleapis.com")
    ? "Google"
    : within(host, "push.apple.com")
      ? "Apple"
      : within(host, "push.services.mozilla.com")
        ? "Firefox"
        : within(host, "notify.windows.com")
          ? "Microsoft"
          : host;
import css from "./notifications-box.module.css";

/**
 * «إشعارات هذا الجهاز» في صندوق الإشعارات (طلب المالك 2026-12-09): حالة الإشعارات وزر تفعيلها،
 * وزر إشعار تجريبي يصل بعد عشر ثوانٍ ليتأكد العضو أنه يصل والتطبيق مغلق.
 */
export function DevicePushCard() {
  const { tx, txb } = useTx();
  const [state, setState] = useState<DevicePush | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // نتيجة الإشعار التجريبي لكل جهاز، كما ردّت خدمة Google أو Apple (2026-12-09).
  const [report, setReport] = useState<{
    me: string;
    devices: Report[];
  } | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    devicePushState()
      .then(setState)
      .catch(() => setState("unsupported"));
  }, []);
  if (!state) return null;
  async function enable() {
    setBusy(true);
    setNote("");
    try {
      await enableDevicePush();
      const now = await devicePushState();
      setState(now);
      if (now === "on") {
        // رسالة واضحة بعد التأكد من ربط الجهاز (بلاغ المالك 2026-12-21).
        setNote(tx("push.enabled"));
        showSaved(tx("push.enabled"));
      } else setNote(tx("pushTest.notAllowed"));
    } catch {
      setNote(tx("pushTest.failed"));
    } finally {
      setBusy(false);
    }
  }
  async function relink() {
    setBusy(true);
    setNote("");
    setReport(null);
    try {
      const ok = await relinkDevicePush();
      setNote(tx(ok ? "pushTest.relinked" : "pushTest.failed"));
      setState(await devicePushState());
    } catch {
      setNote(tx("pushTest.failed"));
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    setBusy(true);
    setNote("");
    try {
      const { devices } = await api<{
        devices: { web: number; iphone: number };
      }>("/api/push/test", { method: "POST" });
      const total = devices.web + devices.iphone;
      setNote(
        total ? tx("pushTest.sent", { n: total }) : tx("pushTest.noDevice"),
      );
      if (total) {
        setReport(null);
        setChecking(true);
        // الإشعار يُرسل بعد 10 ثوانٍ؛ تُقرأ نتيجته بعدها.
        setTimeout(async () => {
          try {
            const [me, d] = await Promise.all([
              deviceTail().catch(() => ""),
              api<{ devices: Report[] }>("/api/push/test"),
            ]);
            setReport({ me, devices: d.devices });
          } catch {
            // تُعاد عند الضغط مرة أخرى.
          } finally {
            setChecking(false);
          }
        }, 14_000);
      }
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={css.device}
      aria-labelledby="device-push-title"
      data-testid="device-push"
    >
      <h2 id="device-push-title">{txb("pushTest.heading")}</h2>
      <p>{tx(`pushTest.state.${state}`)}</p>
      <div className={css.deviceActions}>
        {(state === "off" || state === "denied") && (
          <button
            type="button"
            className="button small"
            disabled={busy}
            onClick={enable}
          >
            {txb("pushTest.enable")}
          </button>
        )}
        <button
          type="button"
          className="button small light"
          disabled={busy}
          onClick={test}
        >
          {txb("pushTest.send")}
        </button>
        {state === "on" && (
          <button
            type="button"
            className="button small light"
            disabled={busy}
            onClick={relink}
          >
            {txb("pushTest.relink")}
          </button>
        )}
      </div>
      {note && (
        <p role="status" className={css.deviceNote}>
          {note}
        </p>
      )}
      {checking && <p className={css.deviceNote}>{tx("pushTest.checking")}</p>}
      {report && (
        <ul className={css.deviceReport} data-testid="device-push-report">
          {report.devices.map((d, i) => {
            const service = serviceName(d.service);
            const ok =
              d.lastStatus !== null &&
              d.lastStatus >= 200 &&
              d.lastStatus < 300;
            return (
              <li key={`${d.kind}-${d.tail}-${i}`} data-ok={ok}>
                <strong>
                  {d.kind === "iphone"
                    ? tx("pushTest.deviceIphone")
                    : report.me && d.tail === report.me
                      ? tx("pushTest.deviceThis")
                      : tx("pushTest.deviceOther", { service })}
                </strong>{" "}
                {d.lastAttemptAt === null
                  ? tx("pushTest.resultNone")
                  : ok
                    ? tx("pushTest.resultOk", { service })
                    : tx("pushTest.resultFail", {
                        service,
                        status: d.lastStatus ?? 0,
                        error: d.lastError ?? "",
                      })}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
