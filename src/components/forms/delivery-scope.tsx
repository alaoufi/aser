"use client";
import { useState } from "react";
import { s } from "./shared";
import { useTx } from "@/components/site-texts";

/** نطاق التوصيل: داخل نطاق التغطية، أو جميع مناطق المملكة بالشحن (يضاف على السعر). */
export function DeliveryScopeFields({
  defaultScope = "coverage",
  defaultFee = null,
  legend,
}: {
  defaultScope?: "coverage" | "kingdom";
  defaultFee?: number | null;
  legend?: string;
}) {
  const { txb } = useTx();
  const [scope, setScope] = useState(defaultScope);
  return (
    <fieldset>
      <legend>{legend ?? txb("x.familyProfile.scope.legend")}</legend>
      <div className={s.checks}>
        <label>
          <input
            type="radio"
            name="deliveryScope"
            value="coverage"
            checked={scope === "coverage"}
            onChange={() => setScope("coverage")}
          />
          {txb("x.familyProfile.scope.coverage")}
        </label>
        <label>
          <input
            type="radio"
            name="deliveryScope"
            value="kingdom"
            checked={scope === "kingdom"}
            onChange={() => setScope("kingdom")}
          />
          {txb("x.familyProfile.scope.kingdom")}
        </label>
      </div>
      {scope === "kingdom" && (
        <label className={s.field}>
          {txb("x.familyProfile.scope.shippingFee")}
          <input
            name="shippingFee"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            defaultValue={defaultFee ?? ""}
            placeholder={txb("x.familyProfile.scope.shippingFeePlaceholder")}
          />
        </label>
      )}
    </fieldset>
  );
}

/** يقرأ نطاق التوصيل من النموذج بصيغة الخادم. */
export function readDeliveryScope(f: FormData) {
  const deliveryScope =
    f.get("deliveryScope") === "kingdom" ? "kingdom" : "coverage";
  const raw = String(f.get("shippingFee") ?? "").trim();
  return {
    deliveryScope,
    shippingFee:
      deliveryScope === "kingdom" && raw !== ""
        ? Math.round(Number(raw) * 100) / 100
        : null,
  } as const;
}
