"use client";
import { useEffect } from "react";

/**
 * القوائم المنبثقة في كل الموقع (طلب المالك 2026-12-20: «في أي مكان ظهرت قائمة، إذا اختار منها تختفي، وإذا ضغط
 * على أي مكان تختفي كذلك»). القائمة = `details` لوحتها فوق الصفحة (موضعها absolute أو fixed)، فلا تتأثر
 * الأقسام المطوية العادية («تفاصيل»، «خيارات أكثر»). تُغلق:
 * - بالضغط خارجها؛
 * - باختيار رابط أو زر منها (بعد تنفيذه)، إلا زرًا يفتح شيئًا داخلها (`aria-expanded`)، أو داخل نافذة
 *   فُتحت منها (`role=dialog`)، أو داخل `data-keep-open`؛
 * - بزر Escape.
 */
const isPopup = (d: HTMLDetailsElement) => {
  if (d.dataset.popup === "off") return false;
  if (d.dataset.popup === "on") return true;
  for (const el of Array.from(d.children)) {
    if (el.tagName === "SUMMARY") continue;
    const pos = getComputedStyle(el).position;
    if (pos === "absolute" || pos === "fixed") return true;
  }
  return false;
};
const openPopups = () =>
  Array.from(
    document.querySelectorAll<HTMLDetailsElement>("details[open]"),
  ).filter(isPopup);

export function PopupDismiss() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      for (const d of openPopups()) if (!d.contains(t)) d.open = false;
    };
    const click = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest || t.closest("summary")) return;
      const item = t.closest<HTMLElement>("a[href], button, [role=menuitem]");
      if (!item || item.hasAttribute("aria-expanded")) return;
      // نافذة فُتحت من القائمة (مثل لوحة الألوان في قائمة الجوال) أو ما عُلّم بالإبقاء: لا تُغلق القائمة.
      if (item.closest("[data-keep-open], [role=dialog]")) return;
      const menu = item.closest<HTMLDetailsElement>("details[open]");
      if (!menu || !isPopup(menu)) return;
      // بعد معالج الزر نفسه (نسخ الرابط، المشاركة…) لا قبله.
      setTimeout(() => {
        if (menu.isConnected) menu.open = false;
      }, 0);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      for (const d of openPopups()) d.open = false;
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return null;
}
