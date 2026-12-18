"use client";
import { useTx } from "@/components/site-texts";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/types";
import type { SiteTextKey } from "@/lib/site-texts";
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
    ["/", txb("x.account.nav.home")],
    ["/orders", txb("x.account.nav.orders")],
    ["/messages", txb("x.account.nav.messages")],
    ["/directory", txb("x.account.nav.directory")],
    ...((user.role === "courier" || pending
      ? []
      : [
          [
            "/requests",
            family
              ? txb("x.account.nav.familyRequests")
              : txb("x.account.nav.askFamilies"),
          ],
        ]) as [string, string][]),
    ["/my-subscriptions", txb("x.account.nav.subscriptions")],
    ["/me", txb("x.account.nav.me")],
    ...((user.role === "courier"
      ? [["/courier", txb("x.account.nav.courierPanel")]]
      : family
        ? // أقسام الأسرة في «لوحتي» بمربعات، و«مندوبي الخاص» ظاهر في القائمة أيضًا.
          [
            ["/dashboard", txb("x.account.nav.dashboard")],
            ...(pending
              ? []
              : [["/dashboard/couriers", txb("x.account.nav.myCouriers")]]),
            // الأسرة تشتري من الأسر الأخرى كأي عميل (قرار المالك 2026-11-26).
            ...(pending ? [] : [["/requests#ask", txb("asCustomer.ask")]]),
            ["/offers", txb("x.account.nav.offers")],
            ["/couriers", txb("x.account.nav.couriers")],
          ]
        : [
            ["/offers", txb("x.account.nav.offers")],
            // «تجمع المندوبين»: يختار العميل مندوبًا إن لم يتفق مع الأسرة على التوصيل.
            ["/couriers", txb("x.account.nav.couriers")],
            // المدير الكامل حسابه الخاص يكون طالب خدمة أو أسرة.
            user.role === "admin"
              ? ["/dashboard", txb("x.account.nav.familyDashboard")]
              : ["/register", txb("x.account.nav.joinFamily")],
          ]) as [string, string][]),
  ];
  // صاحب الحساب واضح لا مجهول: اسم الأسرة (الاسم التجاري) للأسرة، واسمه لغيرها، ونوع الحساب تحته.
  const shown = user.familyName || user.name;
  return (
    <>
      <div className={s.greeting}>
        <MemberNo no={user.memberNo} />
        <p>
          {txb("x.account.nav.hello")} <strong>{shown}</strong>
        </p>
        <p className={s.greetingRole}>{accountKind(user, txb)}</p>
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
  const { txb } = useTx();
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
    <nav aria-label={txb("x.account.nav.aria")} className={s.nav}>
      <details className={s.accountMenu} ref={menu}>
        <summary className={s.accountMenuButton}>
          <span aria-hidden="true">☰</span> {txb("x.account.nav.menuButton")}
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
  // «المعجبون والمتابعون» (طلب المالك 2026-12-18): الأسماء وإيقاف إشعارات التقييم والإعجاب والمتابعة.
  { id: "fans", label: "المعجبون والمتابعون", href: "/dashboard/fans" },
  // «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18).
  { id: "interest", label: "قائمة المهتمين", href: "/dashboard/interest" },
  { id: "coverage", label: "التغطية", href: "/dashboard/coverage" },
  // مندوب الأسرة الخاص: تسجّله بنفسها بتعهّد، دون اعتماد الإدارة.
  { id: "couriers", label: "مندوبي الخاص", href: "/dashboard/couriers" },
];
/** نص كل تبويب من «نصوص الموقع»؛ النص في FAMILY_TABS هو الأصلي. */
const FAMILY_TAB_KEYS: Record<string, SiteTextKey | undefined> = {
  identity: "fidentity.title",
  home: "x.account.familyTabs.home",
  products: "x.account.familyTabs.products",
  orders: "x.account.familyTabs.orders",
  offers: "x.account.familyTabs.offers",
  subscriptions: "x.account.familyTabs.subscriptions",
  library: "x.account.familyTabs.library",
  views: "x.account.familyTabs.views",
  fans: "x.familyProfile.fans.tab",
  interest: "x.familyProfile.interest.tab",
  coverage: "x.account.familyTabs.coverage",
  couriers: "x.account.familyTabs.couriers",
};
function FamilyTabs({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  const { txb } = useTx();
  const path = usePathname();
  const tab = FAMILY_TABS.find((t) => t.href === path);
  if (!user || !isFamilyAccount(user) || !tab) return <>{children}</>;
  return (
    <FolderTabs
      label={txb("x.account.familyTabs.aria")}
      tabs={(familyPending(user)
        ? FAMILY_TABS.filter((t) => t.id !== "couriers")
        : FAMILY_TABS
      ).map((t) => {
        const key = FAMILY_TAB_KEYS[t.id];
        return key
          ? { ...t, label: txb(key, { list: txb("interest.name") }) }
          : t;
      })}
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
  const { tx, txb } = useTx();
  if (!ready) return <p role="status">{txb("x.account.checking")}</p>;
  if (error) return <Message error={error} />;
  if (!user)
    return (
      <p className={s.notice}>
        {txb("x.account.guard.loginBefore")}{" "}
        <Link href="/login">{txb("x.account.guard.loginLink")}</Link>{" "}
        {txb("x.account.guard.loginAfter")}
      </p>
    );
  if (admin && !isManager(user))
    return (
      <p role="alert" className={s.error}>
        {tx("x.account.guard.adminOnly")}
      </p>
    );
  return null;
}
