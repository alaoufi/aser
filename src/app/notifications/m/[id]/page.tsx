import { AdminMessage } from "@/components/public/admin-message";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.notifications"),
    robots: { index: false },
  };
}
/** رسالة من الإدارة لمستلمها (طلب المالك 2026-12-18). */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="wrap page-space">
      <AdminMessage id={id} />
    </div>
  );
}
