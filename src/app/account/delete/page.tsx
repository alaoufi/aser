import { T } from "@/components/site-texts";
import { DeleteAccount } from "@/components/forms/delete-account";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.accountDelete"),
    description: "احذف حسابك في أكلات جدتنا وبياناتك الشخصية نهائيًا.",
  };
}

/** صفحة حذف الحساب: من داخل التطبيق ومن الويب (شرط آبل وقوقل بلاي). */
export default function DeleteAccountPage() {
  return (
    <article className="wrap prose page-space">
      <h1>
        <T k="x.pages.accountDelete.title" />
      </h1>
      <p>
        <T k="x.pages.accountDelete.intro" />
      </p>
      <h2>
        <T k="x.pages.accountDelete.deletedTitle" />
      </h2>
      <ul>
        <li>
          <T k="x.pages.accountDelete.deletedAccount" />
        </li>
        <li>
          <T k="x.pages.accountDelete.deletedActivity" />
        </li>
        <li>
          <T k="x.pages.accountDelete.deletedFamily" />
        </li>
      </ul>
      <h2>
        <T k="x.pages.accountDelete.keptTitle" />
      </h2>
      <p>
        <T k="x.pages.accountDelete.keptText" />
      </p>
      <DeleteAccount />
    </article>
  );
}
