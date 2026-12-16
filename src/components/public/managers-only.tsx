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
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { user } = useSession();
  return <>{isManager(user) ? children : fallback}</>;
}
