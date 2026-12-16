"use client";
import { useTx } from "@/components/site-texts";
import { ChatButton } from "../chat";
import { LocationInput } from "../location-share";
import type { SavedLocation } from "@/components/maps/my-location";
import { SavedDeliveryLocation } from "./delivery-location";
import { s } from "../shared";
import { DateParts } from "../date-parts";
import type { Method, PeriodMode } from "./order-logic";
import type { useDeliveryCoverage } from "./use-delivery-coverage";

/** تاريخ البداية وطريقة تحديد المدة (عدد أيام، أو حتى تاريخ، أو أسبوع، أو شهر). */
export function PeriodFields({
  minStart,
  defaultDays,
  mode,
  onMode,
  single = false,
}: {
  minStart: string;
  defaultDays?: number;
  mode: PeriodMode;
  onMode: (mode: PeriodMode) => void;
  /** «طلب» ليوم واحد: بلا تاريخ ولا مدة؛ يُؤخذ أول يوم متاح آليًا (طلب المالك 2026-12-16). */
  single?: boolean;
}) {
  const { txb } = useTx();
  return (
    <>
      {/* يوم وشهر وسنة بقوائم (2026-12-13): خانة التاريخ الأصلية تقلب «يوم/شهر/سنة» في جوالات أندرويد.
          في «اشتراك» فقط؛ «طلب» بلا تاريخ. */}
      {single ? (
        // «طلب»: يُؤخذ تاريخه آليًا عند الإتمام (أول يوم متاح)، بلا خانة (طلب المالك 2026-12-16).
        <>
          <input type="hidden" name="startDate" value={minStart} />
          <input type="hidden" name="days" value="1" />
        </>
      ) : (
        <DateParts
          name="startDate"
          label={txb("x.orders.fields.startDate")}
          required
          min={minStart}
          fromYear={Number(minStart.slice(0, 4))}
          toYear={Number(minStart.slice(0, 4)) + 1}
        />
      )}
      {single ? null : (
        <PeriodChoice
          mode={mode}
          onMode={onMode}
          defaultDays={defaultDays}
          minStart={minStart}
        />
      )}
    </>
  );
}

function PeriodChoice({
  minStart,
  defaultDays,
  mode,
  onMode,
}: {
  minStart: string;
  defaultDays?: number;
  mode: PeriodMode;
  onMode: (mode: PeriodMode) => void;
}) {
  const { tx, txb } = useTx();
  return (
    <>
      <label className={s.field}>
        {txb("x.orders.fields.period")}
        <select
          aria-label={txb("x.orders.fields.periodModeLabel")}
          value={mode}
          onChange={(e) => onMode(e.target.value)}
        >
          <option value="" disabled>
            {txb("x.orders.fields.periodPick")}
          </option>
          <option value="days">{txb("x.orders.fields.days")}</option>
          <option value="endDate">{txb("x.orders.fields.modeEndDate")}</option>
          <option value="week">{txb("x.orders.period.week")}</option>
          <option value="month">{txb("x.orders.period.month")}</option>
        </select>
      </label>
      {mode === "days" && (
        <label className={s.field}>
          {txb("x.orders.fields.days")}
          <input
            name="days"
            type="number"
            min={1}
            max={366}
            step={1}
            required
            defaultValue={defaultDays ?? 1}
          />
        </label>
      )}
      {mode === "endDate" && (
        <DateParts
          name="endDate"
          label={txb("x.orders.fields.endDate")}
          required
          min={minStart}
          fromYear={Number(minStart.slice(0, 4))}
          toYear={Number(minStart.slice(0, 4)) + 1}
        />
      )}
    </>
  );
}

type Coverage = ReturnType<typeof useDeliveryCoverage>;

/** طريقة الاستلام، ومنطقة التوصيل وموقعه، وتأكيد أن الموقع ضمن نطاق الأسرة. */
export function FulfillmentFields({
  offered,
  method,
  onMethod,
  coverage,
  deliveryAreas,
  defaultLocation,
  member = false,
  onLocation,
}: {
  member?: boolean;
  onLocation?: (location: SavedLocation | null) => void;
  offered: Method[];
  method: string;
  onMethod: (m: Method) => void;
  coverage: Coverage;
  deliveryAreas: { id: string; label: string }[];
  defaultLocation?: string | null;
}) {
  const { tx, txb } = useTx();
  return (
    <>
      {offered.length > 0 && (
        <fieldset>
          <legend>{txb("x.orders.fields.method")}</legend>
          <div className={s.checks}>
            {offered.map((m) => (
              <label key={m}>
                <input
                  type="radio"
                  name="fulfillment"
                  value={m}
                  checked={method === m}
                  onChange={() => onMethod(m)}
                  required
                />
                {m === "pickup"
                  ? txb("x.orders.fields.pickupOption")
                  : txb("x.orders.fields.deliveryOption")}
              </label>
            ))}
          </div>
          {method === "pickup" && (
            <p className={s.muted}>{tx("x.orders.fields.pickupHint")}</p>
          )}
        </fieldset>
      )}
      {coverage.askArea && (
        <label className={s.field}>
          {tx("order.area")}
          <select
            name="deliveryArea"
            value={coverage.area}
            onChange={(e) => coverage.pickArea(e.target.value)}
            required
            aria-describedby="order-area-hint"
          >
            <option value="">{tx("order.areaPick")}</option>
            {deliveryAreas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
            <option value="other">{tx("order.areaOther")}</option>
          </select>
          <small id="order-area-hint" className={s.muted}>
            {tx("order.areaHint")}
          </small>
        </label>
      )}
      {method === "delivery" && member && onLocation && (
        <SavedDeliveryLocation
          onCoords={coverage.onCoords}
          onLocation={onLocation}
        />
      )}
      {method === "delivery" && !(member && onLocation) && (
        <LocationInput
          name="deliveryLocation"
          label={txb("x.orders.fields.deliveryLocation")}
          hint={txb("x.orders.fields.deliveryHint")}
          defaultValue={defaultLocation}
          required
          autoLocate={coverage.autoLocate}
          onCoords={coverage.onCoords}
        />
      )}
      {coverage.inside && (
        <p className={s.notice} role="status" data-testid="order-inside">
          {tx("order.coverageInside")}
        </p>
      )}
    </>
  );
}

/**
 * خارج مناطق الأسرة: اعتذار بدل زر الطلب (قرار المالك 2026-12-07)، وزر مراسلة الأسرة
 * برسالة مقترحة فيها موقع العميل المكتوب إن وُجد، تُرسل فور فتح المحادثة.
 */
export function OutsideApology({
  productName,
  producerName,
  producerSlug,
}: {
  productName: string;
  producerName?: string;
  producerSlug?: string;
}) {
  const { tx } = useTx();
  return (
    <div className={s.error} role="alert" data-testid="order-outside">
      <p>
        {tx("order.areaApology", {
          product: productName,
          family: producerName ?? "",
        })}
      </p>
      {producerSlug && (
        <ChatButton
          producerSlug={producerSlug}
          className={s.buttonSecondary}
          label={tx("order.areaChat")}
          text={(button) => {
            const where = (
              button.form?.elements.namedItem("deliveryLocation") as
                HTMLInputElement | HTMLTextAreaElement | null
            )?.value.trim();
            return tx("order.areaChatText", {
              product: productName,
              area: where || tx("order.areaChatUnknown"),
            });
          }}
        />
      )}
    </div>
  );
}
