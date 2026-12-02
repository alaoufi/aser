import { SupportMember } from "@/components/public/support-member";

export const metadata = { title: "رسائلي للإدارة", robots: { index: false } };
/** «رسائلي للإدارة»: رسائل العضو للإدارة وردودها (المرحلة 2، 2026-12-02). */
export default function Page() {
  return (
    <div className="wrap page-space">
      <SupportMember />
    </div>
  );
}
