"use client";
import { useSession } from "@/components/forms/session";
import { isManager } from "@/lib/permissions";

/**
 * يظهر لأعضاء الإدارة فقط (المدير العام ومن له قسم إداري)، وللبقية `fallback`.
 * إحصائيات المنصة والزوار للإدارة وحدها (طلب المالك 2026-12-17).
 */
export function ManagersOnly({
  children,
  fallback = null,
  open = false,
}: {
  /** true: يظهر للجميع (المفتاح مفعّل)؛ false: لأعضاء الإدارة وحدهم. */
  open?: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { user } = useSession();
  // في الموقع العام يُعامل عضو الإدارة كعضو عادي (personal في server/auth) ويبقى له «adminAccess» فقط؛
  // كان الفحص بـ isManager وحده فلا تظهر الإحصائيات حتى للإدارة (ملاحظة المالك 2026-12-17).
  return (
    <>{open || user?.adminAccess || isManager(user) ? children : fallback}</>
  );
}
