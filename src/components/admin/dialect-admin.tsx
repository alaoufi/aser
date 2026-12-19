"use client";
import { useEffect, useMemo, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import css from "./dialect-admin.module.css";

/**
 * «كلمات اللهجة» لـ«التفاهم»: الكلمات التي كتبها العملاء في البحث ولم يفهمها الموقع، الأكثر تكرارًا
 * أولًا. لكل كلمة قائمة «تعني»: أكلة من الدليل، أو قسم، أو «كلمة عامة» تُتجاهل، أو «محظورة».
 * والإضافة اليدوية لكلمة يعرفها المدير قبل أن يكتبها أحد.
 */
type Status = "learning" | "approved" | "ignored" | "blocked";
type Row = {
  word: string;
  status: Status;
  kind: "dish" | "category" | null;
  target: string | null;
  hits: number;
  lastSeenAt: string | null;
};
type Option = { id: string; name: string };
type Data = { rows: Row[]; dishes: Option[]; categories: Option[] };

const STATUS: Record<Status, string> = {
  learning: "لم تُحدَّد",
  approved: "مفهومة",
  ignored: "كلمة عامة",
  blocked: "محظورة",
};
const FILTERS: [Status | "all", string][] = [
  ["learning", "لم يفهمها الموقع"],
  ["approved", "مفهومة"],
  ["ignored", "عامة"],
  ["blocked", "محظورة"],
  ["all", "الكل"],
];

const selectValue = (r: Pick<Row, "status" | "kind" | "target">) =>
  r.status === "approved" ? `${r.kind}:${r.target}` : r.status;
function bodyOf(word: string, value: string) {
  const [kind, ...rest] = value.split(":");
  return kind === "dish" || kind === "category"
    ? { word, status: "approved", kind, target: rest.join(":") }
    : { word, status: value };
}

function Meaning({
  value,
  data,
  label,
  onChange,
  disabled,
}: {
  value: string;
  data: Data;
  label: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="learning">تعني… (لم تُحدَّد)</option>
      <optgroup label="أكلة من الدليل">
        {data.dishes.map((d) => (
          <option key={d.id} value={`dish:${d.id}`}>
            {d.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="قسم">
        {data.categories.map((c) => (
          <option key={c.id} value={`category:${c.id}`}>
            {c.name}
          </option>
        ))}
      </optgroup>
      <option value="ignored">كلمة عامة (تُتجاهل في البحث)</option>
      <option value="blocked">محظورة (تختفي ولا تُعدّ)</option>
    </select>
  );
}

export function DialectAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Status | "all">("learning");
  const [q, setQ] = useState("");
  const [word, setWord] = useState("");
  const [meaning, setMeaning] = useState("learning");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = () =>
    api<Data>("/api/admin/dialect")
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    load();
  }, []);

  async function save(w: string, value: string) {
    setBusy(w);
    setError("");
    setNote("");
    try {
      const row = await api<Row>("/api/admin/dialect", {
        method: "PUT",
        saved: "حُفظت الكلمة",
        body: JSON.stringify(bodyOf(w, value)),
      });
      setData((d) =>
        d
          ? {
              ...d,
              rows: d.rows.some((r) => r.word === row.word)
                ? d.rows.map((r) => (r.word === row.word ? row : r))
                : [row, ...d.rows],
            }
          : d,
      );
      setNote(`حُفظت «${row.word}»: ${STATUS[row.status]}.`);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  }

  const rows = useMemo(
    () =>
      (data?.rows ?? []).filter(
        (r) =>
          (filter === "all" || r.status === filter) &&
          (!q.trim() || r.word.includes(q.trim())),
      ),
    [data, filter, q],
  );
  const nameOf = (r: Row) =>
    r.status !== "approved" || !data
      ? ""
      : ((r.kind === "dish" ? data.dishes : data.categories).find(
          (o) => o.id === r.target,
        )?.name ?? r.target);
  const count = (f: Status | "all") =>
    (data?.rows ?? []).filter((r) => f === "all" || r.status === f).length;

  return (
    <section className={css.page} aria-labelledby="dialect-title">
      <h1 id="dialect-title" className="sr-only">
        كلمات اللهجة
      </h1>
      <p className={css.help}>
        حين يكتب العميل طلبه في البحث بكلامه، يفهم «التفاهم» الأكلات والأقسام
        والأماكن. وما لم يفهمه من كلمات يُحفظ هنا جذرًا وعددًا فقط، بلا النص ولا
        صاحبه، والأكثر تكرارًا أولًا. اختر لكل كلمة معناها: أكلة من الدليل أو
        قسم، فيبحث الموقع عنها بها، أو «كلمة عامة» فيتجاهلها، أو «محظورة» فتختفي
        ولا تُعدّ.
      </p>
      <form
        className={css.add}
        onSubmit={async (e) => {
          e.preventDefault();
          if (word.trim() && (await save(word.trim(), meaning))) {
            setWord("");
            setMeaning("learning");
          }
        }}
      >
        <label className={forms.field}>
          أضف كلمة
          <input
            value={word}
            maxLength={40}
            placeholder="مثل: مطازيز"
            onChange={(e) => setWord(e.target.value)}
          />
        </label>
        {data && (
          <div className={forms.field}>
            <span aria-hidden="true">معناها</span>
            <Meaning
              value={meaning}
              data={data}
              label="معنى الكلمة الجديدة"
              onChange={setMeaning}
            />
          </div>
        )}
        <button
          type="submit"
          className={forms.button}
          disabled={!word.trim() || meaning === "learning" || Boolean(busy)}
        >
          إضافة
        </button>
      </form>
      <div className={css.filters}>
        <div className={css.tabs} role="group" aria-label="عرض">
          {FILTERS.map(([f, label]) => (
            <button
              key={f}
              type="button"
              className={css.tab}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {label} ({count(f)})
            </button>
          ))}
        </div>
        <label className={forms.field}>
          ابحث عن كلمة
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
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
      {!data && !error && <p role="status">جارٍ تحميل الكلمات…</p>}
      {data && rows.length === 0 && (
        <p className={forms.notice}>لا كلمات هنا بعد.</p>
      )}
      {data && rows.length > 0 && (
        <ul className={css.list} aria-label="الكلمات">
          {rows.map((r) => (
            <li key={r.word} className={css.row}>
              <span>
                <span className={css.word}>{r.word}</span>
                <span className={css.meta}>
                  {r.hits ? `بُحث بها ${r.hits} مرة` : "أضافتها الإدارة"}
                  {nameOf(r) && ` · تعني: ${nameOf(r)}`}
                </span>
              </span>
              <Meaning
                value={selectValue(r)}
                data={data}
                label={`معنى «${r.word}»`}
                disabled={busy === r.word}
                onChange={(v) => save(r.word, v)}
              />
              <span className={css.chip} data-status={r.status}>
                {STATUS[r.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
