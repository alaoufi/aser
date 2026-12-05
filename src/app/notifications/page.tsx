import { NotificationsBox } from "@/components/public/notifications-box";

export const metadata = {
  title: "صندوق الإشعارات",
  robots: { index: false },
};
/** «صندوق الإشعارات» للعضو (طلب المالك 2026-12-06): كل إشعاراته، والجرس فيه غير المقروء وآخر ثلاثة. */
export default function Page() {
  return (
    <div className="wrap page-space">
      <NotificationsBox />
    </div>
  );
}
