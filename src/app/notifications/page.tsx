import { NotificationsBox } from "@/components/public/notifications-box";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.notifications"),
    robots: { index: false },
  };
}
/** «صندوق الإشعارات» للعضو (طلب المالك 2026-12-06): كل إشعاراته، والجرس فيه غير المقروء وآخر ثلاثة. */
export default function Page() {
  return (
    <div className="wrap page-space">
      <NotificationsBox />
    </div>
  );
}
