import { CouriersDirectory } from "@/components/forms/courier";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.couriers") };
}
export default function Page() {
  return <CouriersDirectory />;
}
