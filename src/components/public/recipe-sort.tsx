"use client";

/** اختيار ترتيب قائمة المكتبة: يُرسل نموذج البحث فور التغيير فيبقى البحث مع الترتيب. */
export function RecipeSortSelect({
  label,
  value,
  options,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="recipes-sort">
      <span>{label}</span>
      <select
        name="sort"
        defaultValue={value}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
