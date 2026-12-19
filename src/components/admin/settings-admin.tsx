"use client";
import { askConfirm } from "@/components/public/confirm-host";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import type { SettingTab } from "@/lib/admin-settings";
import type { SmsConfig } from "@/lib/sms-providers";
import css from "./settings-admin.module.css";

/**
 * «الإعدادات» بتبويبات (قرار المالك 2026-12-01): «عام» يجمع روابط صفحات الإعدادات القائمة، وبقية
 * التبويبات قيم كانت مثبتة في الكود. كل قيمة تُحفظ وحدها بزرها، وتعود القيمة الافتراضية بزر «الأصل».
 */
type Setting = {
  key: string;
  tab: SettingTab;
  label: string;
  help: string;
  unit?: string;
  type: "int" | "bool";
  min?: number;
  max?: number;
  choices?: number[];
  default: number | boolean;
};
type Data = {
  tabs: { id: SettingTab; label: string }[];
  links: { to: string; label: string; help: string }[];
  settings: Setting[];
  values: Record<string, number | boolean>;
};

const TAB_KEY = "jdatna:settings-tab";
type Tab = SettingTab | "sms";
type Sms = {
  source: "panel" | "server";
  providers: { id: string; label: string; preset: SmsConfig }[];
  config: SmsConfig;
  tokenHint: string;
  /** المفتاح يُترك فارغًا لاستعمال مفتاح الخادم (تقنيات). */
  serverKey?: boolean;
};

type Outage = {
  id: string;
  provider: string;
  startedAt: string;
  endedAt: string | null;
  detectedBy: "send" | "check";
  reason: string;
  failures: number;
  minutes: number;
};
type Health = {
  health: {
    ok: boolean | null;
    at: string | null;
    lastOkAt: string | null;
    reason: string;
  };
  outages: Outage[];
  month: { count: number; minutes: number };
};
const when = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Riyadh",
      }).format(new Date(at))
    : "—";
