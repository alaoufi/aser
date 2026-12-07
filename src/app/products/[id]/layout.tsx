import { notFound } from "next/navigation";
import { productExists } from "@/server/catalog";

/** المنتج غير الموجود 404 قبل شاشة التحميل (التحميل يبدأ البث بحالة 200). */
export default async function ProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  if (!(await productExists((await params).id))) notFound();
  return children;
}
