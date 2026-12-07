import { notFound } from "next/navigation";
import { producerExists } from "@/server/catalog";

/** الأسرة غير الموجودة 404 قبل شاشة التحميل (التحميل يبدأ البث بحالة 200). */
export default async function ProducerLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  if (!(await producerExists((await params).slug))) notFound();
  return children;
}
