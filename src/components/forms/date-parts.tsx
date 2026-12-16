"use client";
import { useEffect, useRef, useState } from "react";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import s from "./account.module.css";

const MONTHS: SiteTextKey[] = [
  "x.subs.date.month1",
  "x.subs.date.month2",
  "x.subs.date.month3",
  "x.subs.date.month4",
  "x.subs.date.month5",
  "x.subs.date.month6",
  "x.subs.date.month7",
  "x.subs.date.month8",
  "x.subs.date.month9",
  "x.subs.date.month10",
  "x.subs.date.month11",
  "x.subs.date.month12",
];
const pad = (n: number) => String(n).padStart(2, "0");

/** تاريخ صالح بصيغة YYYY-MM-DD (لا 31 فبراير مثلًا)، أو "" إن لم يكتمل أو لم يصح. */
export function joinDateParts(day: string, month: string, year: string) {
  if (!day || !month || !year) return "";
  const d = Number(day),
    m = Number(month),
    y = Number(year);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  )
    return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * تاريخ بثلاث قوائم: يوم … شهر … سنة (طلب المالك 2026-11-29 لتاريخ انتهاء الرخصة).
 * القيمة المجمّعة YYYY-MM-DD في حقل مخفي باسم `name` لنماذج FormData، وفي `onChange` لغيرها.
 */
export function DateParts({
  name,
  label,
  defaultValue,
  required,
  onChange,
  fromYear,
  toYear,
  min,
}: {
  name?: string;
  label: string;
  defaultValue?: string | null;
  required?: boolean;
  onChange?: (value: string) => void;
  fromYear: number;
  toYear: number;
  /** أقل تاريخ مقبول YYYY-MM-DD: ما قبله يمنع الإرسال برسالة (تاريخ بداية الطلب، 2026-12-13). */
  min?: string;
}) {
  const { tx, txb } = useTx();
  const [initY, initM, initD] = (defaultValue ?? "").slice(0, 10).split("-");
  const [day, setDay] = useState(initD ? String(Number(initD)) : "");
  const [month, setMonth] = useState(initM ? String(Number(initM)) : "");
  const [year, setYear] = useState(initY ?? "");
  const value = joinDateParts(day, month, year);
  const partial = Boolean(day || month || year) && !value;
  const early = Boolean(min && value && value < min);
  const daySelect = useRef<HTMLSelectElement>(null);
  // تاريخ قبل المسموح: يمنع المتصفح الإرسال ويعرض السبب.
  useEffect(() => {
    daySelect.current?.setCustomValidity(early ? tx("date.tooEarly") : "");
  }, [early, tx]);
  useEffect(() => {
    onChange?.(value);
  }, [value]);
  const years: number[] = [];
  for (
    let y = Math.min(fromYear, Number(initY) || fromYear);
    y <= Math.max(toYear, Number(initY) || toYear);
    y++
  )
    years.push(y);
  return (
    <fieldset className={s.dateParts} aria-label={label}>
      <legend>{label}</legend>
      <div>
        <select
          ref={daySelect}
          aria-label={tx("date.day")}
          value={day}
          required={required}
          data-label={`${label}: ${tx("date.day")}`}
          onChange={(e) => setDay(e.target.value)}
        >
          <option value="">{tx("date.day")}</option>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("date.month")}
          value={month}
          required={required}
          data-label={`${label}: ${tx("date.month")}`}
          onChange={(e) => setMonth(e.target.value)}
        >
          <option value="">{tx("date.month")}</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {i + 1} - {txb(m)}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("date.year")}
          value={year}
          required={required}
          data-label={`${label}: ${tx("date.year")}`}
          onChange={(e) => setYear(e.target.value)}
        >
          <option value="">{tx("date.year")}</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      {name && <input type="hidden" name={name} value={value} />}
      {partial && day && month && year && (
        <small role="alert">{tx("date.invalid")}</small>
      )}
      {early && <small role="alert">{tx("date.tooEarly")}</small>}
    </fieldset>
  );
}
