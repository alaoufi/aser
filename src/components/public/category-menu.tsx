"use client";
import { useRouter } from "next/navigation";
import { T, useTx } from "@/components/site-texts";

type Category = {
  id: string;
  name: string;
  parentId?: string | null;
  productCount?: number;
};

/**
 * الأقسام في الرئيسية قائمة منسدلة (طلب المالك 2026-12-13) بدل المربعات. الأقسام الفرعية تحت
 * قسمها. الاختيار يفتح «تصفح» بالقسم مباشرة، وزر «عرض» يعمل بلا جافاسكربت أيضًا.
 */
export function CategoryMenu({ categories }: { categories: Category[] }) {
  const { txb } = useTx();
  const router = useRouter();
  const top = categories.filter((c) => !c.parentId);
  const label = (c: Category) =>
    c.productCount
      ? `${c.name} (${txb("home.cat.products", { n: c.productCount })})`
      : c.name;
  return (
    <form
      action="/browse"
      className="category-menu"
      aria-label={txb("home.catMenu.label")}
    >
      <label htmlFor="home-category">
        <T k="home.catMenu.label" />
      </label>
      <select
        id="home-category"
        name="category"
        defaultValue=""
        required
        onChange={(e) => {
          if (e.target.value)
            router.push(
              `/browse?category=${encodeURIComponent(e.target.value)}`,
            );
        }}
      >
        <option value="" disabled>
          {txb("home.catMenu.choose")}
        </option>
        {top.map((c) => {
          const subs = categories.filter((s) => s.parentId === c.id);
          return [
            <option key={c.id} value={c.id}>
              {label(c)}
            </option>,
            ...subs.map((s) => (
              <option key={s.id} value={s.id}>
                {`— ${label(s)}`}
              </option>
            )),
          ];
        })}
      </select>
      <button type="submit">
        <T k="home.catMenu.go" />
      </button>
    </form>
  );
}