const span = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)} ساعة ${m % 60} دقيقة` : `${m} دقيقة`;

/**
 * مؤشر الربط مع مقدّم الرسائل، وجدول الانقطاعات بمدتها لمحاسبته (قرار المالك 2026-12-01). الفحص بلا رسالة،
 * والتوقف والعودة يصلان إشعارًا لكل أعضاء الإدارة. الجدول يُنزَّل CSV.
 */
function SmsHealthCard({ onError }: { onError: (t: string) => void }) {
  const [h, setH] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Health>("/api/admin/sms/health")
      .then(setH)
      .catch(() => setH(null));
  }, []);
  async function check() {
    setBusy(true);
    onError("");
    try {
      setH(
        await api<Health>("/api/admin/sms/health", {
          method: "POST",
          saved: false,
        }),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function csv() {
    if (!h) return;
    const rows = [
      [
        "المزوّد",
        "بداية الانقطاع",
        "نهايته",
        "المدة بالدقائق",
        "رُصد من",
        "السبب",
      ],
      ...h.outages.map((o) => [
        o.provider,
        when(o.startedAt),
        o.endedAt ? when(o.endedAt) : "قائم",
        String(o.minutes),
        o.detectedBy === "check" ? "الفحص الدوري" : "الإرسال",
        o.reason,
      ]),
    ];
    const text = rows
      .map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }),
    );
    // اسم لاتيني: بعض المتصفحات تتجاهل الاسم العربي للملف المنزَّل.
    a.download = `sms-outages-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    // يُحرَّر الرابط بعد أن يبدأ المتصفح التنزيل باسمه.
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const state = h?.health.ok;
  return (
    <section className={css.health} aria-labelledby="sms-health-title">
      <div className={css.healthHead}>
        <span
          className={css.dot}
          data-state={
            state === true ? "ok" : state === false ? "down" : "unknown"
          }
          aria-hidden="true"
        />
        <span className={css.text}>
          <strong id="sms-health-title">
            {state === true
              ? "الربط مع مقدّم الخدمة يعمل"
              : state === false
                ? "الربط مع مقدّم الخدمة متوقف"
                : "لم يُفحص الربط بعد"}
          </strong>
          <span className={css.help}>
            آخر فحص: {when(h?.health.at ?? null)}
            {state === false && h?.health.reason ? ` · ${h.health.reason}` : ""}
            {state === false && h?.health.lastOkAt
              ? ` · آخر نجاح ${when(h.health.lastOkAt)}`
              : ""}
          </span>
        </span>
        <button
          type="button"
          className={forms.buttonSecondary}
          disabled={busy}
          onClick={check}
        >
          {busy ? "جارٍ الفحص…" : "افحص الربط الآن"}
        </button>
      </div>
      <p className={css.help}>
        يُفحص كل 15 دقيقة بلا إرسال رسالة، ويُرصد من كل إرسال. عند التوقف
        والعودة يصل إشعار لكل أعضاء الإدارة.
        {h &&
          ` هذا الشهر: ${h.month.count} انقطاع، مجموعها ${span(h.month.minutes)}.`}
      </p>
      {h && h.outages.length > 0 && (
        <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <caption className="sr-only">جدول انقطاع الخدمة</caption>
              <thead>
                <tr>
                  <th>البداية</th>
                  <th>النهاية</th>
                  <th>المدة</th>
                  <th>المزوّد</th>
                  <th>السبب</th>
                </tr>
              </thead>
              <tbody>
                {h.outages.map((o) => (
                  <tr key={o.id}>
                    <td>{when(o.startedAt)}</td>
                    <td>{o.endedAt ? when(o.endedAt) : "قائم الآن"}</td>
                    <td>{span(o.minutes)}</td>
                    <td>{o.provider}</td>
                    <td>{o.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className={forms.buttonSecondary} onClick={csv}>
            تنزيل الجدول (CSV)
          </button>
        </>
      )}
    </section>
  );
}

/**
 * «الرسائل النصية» (قرار المالك 2026-12-01): المزوّد وكل تجهيزاته من اللوحة بلا تدخل برمجي. قوالب جاهزة
 * (تقنيات، يونيفونك، مسجات) و«مخصص»، و«تجهيزات متقدمة» لرابط الواجهة وطريقة المفتاح وأسماء الحقول.
 * المفتاح لا يُعرض بعد حفظه (آخر 4 أحرف فقط). للمدير العام وحده: لا يظهر التبويب لغيره.
 */
function SmsTab({
  sms,
  setSms,
  onNote,
  onError,
}: {
  sms: Sms;
  setSms: (s: Sms) => void;
  onNote: (t: string) => void;
  onError: (t: string) => void;
}) {
  const [c, setC] = useState<SmsConfig>(sms.config);
  const [token, setToken] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof SmsConfig>(k: K, v: SmsConfig[K]) =>
    setC((x) => ({ ...x, [k]: v }));
  const label = (id: string) =>
    sms.providers.find((p) => p.id === id)?.label ?? id;
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    onError("");
    onNote("");
    try {
      await fn();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const text = (k: keyof SmsConfig, title: string, ltr = true) => (
    <label className={forms.field}>
      {title}
      <input
        value={String(c[k] ?? "")}
        dir={ltr ? "ltr" : undefined}
        onChange={(e) => set(k, e.target.value as never)}
      />
    </label>
  );
  return (
    <div className={css.list}>
      <SmsHealthCard onError={onError} />
      <p className={css.row}>
        <span className={css.text}>
          <strong>
            {sms.source === "panel"
              ? `يعمل الآن بحساب اللوحة: ${label(sms.config.provider)}`
              : "يعمل الآن بإعداد الخادم"}
          </strong>
          <span className={css.help}>
            {sms.source === "panel"
              ? `المرسل ${sms.config.sender || "—"}، و${
                  sms.tokenHint === "مفتاح الخادم"
                    ? "بمفتاح الخادم"
                    : `المفتاح ينتهي بـ ${sms.tokenHint || "—"}`
                }.`
              : "احفظ حساب الموقع هنا ليُستعمل بدلًا منه."}
          </span>
        </span>
      </p>
      <form
        className={css.smsForm}
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            setSms(
              await api<Sms>("/api/admin/sms", {
                method: "PUT",
                saved: "حُفظت إعدادات الرسائل النصية",
                body: JSON.stringify({
                  config: c,
                  ...(token.trim() ? { token: token.trim() } : {}),
                }),
              }),
            );
            setToken("");
            onNote("حُفظ حساب الرسائل، ويعمل خلال دقيقة. جرّبه برسالة تجربة.");
          });
        }}
      >
        <label className={forms.field}>
          مزوّد الخدمة
          <select
            value={c.provider}
            onChange={(e) => {
              const p = sms.providers.find((x) => x.id === e.target.value);
              // القالب يملأ التجهيزات، ويبقى اسم المرسل والمستخدم.
              if (p) setC({ ...p.preset, sender: c.sender, user: c.user });
            }}
          >
            {sms.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {text("sender", "اسم المرسل (كما اعتمده المزوّد)")}
        {text("user", "اسم المستخدم أو الحساب (إن طلبه المزوّد)")}
        <label className={forms.field}>
          مفتاح الواجهة (API)
          <input
            type="password"
            value={token}
            dir="ltr"
            autoComplete="off"
            placeholder={
              sms.tokenHint === "مفتاح الخادم"
                ? "يُستعمل مفتاح الخادم الحالي"
                : sms.tokenHint
                  ? `محفوظ، ينتهي بـ ${sms.tokenHint}`
                  : sms.serverKey && c.provider === "taqnyat"
                    ? "اتركه فارغًا لاستعمال مفتاح الخادم الحالي"
                    : "الصق المفتاح"
            }
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <details
          className={css.advanced}
          open={c.provider === "custom" || undefined}
        >
          <summary>تجهيزات متقدمة (من وثائق المزوّد)</summary>
          <div className={css.advancedGrid}>
            {text("url", "رابط الواجهة (API URL)")}
            <label className={forms.field}>
              طريقة إرسال المفتاح
              <select
                value={c.auth}
                onChange={(e) =>
                  set("auth", e.target.value as SmsConfig["auth"])
                }
              >
                <option value="bearer">ترويسة Authorization: Bearer</option>
                <option value="header">ترويسة باسم خاص</option>
                <option value="body">حقل داخل الطلب</option>
                <option value="none">بلا مفتاح</option>
              </select>
            </label>
            {(c.auth === "header" || c.auth === "body") &&
              text("authName", "اسم الترويسة أو الحقل الذي يحمل المفتاح")}
            <label className={forms.field}>
              صيغة الطلب
              <select
                value={c.format}
                onChange={(e) =>
                  set("format", e.target.value as SmsConfig["format"])
                }
              >
                <option value="json">JSON</option>
                <option value="form">نموذج (form-urlencoded)</option>
              </select>
            </label>
            {text("toField", "حقل رقم الجوال")}
            <label className={css.toggle}>
              <input
                type="checkbox"
                checked={c.toArray}
                onChange={(e) => set("toArray", e.target.checked)}
              />
              <span>الجوال داخل قائمة (مثل تقنيات)</span>
            </label>
            <label className={forms.field}>
              صيغة رقم الجوال
              <select
                value={c.phone}
                onChange={(e) =>
                  set("phone", e.target.value as SmsConfig["phone"])
                }
              >
                <option value="intl">966512345678</option>
                <option value="plus">+966512345678</option>
                <option value="local">0512345678</option>
              </select>
            </label>
            {text("messageField", "حقل نص الرسالة")}
            {text("senderField", "حقل اسم المرسل")}
            {text("userField", "حقل اسم المستخدم (إن وُجد)")}
            {text(
              "successField",
              "حقل النجاح في الرد (فارغ: يكفي نجاح الاتصال)",
            )}
            {text("successValues", "قيم النجاح (مفصولة بفواصل)")}
            <label className={forms.field}>
              حقول ثابتة إضافية (سطر لكل حقل: الاسم=القيمة)
              <textarea
                rows={3}
                dir="ltr"
                value={c.extra}
                onChange={(e) => set("extra", e.target.value)}
              />
            </label>
            {text(
              "healthUrl",
              "رابط فحص الربط بلا رسالة (مثل الرصيد، فارغ: من الإرسال فقط)",
            )}
            <label className={forms.field}>
              طريقة فحص الربط
              <select
                value={c.healthMethod}
                onChange={(e) =>
                  set(
                    "healthMethod",
                    e.target.value as SmsConfig["healthMethod"],
                  )
                }
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </label>
          </div>
        </details>
        <div className={css.edit}>
          <button type="submit" className={forms.button} disabled={busy}>
            حفظ الحساب
          </button>
          {sms.source === "panel" && (
            <button
              type="button"
              className={forms.buttonSecondary}
              disabled={busy}
              onClick={async () => {
                if (
                  !(await askConfirm(
                    "حذف حساب الرسائل النصية المحفوظ في اللوحة؟ يعود الموقع لإعدادات الخادم.",
                    { danger: true },
                  ))
                )
                  return;
                await run(async () => {
                  const s = await api<Sms>("/api/admin/sms", {
                    method: "DELETE",
                    saved: "حُذفت إعدادات الرسائل النصية",
                  });
                  setSms(s);
                  setC(s.config);
                  onNote("رجعت الرسائل إلى إعداد الخادم.");
                });
              }}
            >
              الرجوع لإعداد الخادم
            </button>
          )}
        </div>
      </form>
      <form
        className={css.smsForm}
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api("/api/admin/sms", {
              method: "POST",
              saved: "أُرسلت الرسالة التجريبية",
              body: JSON.stringify({ phone }),
            });
            onNote("أُرسلت رسالة التجربة. تأكد من وصولها.");
          });
        }}
      >
        <label className={forms.field}>
          جرّب الإرسال إلى جوال
          <input
            value={phone}
            inputMode="tel"
            dir="ltr"
            placeholder="05xxxxxxxx"
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </label>
        <div className={css.edit}>
          <button
            type="submit"
            className={forms.buttonSecondary}
            disabled={busy}
          >
            أرسل رسالة تجربة
          </button>
        </div>
      </form>
    </div>
  );
}

