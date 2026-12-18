import { REGION_COOKIE } from "@/lib/region-cookie";
import { PageShare } from "@/components/public/page-share";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { getCities, todayProducts } from "@/server/catalog";
import { getSiteTexts } from "@/server/settings";
import { TodayTable, regionsOf } from "@/components/public/today-table";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.table"),
    description: await pageTitle("seo.table.description"),
    alternates: { canonical: "/table" },
  };
}
export const dynamic = "force-dynamic";
export default async function TablePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const cities = await getCities();
  const regions = regionsOf(cities);
  const asked = typeof raw.region === "string" ? raw.region : undefined;
  const saved = (await cookies()).get(REGION_COOKIE)?.value ?? "";
  const region =
    [asked ?? saved].find((r) => r && regions.some((x) => x.id === r)) ?? "";
  const products = await todayProducts({ region });
  return (
    <div className="page-space">
      <div className="wrap">
        <PageShare page="table" />
      </div>
      <TodayTable
        products={products}
        regions={regions}
        region={region}
        path="/table"
        texts={await getSiteTexts()}
      />
    </div>
  );
}
