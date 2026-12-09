"use client";
import { useTx } from "@/components/site-texts";
import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/types";
import s from "./account.module.css";
import { isManager } from "@/lib/permissions";
import { LogoutButton } from "@/components/public/logout-button";
import { FolderTabs, type FolderTab } from "./folder-tabs";
export { s };
export * from "./session";
export { Message } from "./message";
export { LoginForm } from "./login/login-form";
import { Message } from "./message";
import {
  accountKind,
  familyPending,
  isFamilyAccount,
  MemberNo,
  useSession,
} from "./session";
function AccountNavigation() {
  const { user } = useSession();
  const { txb } = useTx();
  const path = usePathname();
  if (!user) return null;
  // حساب أسرة: دوره أسرة منتجة، أو المدير الكامل الذي له ملف أسرة.
  const family = isFamilyAccount(user);
  const pending = familyPending(user);
  const links: [string, string][] = [
    ["/", "الرئيسية"],
    ["/orders", "طلباتي"],
    ["/messages", "المحادثات"],
    ["/directory", "دليلي"],
    ...((user.role === "courier" || pending
      ? []
      : [["/requests", family ? "طلبات العملاء" : "اطلب من الأسر"]]) as [
      string,
      string,
    ][]),
    ["/my-subscriptions", "اشتراكاتي"],
    ["/me", "معلوماتي"],
    ...((user.role === "courier"
      ? [["/courier", "لوحتي كمندوب"]]
      : family
        ? // أقسام الأسرة في «لوحتي» بمربعات، و«مندوبي الخاص» ظاهر في القائمة أيضًا.
          [
            ["/dashboard", "لوحتي"],
            ...(pending ? [] : [["/dashboard/couriers", "مندوبي الخاص"]]),
            // الأسرة تشتري من الأسر الأخرى كأي عميل (قرار المالك 2026-11-26).
            ...(pending ? [] : [["/requests#ask", txb("asCustomer.ask")]]),
            ["/offers", "العروض الخاصة"],
            ["/couriers", "المندوبين"],
          ]
        : [
            ["/offers", "العروض الخاصة"],
            // «تجمع المندوبين»: يختار العميل مندوبًا إن لم يتفق مع الأسرة على التوصيل.
            ["/couriers", "المندوبين"],
            // المدير الكامل حسابه الخاص يكون طالب خدمة أو أسرة.
            user.role === "admin"
              ? ["/dashboard", "لوحتي كأسرة"]
              : ["/register", "طلب انضمام كأسرة"],
          ]) as [string, string][]),
  ];
  // صاحب الحساب واضح لا مجهول: اسم الأسرة (الاسم التجاري) للأسرة، واسمه لغيرها، ونوع الحساب تحته.
  const shown = user.familyName || user.name;
  return (
    <>
      <div className={s.greeting}>
        <MemberNo no={user.memberNo} />
        <p>
          مرحبًا، <strong>{shown}</strong>
        </p>
        <p className={s.greetingRole}>{accountKind(user)}</p>
      </div>
      {/* روابط بارزة كأزرار، والصفحة الحالية مميزة بلونها. */}
      <AccountLinks links={links} path={path} />
    </>
  );
}
/**
 * قائمة «حسابي» منسدلة: زر واحد يحمل اسم الصفحة الحالية، وتحته الروابط و«خروج».
 * تُغلق عند اختيار رابط أو الضغط خارجها أو زر Esc.
 */
function AccountLinks({
  links,
  path,
}: {
  links: [string, string][];
  path: string;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const current =
    links.find(([href]) => href === path)?.[1] ??
    links.find(([href]) => href !== "/" && path.startsWith(`${href}/`))?.[1];
  // اختيار صفحة (بالفأرة أو لوحة المفاتيح) يغلق القائمة.
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (e: Event) => {
      const d = menu.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        d.open = false;
        d.querySelector("summary")?.focus();
        return;
      }
      if (!d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <nav aria-label="حسابي" className={s.nav}>
      <details className={s.accountMenu} ref={menu}>
        <summary className={s.accountMenuButton}>
          <span aria-hidden="true">☰</span> قائمة حسابي
          {current && <span className={s.accountMenuCurrent}>{current}</span>}
        </summary>
        <div className={s.accountMenuList}>
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={s.navLink}
              aria-current={path === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
          <LogoutButton className={`${s.navLink} ${s.navLogout}`} />
        </div>
      </details>
    </nav>
  );
}
/** أقسام لوحة الأسرة: تبويبات ثلاثية الأبعاد أعلى كل صفحة من صفحات اللوحة. */
export const FAMILY_TABS: FolderTab[] = [
  { id: "home", label: "الرئيسية", href: "/dashboard" },
  // «هوية الأسرة» (طلب المالك 2026-11-26): البيانات والألوان والمائدة والموقع وظهور التواصل.
  { id: "identity", label: "هوية الأسرة", href: "/dashboard/identity" },
  { id: "products", label: "المنتجات", href: "/dashboard/products" },
  { id: "orders", label: "الطلبات", href: "/dashboard/orders" },
  { id: "offers", label: "العروض", href: "/dashboard/offers" },
  {
    id: "subscriptions",
    label: "الاشتراكات",
    href: "/dashboard/subscriptions",
  },
  { id: "library", label: "مكتبة الصور", href: "/dashboard/library" },
  { id: "views", label: "المشاهدات", href: "/dashboard/views" },
  { id: "coverage", label: "التغطية", href: "/dashboard/coverage" },
  // مندوب الأسرة الخاص: تسجّله بنفسها بتعهّد، دون اعتماد الإدارة.
  { id: "couriers", label: "مندوبي الخاص", href: "/dashboard/couriers" },
];
function FamilyTabs({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  const { txb } = useTx();
  const path = usePathname();
  const tab = FAMILY_TABS.find((t) => t.href === path);
  if (!user || !isFamilyAccount(user) || !tab) return <>{children}</>;
  return (
    <FolderTabs
      label="أقسام الأسرة المنتجة"
      tabs={(familyPending(user)
        ? FAMILY_TABS.filter((t) => t.id !== "couriers")
        : FAMILY_TABS
      ).map((t) =>
        t.id === "identity" ? { ...t, label: txb("fidentity.title") } : t,
      )}
      active={tab.id}
    >
      {children}
    </FolderTabs>
  );
}
export function AccountShell({
  children,
  navigation = true,
  compact = false,
}: {
  children: React.ReactNode;
  navigation?: boolean;
  /** بلا هوامش علوية كبيرة (صفحة المحادثات) لتوفير المساحة. */
  compact?: boolean;
}) {
  return (
    <section className={`${s.shell}${compact ? ` ${s.shellCompact}` : ""}`}>
      {navigation && <AccountNavigation />}
      {navigation ? <FamilyTabs>{children}</FamilyTabs> : children}
    </section>
  );
}
export function Guard({
  ready,
  user,
  error,
  admin = false,
}: {
  ready: boolean;
  user: SessionUser | null;
  error: string;
  admin?: boolean;
}) {
  if (!ready) return <p role="status">جارٍ التحقق من الحساب…</p>;
  if (error) return <Message error={error} />;
  if (!user)
    return (
      <p className={s.notice}>
        يلزم <Link href="/login">تسجيل الدخول</Link> للمتابعة.
      </p>
    );
  if (admin && !isManager(user))
    return (
      <p role="alert" className={s.error}>
        هذه الصفحة مخصصة للإدارة. ليست لديك صلاحية الوصول.
      </p>
    );
  return null;
}
