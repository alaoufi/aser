import { MyAccount } from "@/components/forms/my-account";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.me") };
}
export default function Page() {
  return <MyAccount />;
}
