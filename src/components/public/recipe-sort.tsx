"use client";

/**
 * اختيار في نموذج بحث المكتبة (الترتيب أو التصنيف): يُرسل النموذج فور التغيير فيبقى البحث والاختيار الآخر معه.
 */
export function RecipeSortSelect({
  label,
  value,
  options,
  name = "sort",
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  name?: string;
}) {
  return (
    <label className="recipes-sort">
      <span>{label}</span>
      <select
        name={name}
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
