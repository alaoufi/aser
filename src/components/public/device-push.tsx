"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import {
  type DevicePush,
  devicePushState,
  enableDevicePush,
} from "./push-setup";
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
      const on = await enableDevicePush();
      setState(on ? "on" : await devicePushState());
      if (!on) setNote(tx("pushTest.notAllowed"));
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
      </div>
      {note && (
        <p role="status" className={css.deviceNote}>
          {note}
        </p>
      )}
    </section>
  );
}
