"use client";
import { useEffect } from "react";

/**
 * الأرقام لاتينية في كل الموقع والإدارة (قرار المالك 2026-11-29: «أي رقم من ٠ إلى ٩ يُبدَّل من 0 إلى 9»).
 * المنسّقات والنصوص الثابتة لاتينية أصلًا؛ وهذا يحوّل عند العرض ما بقي، كالذي يكتبه الأعضاء
 * (وصف منتج، رسالة، اسم)، دون تغيير ما في قاعدة البيانات. حقول الإدخال لا تُمس.
 */
const INDIC = /[٠-٩۰-۹]/;
const INDIC_ALL = /[٠-٩۰-۹]/g;
const toLatin = (v: string) =>
  v.replace(INDIC_ALL, (d) =>
    String(d.charCodeAt(0) - (d >= "۰" ? 0x6f0 : 0x660)),
  );
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "NOSCRIPT"]);

function fixNode(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const v = node.nodeValue;
    if (v && INDIC.test(v) && !SKIP.has(node.parentElement?.tagName ?? ""))
      node.nodeValue = toLatin(v);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (SKIP.has(el.tagName) || (el as HTMLElement).isContentEditable) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && INDIC.test(v)) el.setAttribute(a, toLatin(v));
  }
  for (let c = el.firstChild; c; c = c.nextSibling) fixNode(c);
}

export function LatinDigits() {
  useEffect(() => {
    fixNode(document.body);
    if (INDIC.test(document.title)) document.title = toLatin(document.title);
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") fixNode(r.target);
        else if (r.type === "attributes" && r.attributeName) {
          // تغيّر سمة واحدة: تُصحَّح هي وحدها، لا الفرع كله تحت العنصر.
          const el = r.target as Element;
          const v = el.getAttribute(r.attributeName);
          if (v && INDIC.test(v)) el.setAttribute(r.attributeName, toLatin(v));
        } else r.addedNodes.forEach(fixNode);
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
    return () => observer.disconnect();
  }, []);
  return null;
}
