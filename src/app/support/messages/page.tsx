import { SupportMember } from "@/components/public/support-member";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.supportMessages"),
    ...{ robots: { index: false } },
  };
}
/** «رسائلي للإدارة»: رسائل العضو للإدارة وردودها (المرحلة 2، 2026-12-02). */
export default function Page() {
  return (
    <div className="wrap page-space">
      <SupportMember />
    </div>
  );
}
