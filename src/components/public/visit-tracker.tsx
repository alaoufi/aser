"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * «مصادر الزوار والمناطق» (9.18.4.8): جلسة لكل زيارة، تُعرف بمعرّف عشوائي في الجلسة وتنتهي بعد 30 دقيقة
 * بلا نشاط. تُرسل مرة عند البدء (المصدر من رابط الإعلان والمرجع)، ومع كل صفحة، ونبضة تفاعل كل 20 ثانية
 * والصفحة ظاهرة، وعند الإخفاء. لا شيء يُرسل عن المحتوى المكتوب: عدد اللمسات والثواني فقط.
 */
const KEY = "jdatna:visit";
const IDLE_MS = 30 * 60_000;
const CLICK_IDS = [
  "ttclid",
  "sccid",
  "ScCid",
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "twclid",
];

type State = { id: string; at: number; active: number; interactions: number };
let state: State | null = null;
let started = false;

function load(): State | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as State | null;
    return s && Date.now() - s.at < IDLE_MS ? s : null;
  } catch {
    return null;
  }
}
function save() {
  if (!state) return;
  state.at = Date.now();
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
}
function send(body: Record<string, unknown>, beacon = false) {
  const data = JSON.stringify(body);
  try {
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/visits/session",
        new Blob([data], { type: "application/json" }),
      );
      return;
    }
    fetch("/api/visits/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: data,
      keepalive: true,
    })
      .then((r) => r.body?.cancel())
      .catch(() => {});
  } catch {}
}
const engagement = () => ({
  active: Math.round(state?.active ?? 0),
  interactions: state?.interactions ?? 0,
});

/** خطوة في رحلة التسجيل (من نموذج الحساب الجديد). */
export function trackVisitStep(
  step: "signup_opened" | "otp_requested" | "otp_failed" | "registered",
  error?: string,
) {
  if (!state) return;
  send({
    id: state.id,
    kind: "step",
    step,
    ...(error ? { error: error.slice(0, 300) } : {}),
    ...engagement(),
  });
}

function start(path: string) {
  const existing = load();
  if (existing) {
    state = existing;
    send({ id: state.id, kind: "page", path, ...engagement() });
    save();
    return;
  }
  const params = new URLSearchParams(window.location.search);
  state = {
    id: crypto.randomUUID(),
    at: Date.now(),
    active: 0,
    interactions: 0,
  };
  save();
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true;
  send({
    id: state.id,
    kind: "start",
    path,
    referrer: document.referrer.slice(0, 1000) || undefined,
    utmSource: params.get("utm_source")?.slice(0, 100) || undefined,
    utmMedium: params.get("utm_medium")?.slice(0, 100) || undefined,
    utmCampaign: params.get("utm_campaign")?.slice(0, 100) || undefined,
    clickIds: CLICK_IDS.filter((k) => params.has(k)),
    appSource:
      standalone || ["app", "ios"].includes(params.get("source") ?? ""),
    webdriver: navigator.webdriver === true,
  });
}

export function VisitTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!started) {
      started = true;
      start(path);
    } else if (state) {
      send({ id: state.id, kind: "page", path, ...engagement() });
      save();
    }
  }, [path]);
  useEffect(() => {
    let last = Date.now();
    // الثواني تُحسب والصفحة ظاهرة فقط.
    const tick = setInterval(() => {
      const now = Date.now();
      if (state && document.visibilityState === "visible")
        state.active += Math.min((now - last) / 1000, 5);
      last = now;
    }, 1000);
    const beat = setInterval(() => {
      if (state && document.visibilityState === "visible") {
        send({ id: state.id, kind: "beat", ...engagement() });
        save();
      }
    }, 20_000);
    // لمسة أو نقرة أو مفتاح أو تمرير: تفاعل (التمرير مرة كل ثانيتين على الأكثر).
    let scrolled = 0;
    const touch = () => {
      if (!state) return;
      state.interactions++;
      if (state.interactions === 1)
        send({ id: state.id, kind: "beat", ...engagement() });
    };
    const scroll = () => {
      const now = Date.now();
      if (now - scrolled > 2000) {
        scrolled = now;
        touch();
      }
    };
    const hide = () => {
      if (state && document.visibilityState === "hidden") {
        send({ id: state.id, kind: "beat", ...engagement() }, true);
        save();
      }
    };
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    window.addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(tick);
      clearInterval(beat);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, []);
  return null;
}
