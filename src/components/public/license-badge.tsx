"use client";
import { useTx } from "@/components/site-texts";

/** «مرخّصة» ما دامت الرخصة سارية، و«تحتاج تجديد» بعد انتهائها (قرار المالك 2026-11-29). */
export function LicenseBadge({
  license,
}: {
  license?: "valid" | "expired" | null;
}) {
  const { txb } = useTx();
  if (!license) return null;
  return (
    <span
      className={`license-badge${license === "expired" ? " is-expired" : ""}`}
      data-license={license}
    >
      {license === "valid"
        ? `${txb("license.valid")} ✓`
        : txb("license.expired")}
    </span>
  );
}
