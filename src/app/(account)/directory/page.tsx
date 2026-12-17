import { Directory } from "@/components/forms/directory";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.directory") };
}
export default function Page() {
  return <Directory />;
}
