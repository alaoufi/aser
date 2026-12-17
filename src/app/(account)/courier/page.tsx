import { CourierPanel } from "@/components/forms/courier";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.courier") };
}
export default function Page() {
  return <CourierPanel />;
}