function Row({
  s,
  value,
  onSave,
}: {
  s: Setting;
  value: number | boolean;
  onSave: (v: number | boolean) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(String(value));
  const [on, setOn] = useState(Boolean(value));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDraft(String(value));
    setOn(Boolean(value));
  }, [value]);
  const id = `setting-${s.key}`;
  async function save(v: number | boolean) {
    setBusy(true);
    const ok = await onSave(v);
    setBusy(false);
    return ok;
  }
  if (s.type === "bool")
    return (
      <li className={css.row}>
        <label className={css.toggle} htmlFor={id}>
          <input
            id={id}
            type="checkbox"
            checked={on}
            disabled={busy}
            onChange={(e) => {
              // يتغير فورًا، ويعود كما كان إن تعذر الحفظ.
              const next = e.target.checked;
              setOn(next);
              save(next).then((ok) => ok || setOn(!next));
            }}
          />
          <span>
            <strong>{s.label}</strong>
            <span className={css.help}>{s.help}</span>
          </span>
        </label>
      </li>
    );
  // قيم ثابتة: قائمة منسدلة يُحفظ اختيارها مباشرة، بلا كتابة.
  if (s.choices)
    return (
      <li className={css.row}>
        <label htmlFor={id} className={css.text}>
          <strong>{s.label}</strong>
          <span className={css.help}>
            {s.help} (الأصل {String(s.default)})
          </span>
        </label>
        <div className={css.edit}>
          <select
            id={id}
            value={String(value)}
            disabled={busy}
            onChange={(e) => save(Number(e.target.value))}
          >
            {s.choices.map((c) => (
              <option key={c} value={c}>
                {c} {s.unit}
              </option>
            ))}
          </select>
        </div>
      </li>
    );
  const n = Number(draft);
  const valid =
    draft.trim() !== "" &&
    Number.isInteger(n) &&
    n >= (s.min ?? 0) &&
    n <= (s.max ?? Number.MAX_SAFE_INTEGER);
  return (
    <li className={css.row}>
      <label htmlFor={id} className={css.text}>
        <strong>{s.label}</strong>
        <span className={css.help}>
          {s.help} (من {s.min} إلى {s.max}، الأصل {String(s.default)})
        </span>
      </label>
      <form
        className={css.edit}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save(n);
        }}
      >
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={s.min}
          max={s.max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {s.unit && <span className={css.unit}>{s.unit}</span>}
        <button
          type="submit"
          className={forms.button}
          disabled={busy || !valid || n === value}
        >
          حفظ
        </button>
        {value !== s.default && (
          <button
            type="button"
            className={forms.buttonSecondary}
            disabled={busy}
            onClick={() => save(s.default)}
          >
            الأصل
          </button>
        )}
      </form>
    </li>
  );
}

