import { RecipeBookPrint } from "@/components/admin/recipe-book";

/** الكتاب كما يُطبع أو يُحفظ PDF، من الغلاف إلى الخاتمة. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <RecipeBookPrint id={(await params).id} />;
}
