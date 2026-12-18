"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import { insideApp } from "./store-badges";

/**
 * دعوة تثبيت أكلات جدتنا من المتصفح (طلب المالك 2026-12-18: «اهتم بنشر التطبيقات والموقع على المتصفحات»):
 * - أندرويد: تطبيق Google Play إن كان ظاهرًا، وإلا تثبيت الموقع تطبيقًا من المتصفح.
 * - آيفون وآيباد: تطبيق App Store إن كان ظاهرًا، وإلا شرح «مشاركة ← إضافة إلى الشاشة الرئيسية».
 * - الكمبيوتر (كروم وإيدج): تثبيت الموقع تطبيقًا حين يعرضه المتصفح.
 * لا تظهر داخل التطبيقين ولا في الموقع المثبّت ولا في الإدارة، وتظهر بعد قليل من التصفح لا فور الدخول.
 * «لاحقًا» يخفيها أسبوعين على هذا الجهاز.
 */
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const LATER = "jdatna:install-later";
const DELAY_MS = 25_000;
const TEST_NOW = "jdatna:install-now";
type Mode = "play" | "appstore" | "native" | "ios";

function postponed() {
  try {
    return Number(localStorage.getItem(LATER) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

export function InstallPrompt({
  appStore,
  playStore,
}: {
  appStore: string | null;
  playStore: string | null;
}) {
  const { txb } = useTx();
  const pathname = usePathname();
  const [mode, setMode] = useState<Mode | null>(null);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [due, setDue] = useState(false);

  useEffect(() => {
    // المتصفح الآلي (الاختبارات) لا يرى البطاقة إلا إن طلبها الاختبار، حتى لا تغطي ما يضغطه.
    let now = false;
    try {
      now = localStorage.getItem(TEST_NOW) === "1";
    } catch {}
    if (insideApp() || postponed() || (navigator.webdriver && !now)) return;
    const ua = navigator.userAgent;
    const ios =
      /iPhone|iPad|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    if (ios) setMode(appStore ? "appstore" : "ios");
    else if (android && playStore) setMode("play");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setMode((m) => m ?? "native");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const t = window.setTimeout(() => setDue(true), now ? 0 : DELAY_MS);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(t);
    };
  }, [appStore, playStore]);

  function later() {
    try {
      localStorage.setItem(
        LATER,
        String(Date.now() + 14 * 24 * 60 * 60 * 1000),
      );
    } catch {}
    setMode(null);
  }
  async function install() {
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    setEvent(null);
    if (outcome === "accepted") setMode(null);
    else later();
  }

  const admin = pathname?.startsWith("/admin");
  if (!mode || !due || admin) return null;
  if (mode === "native" && !event) return null;
  return (
    <aside
      className="install-prompt"
      aria-labelledby="install-prompt-title"
      data-mode={mode}
    >
      <img
        src="/brand/app-icon-192.png"
        alt=""
        width={44}
        height={44}
        className="install-prompt-icon"
      />
      <div className="install-prompt-text">
        <strong id="install-prompt-title">{txb("app.install.title")}</strong>
        <span>
          {mode === "ios"
            ? txb("app.install.iosSteps")
            : txb("app.install.hint")}
        </span>
      </div>
      <div className="install-prompt-actions">
        {mode === "play" && playStore && (
          <a
            className="button"
            href={playStore}
            target="_blank"
            rel="noopener noreferrer"
          >
            {txb("app.install.play")}
          </a>
        )}
        {mode === "appstore" && appStore && (
          <a
            className="button"
            href={appStore}
            target="_blank"
            rel="noopener noreferrer"
          >
            {txb("app.install.appStore")}
          </a>
        )}
        {mode === "native" && (
          <button type="button" className="button" onClick={install}>
            {txb("app.install.button")}
          </button>
        )}
        <button type="button" className="button light" onClick={later}>
          {txb("app.install.later")}
        </button>
      </div>
    </aside>
  );
}
