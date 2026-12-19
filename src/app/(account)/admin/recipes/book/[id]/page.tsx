import { RecipeBookEditor } from "@/components/admin/recipe-book";

/** تعديل كتاب الطبخات: البيانات والفصول والطبخات بنسخة الكتاب. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <RecipeBookEditor id={(await params).id} />;
}
