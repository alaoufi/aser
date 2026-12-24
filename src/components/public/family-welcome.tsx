"use client";
import { T, useTx } from "@/components/site-texts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/forms/session";
import type { SiteTexts } from "@/lib/site-texts";

type WelcomeTexts = Pick<
  SiteTexts,
  | "welcome.title"
  | "welcome.subtitle"
  | "welcome.products"
  | "welcome.library"
  | "welcome.categories"
>;

const SEEN = "jdatna:family-welcome";

/**
 * ترحيب الأسرة المنتجة في كل زيارة للموقع (مرة لكل زيارة/تبويب، حتى مع
 * بقاء الدخول محفوظًا)، مع اختصارات لما تضيفه اليوم.
 * يظهر في الرئيسية ولوحة الأسرة فقط (بلاغ المالك 2026-12-23): من يدخل من رابط مكتبة الطبخات أو منتج أو
 * غيرها يرى ما فتحه مباشرة، ويظهر له الترحيب حين يصل للرئيسية أو لوحته في الزيارة نفسها.
 */
const WELCOME_PAGES = ["/", "/dashboard"];
/** يختفي وحده بعد ثوانٍ (بلاغ المالك 2026-12-24)، إلا إن لمسته الأسرة لتختار منه. */
const AUTO_CLOSE_MS = 6000;
export function FamilyWelcome({ texts }: { texts: WelcomeTexts }) {
  const { user } = useSession();
  const { txb } = useTx();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    if (user?.role !== "producer") return;
    if (!WELCOME_PAGES.includes(pathname ?? "")) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN) === "1";
      sessionStorage.setItem(SEEN, "1");
    } catch {
      // بلا تخزين الجلسة: يظهر مرة في هذه الصفحة.
    }
    if (!seen) setOpen(true);
  }, [user?.id, user?.role, pathname]);
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal?.();
  }, [open]);
  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!open) return;
    timer.current = setTimeout(() => {
      dialog.current?.close();
      setOpen(false);
    }, AUTO_CLOSE_MS);
    return () => clearTimeout(timer.current);
  }, [open]);
  if (!open) return null;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: النقر خارج البطاقة يغلقها، ولوحة المفاتيح تغلقها بـ Escape عبر onCancel وزر الإغلاق.
    <dialog
      ref={dialog}
      className="family-welcome"
      aria-labelledby="family-welcome-title"
      onCancel={close}
      // لمس البطاقة أو التنقل فيها بلوحة المفاتيح يوقف الإخفاء التلقائي.
      onPointerDown={keep}
      onFocus={keep}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="family-welcome-card">
        <button
          type="button"
          className="family-welcome-close"
          aria-label={txb("x.widgets.welcome.closeAria")}
          onClick={close}
        >
          ×
        </button>
        <span className="family-welcome-mark" aria-hidden="true">
          ✦
        </span>
        <h2 id="family-welcome-title">
          {texts["welcome.title"] || "مرحبا بك جيت ومعك الخير"}
        </h2>
        {texts["welcome.subtitle"] && <p>{texts["welcome.subtitle"]}</p>}
        <nav
          aria-label={txb("x.widgets.welcome.linksAria")}
          className="family-welcome-links"
        >
          <Link href="/dashboard/products" onClick={close}>
            <strong>{texts["welcome.products"] || "إضافة منتجاتك"}</strong>
            <small>
              <T k="c.welcome.t1" />
            </small>
          </Link>
          <Link href="/dashboard/library" onClick={close}>
            <strong>{texts["welcome.library"] || "مكتبة الصور"}</strong>
            <small>
              <T k="c.welcome.t2" />
            </small>
          </Link>
          <Link href="/dashboard#family-categories" onClick={close}>
            <strong>{texts["welcome.categories"] || "الأقسام"}</strong>
            <small>
              <T k="c.welcome.t3" />
            </small>
          </Link>
        </nav>
      </div>
    </dialog>
  );
}
