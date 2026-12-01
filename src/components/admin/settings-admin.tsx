"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import type { SettingTab } from "@/lib/admin-settings";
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
  default: number | boolean;
};
type Data = {
  tabs: { id: SettingTab; label: string }[];
  links: { to: string; label: string; help: string }[];
  settings: Setting[];
  values: Record<string, number | boolean>;
};

const TAB_KEY = "jdatna:settings-tab";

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
  const [tab, setTab] = useState<SettingTab>("general");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY) as SettingTab | null;
      if (saved) setTab(saved);
    } catch {
      // بلا تخزين: يبدأ من «عام».
    }
    api<Data>("/api/admin/site-settings")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);

  function choose(t: SettingTab) {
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

  const tabs = data?.tabs ?? [];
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
          {tab === "general" ? (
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
