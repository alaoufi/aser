"use client";
import { useEffect, useRef } from "react";
import s from "./account.module.css";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";

/** labelKey وreasonKey: مفتاحا النص في «نصوص الموقع» إن كان من نصوصنا؛ label وreason النص الأصلي. */
export type FormIssue = {
  label: string;
  reason: string;
  target?: string;
  labelKey?: SiteTextKey;
  reasonKey?: SiteTextKey;
  reasonVars?: Record<string, string | number>;
};
type Reason = Pick<FormIssue, "reason" | "reasonKey" | "reasonVars">;
type Label = Pick<FormIssue, "label" | "labelKey">;

/** اسم الحقل كما يراه المستخدم: من عنوانه، لا من اسمه البرمجي. */
function fieldLabel(el: HTMLElement): Label {
  const explicit =
    el.getAttribute("data-label") || el.getAttribute("aria-label");
  if (explicit) return { label: explicit.trim() };
  const label = (el as HTMLInputElement).labels?.[0];
  if (label) {
    // نص العنوان فقط: دون الحقول وخياراتها والتلميحات الصغيرة داخل الوسم.
    const copy = label.cloneNode(true) as HTMLElement;
    for (const n of Array.from(
      copy.querySelectorAll("select,input,textarea,small,option,button"),
    ))
      n.remove();
    const text = (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) return { label: text };
  }
  const fieldset = el.closest("fieldset")?.querySelector("legend");
  const legend = fieldset?.textContent?.trim();
  return legend !== undefined
    ? { label: legend }
    : { label: "حقل", labelKey: "x.account.issues.field" };
}

function reasonOf(el: HTMLInputElement): Reason {
  const v = el.validity;
  // سبب مخصص للحقل (مثل خانة التعهد: «يلزم الإقرار»).
  if (el.dataset.reason) return { reason: el.dataset.reason };
  if (v.valueMissing)
    return el.type === "checkbox" || el.type === "radio"
      ? {
          reason: "اختر واحدًا على الأقل",
          reasonKey: "x.account.issues.chooseOne",
        }
      : el.tagName === "SELECT"
        ? { reason: "لم يُختر بعد", reasonKey: "x.account.issues.notChosen" }
        : { reason: "مطلوب", reasonKey: "x.account.issues.required" };
  if (v.tooShort)
    return {
      reason: `قصير؛ ${el.minLength} أحرف على الأقل`,
      reasonKey: "x.account.issues.tooShort",
      reasonVars: { n: el.minLength },
    };
  if (v.patternMismatch)
    return el.maxLength > 0 && el.minLength === el.maxLength
      ? {
          reason: `يجب أن يكون ${el.maxLength} أرقام`,
          reasonKey: "x.account.issues.exactDigits",
          reasonVars: { n: el.maxLength },
        }
      : { reason: "الصيغة غير صحيحة", reasonKey: "x.account.issues.badFormat" };
  if (v.typeMismatch)
    return {
      reason: "الصيغة غير صحيحة",
      reasonKey: "x.account.issues.badFormat",
    };
  if (v.rangeUnderflow || v.rangeOverflow)
    return {
      reason: "خارج الحد المسموح",
      reasonKey: "x.account.issues.outOfRange",
    };
  return el.validationMessage
    ? { reason: el.validationMessage }
    : { reason: "غير مكتمل", reasonKey: "x.account.issues.incomplete" };
}

/** يجمع النواقص من النموذج كله (الحقول المطلوبة والصيغ)، بأسماء واضحة. */
export function collectIssues(form: HTMLFormElement): FormIssue[] {
  const seen = new Set<string>();
  const issues: FormIssue[] = [];
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!("validity" in el) || el.disabled || el.validity.valid) continue;
    const named = fieldLabel(el);
    const label = named.label;
    if (seen.has(label)) continue;
    seen.add(label);
    if (!el.id) el.id = "fi-" + Math.random().toString(36).slice(2, 9);
    el.setAttribute("aria-invalid", "true");
    el.addEventListener("input", () => el.removeAttribute("aria-invalid"), {
      once: true,
    });
    issues.push({ ...named, ...reasonOf(el), target: el.id });
  }
  return issues;
}

/** رسالة النواقص: قائمة واضحة، والضغط على أي بند ينقل إلى حقله. */
export function FormIssues({ issues }: { issues: FormIssue[] }) {
  const { txb } = useTx();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (issues.length) ref.current?.focus();
  }, [issues]);
  if (!issues.length) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" className={s.issues}>
      <strong>
        {issues.length === 1
          ? txb("x.account.issues.leftOne")
          : txb("x.account.issues.leftMany", { n: issues.length })}
      </strong>
      <ul>
        {issues.map((i) => (
          <li key={i.label}>
            {i.target ? (
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById(i.target!);
                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                  el?.focus({ preventScroll: true });
                }}
              >
                {i.labelKey ? txb(i.labelKey) : i.label}
              </button>
            ) : (
              <span>{i.labelKey ? txb(i.labelKey) : i.label}</span>
            )}
            : {i.reasonKey ? txb(i.reasonKey, i.reasonVars) : i.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}