export function SettingsAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("general");
  const [sms, setSms] = useState<Sms | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY) as Tab | null;
      if (saved) setTab(saved);
    } catch {
      // بلا تخزين: يبدأ من «عام».
    }
    // حساب الرسائل للمدير العام وحده: غيره يُرفض فلا يظهر التبويب.
    api<Sms>("/api/admin/sms")
      .then(setSms)
      .catch(() => setSms(null));
    api<Data>("/api/admin/site-settings")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);

  function choose(t: Tab) {
    setTab(t);
    setNote("");
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      // لا شيء.
    }
  }
  async function save(key: string, value: number | boolean) {
    setError("");
    setNote("");
    try {
      setData(
        await api<Data>("/api/admin/site-settings", {
          method: "PUT",
          saved: "حُفظت الإعدادات",
          body: JSON.stringify({ key, value }),
        }),
      );
      setNote("حُفظ الإعداد، ويعمل خلال دقيقة.");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    ...(data?.tabs ?? []),
    ...(sms ? [{ id: "sms" as const, label: "الرسائل النصية" }] : []),
  ];
  return (
    <section className={css.page} aria-labelledby="settings-title">
      <h1 id="settings-title" className="sr-only">
        الإعدادات
      </h1>
      <div className={css.tabs} role="tablist" aria-label="أقسام الإعدادات">
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="settings-panel"
            className={css.tab}
            onClick={() => choose(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {note && (
        <p role="status" className={forms.notice}>
          {note}
        </p>
      )}
      {!data && !error && <p role="status">جارٍ تحميل الإعدادات…</p>}
      {data && (
        <div
          id="settings-panel"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          className={css.panel}
        >
          {tab === "sms" && sms ? (
            <>
              <ul className={css.list}>
                {data.settings
                  .filter((s) => s.tab === "sms")
                  .map((s) => (
                    <Row
                      key={s.key}
                      s={s}
                      value={data.values[s.key]}
                      onSave={(v) => save(s.key, v)}
                    />
                  ))}
              </ul>
              <SmsTab
                sms={sms}
                setSms={setSms}
                onNote={setNote}
                onError={setError}
              />
            </>
          ) : tab === "general" ? (
            <>
              <ul className={css.links}>
                {data.links.map((l) => (
                  <li key={l.to}>
                    <Link href={l.to} className={css.link}>
                      <strong>{l.label}</strong>
                      <span className={css.help}>{l.help}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {/* مفاتيح «عام» تحت الروابط، مثل سطر السجل التجاري (2026-12-13). */}
              <ul className={css.list}>
                {data.settings
                  .filter((s) => s.tab === "general")
                  .map((s) => (
                    <Row
                      key={s.key}
                      s={s}
                      value={data.values[s.key]}
                      onSave={(v) => save(s.key, v)}
                    />
                  ))}
              </ul>
            </>
          ) : (
            <ul className={css.list}>
              {data.settings
                .filter((s) => s.tab === tab)
                .map((s) => (
                  <Row
                    key={s.key}
                    s={s}
                    value={data.values[s.key]}
                    onSave={(v) => save(s.key, v)}
                  />
                ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
