"use client";
import { useEffect, useState } from "react";
import { GuideBook, type GuideCopy } from "./guide-book";
import { REGISTER_CHAPTERS } from "./register-guide-content";
import g from "./register-guide.module.css";
import { useTx } from "@/components/site-texts";

const SEEN = "jdatna:register-guide";

/**
 * دليل التسجيل في صفحة الدخول والتسجيل: كتاب ثلاثي الأبعاد بصور الخطوات من الموقع نفسه.
 * يظهر مفتوحًا في أول زيارة (autoOpen) ليكون واضحًا، ثم يبقى زرًّا ظاهرًا أعلى النموذج.
 */
export function RegisterGuide({
  version,
  autoOpen = false,
}: {
  version: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { tx, txb } = useTx();
  const copy: GuideCopy = {
    label: txb("x.widgets.registerGuide.name"),
    title: tx("x.widgets.registerGuide.title"),
    lead: tx("x.widgets.registerGuide.lead"),
    backTitle: tx("x.widgets.registerGuide.backTitle"),
    backLead: tx("x.widgets.registerGuide.backLead"),
  };
  useEffect(() => {
    if (!autoOpen) return;
    try {
      if (localStorage.getItem(SEEN)) return;
      localStorage.setItem(SEEN, "1");
    } catch {
      // التخزين محجوب: يظهر الدليل في كل زيارة.
    }
    setOpen(true);
  }, [autoOpen]);
  return (
    <section
      className={g.guide}
      aria-label={txb("x.widgets.registerGuide.name")}
    >
      <button
        type="button"
        className={g.toggle}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">📖</span>{" "}
        {open
          ? txb("x.widgets.registerGuide.toggleClose")
          : txb("x.widgets.registerGuide.toggleOpen")}
      </button>
      {open && (
        <div className={g.book}>
          <GuideBook
            version={version}
            chapters={REGISTER_CHAPTERS}
            textPrefix="rguide"
            copy={copy}
            hash={false}
          />
        </div>
      )}
    </section>
  );
}
