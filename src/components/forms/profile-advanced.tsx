"use client";
import type { City } from "@/lib/types";
import { s } from "./shared";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
export type AdvancedProfile = {
  socialLinks?: { platform: string; url: string }[];
  businessHours?: { day: number; opens: string; closes: string }[];
  deliveryAreas?: { cityId: string; fee: number | null }[];
};
const platforms: [string, SiteTextKey][] = [
  ["instagram", "x.familyProfile.advanced.platform.instagram"],
  ["tiktok", "x.familyProfile.advanced.platform.tiktok"],
  ["snapchat", "x.familyProfile.advanced.platform.snapchat"],
  ["x", "x.familyProfile.advanced.platform.x"],
  ["telegram", "x.familyProfile.advanced.platform.telegram"],
  ["website", "x.familyProfile.advanced.platform.website"],
];
const days: SiteTextKey[] = [
  "x.familyProfile.advanced.day.sun",
  "x.familyProfile.advanced.day.mon",
  "x.familyProfile.advanced.day.tue",
  "x.familyProfile.advanced.day.wed",
  "x.familyProfile.advanced.day.thu",
  "x.familyProfile.advanced.day.fri",
  "x.familyProfile.advanced.day.sat",
];
export function AdvancedFields({
  profile,
  cities,
}: {
  profile: AdvancedProfile | null;
  cities: City[];
}) {
  const { tx, txb } = useTx();
  return (
    <>
      <fieldset>
        <legend>{txb("x.familyProfile.advanced.socialLegend")}</legend>
        <div className={s.grid}>
          {platforms.map(([id, labelKey]) => (
            <label className={s.field} key={id}>
              {txb(labelKey)}
              <input
                name={`social-${id}`}
                type="url"
                pattern="https://.*"
                placeholder="https://"
                dir="ltr"
                maxLength={2048}
                defaultValue={
                  profile?.socialLinks?.find((v) => v.platform === id)?.url
                }
              />
            </label>
          ))}
        </div>
        <p className={s.muted}>{tx("x.familyProfile.advanced.socialHint")}</p>
      </fieldset>
      <fieldset>
        <legend>{txb("x.familyProfile.advanced.hoursLegend")}</legend>
        <p className={s.muted}>{tx("x.familyProfile.advanced.hoursHint")}</p>
        {days.map((dayKey, index) => {
          const day = txb(dayKey);
          const hours = profile?.businessHours?.find((v) => v.day === index);
          return (
            <div className={s.grid} key={dayKey}>
              <label className={s.checks}>
                <input
                  type="checkbox"
                  name={`day-${index}`}
                  defaultChecked={!!hours}
                />
                {day}
              </label>
              <label className={s.field}>
                {txb("x.familyProfile.advanced.opens", { day })}
                <input
                  name={`opens-${index}`}
                  type="time"
                  defaultValue={hours?.opens}
                />
              </label>
              <label className={s.field}>
                {txb("x.familyProfile.advanced.closes", { day })}
                <input
                  name={`closes-${index}`}
                  type="time"
                  defaultValue={hours?.closes}
                />
              </label>
            </div>
          );
        })}
      </fieldset>
      <fieldset>
        <legend>{txb("x.familyProfile.advanced.citiesLegend")}</legend>
        <p className={s.muted}>{tx("x.familyProfile.advanced.citiesHint")}</p>
        {cities.map((city) => {
          const area = profile?.deliveryAreas?.find(
            (v) => v.cityId === city.id,
          );
          return (
            <div className={s.grid} key={city.id}>
              <label className={s.checks}>
                <input
                  type="checkbox"
                  name="deliveryCities"
                  value={city.id}
                  defaultChecked={!!area}
                />
                {city.name} — {city.regionName}
              </label>
              <label className={s.field}>
                {txb("x.familyProfile.advanced.cityFee", { city: city.name })}
                <input
                  name={`fee-${city.id}`}
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={area?.fee ?? ""}
                />
              </label>
            </div>
          );
        })}
      </fieldset>
    </>
  );
}
export function advancedPayload(
  f: FormData,
  txb: (key: SiteTextKey) => string,
) {
  const socialLinks = platforms.flatMap(([platform]) => {
    const url = String(f.get(`social-${platform}`) || "").trim();
    if (!url) return [];
    if (!url.startsWith("https://"))
      throw new Error(txb("x.familyProfile.advanced.error.https"));
    return [{ platform, url }];
  });
  const businessHours = days.flatMap((_, day) => {
    if (!f.has(`day-${day}`)) return [];
    const opens = String(f.get(`opens-${day}`) || "");
    const closes = String(f.get(`closes-${day}`) || "");
    if (!opens || !closes || opens >= closes)
      throw new Error(txb("x.familyProfile.advanced.error.hours"));
    return [{ day, opens, closes }];
  });
  // مدن التوصيل تُرسل دائمًا؛ الخادم يحفظها فقط إن كان التوصيل مفعّلًا من «طرق التسليم».
  const deliveryAreas = f.getAll("deliveryCities").map((v) => {
    const cityId = String(v);
    const raw = String(f.get(`fee-${cityId}`) || "");
    const fee = raw === "" ? null : Number(raw);
    if (fee !== null && (!Number.isFinite(fee) || fee < 0))
      throw new Error(txb("x.familyProfile.advanced.error.fee"));
    return { cityId, fee };
  });
  return { socialLinks, businessHours, deliveryAreas };
}
