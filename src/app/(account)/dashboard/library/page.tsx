import { PhotoLibrary } from "@/components/forms/library";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.library") };
}
export default PhotoLibrary;
