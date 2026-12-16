"use client";
import { T, useTx } from "@/components/site-texts";
import { regionOptions } from "@/lib/regions";
import { useState } from "react";
import type { City } from "@/lib/types";
export function LocationFields({
  cities,
  defaultRegion = "",
  defaultCity = "",
  required = false,
  cityName = "city",
  regionName = "region",
  className = "",
}: {
  cities: City[];
  defaultRegion?: string;
  defaultCity?: string;
  required?: boolean;
  cityName?: string;
  regionName?: string;
  className?: string;
}) {
  const { txb } = useTx();
  const regions = regionOptions(cities);
  const initialRegion =
    defaultRegion || cities.find((c) => c.id === defaultCity)?.regionId || "";
  const [region, setRegion] = useState(initialRegion);
  const [city, setCity] = useState(
    cities.some((c) => c.id === defaultCity && c.regionId === initialRegion)
      ? defaultCity
      : "",
  );
  return (
    <>
      <label className={className}>
        <span className="sr-only">
          <T k="c.location.t1" />
        </span>
        <select
          name={regionName}
          value={region}
          required={required}
          onChange={(e) => {
            setRegion(e.target.value);
            setCity("");
          }}
        >
          <option value="">
            {required
              ? txb("x.widgets.location.pickRegion")
              : txb("x.widgets.common.allRegions")}
          </option>
          {regions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={className}>
        <span className="sr-only">
          <T k="c.location.t2" />
        </span>
        <select
          name={cityName}
          value={city}
          required={required}
          disabled={!region}
          onChange={(e) => setCity(e.target.value)}
        >
          <option value="">
            {!region
              ? txb("x.widgets.location.pickRegionFirst")
              : required
                ? txb("x.widgets.location.pickCity")
                : txb("x.widgets.location.allCities")}
          </option>
          {cities
            .filter((c) => c.regionId === region)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
