import { CustomerRequests } from "@/components/forms/customer-requests";
import { getCategories, getCities } from "@/server/catalog";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.requests") };
}
export const dynamic = "force-dynamic";
export default async function Page() {
  const [cities, categories] = await Promise.all([
    getCities(),
    getCategories(),
  ]);
  return (
    <CustomerRequests
      cities={cities.map((c) => ({
        id: c.id,
        name: c.name,
        regionName: c.regionName,
      }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
    />
  );
}
