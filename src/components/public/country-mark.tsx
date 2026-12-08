"use client";
import { useEffect, useState } from "react";
import { useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { landmarkOf } from "@/lib/landmarks";
import { phoneCountry } from "@/lib/phone-country";

/**
 * دولة العضو في رأس الموقع (طلب المالك 2026-12-08): العضو المسجّل برقم من خارج المملكة يرى علم دولته بجانب
 * اسم الموقع، ومعالمها ظلالًا شفافة في خلفية الرأس. الدولة من رمز رقم جواله، وللزائر قبل التسجيل من عنوانه.
 * السعودي يرى الموقع كما هو.
 */
const VISITOR_KEY = "jdatna:visitor-country";
let visitorCountry: string | null | undefined;
let pending: Promise<string | null> | null = null;
/** طلب واحد يتشاركه العلم والخلفية، ويُحفظ في الجلسة. */
function loadVisitorCountry(): Promise<string | null> {
  if (visitorCountry !== undefined) return Promise.resolve(visitorCountry);
  try {
    const saved = sessionStorage.getItem(VISITOR_KEY);
    if (saved !== null) {
      visitorCountry = saved || null;
      return Promise.resolve(visitorCountry);
    }
  } catch {}
  pending ??= fetch("/api/visitor-country")
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { country?: string | null } | null) => {
      const cc = d?.country ?? "";
      visitorCountry = /^[A-Z]{2}$/.test(cc) ? cc : null;
      try {
        sessionStorage.setItem(VISITOR_KEY, visitorCountry ?? "");
      } catch {}
      return visitorCountry;
    })
    .catch(() => null)
    .finally(() => {
      pending = null;
    });
  return pending;
}
/** دولة الزائر غير المسجّل من عنوانه، مرة واحدة في الجلسة. */
function useVisitorCountry(enabled: boolean) {
  const [cc, setCc] = useState<string | null>(visitorCountry ?? null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadVisitorCountry().then((v) => active && setCc(v));
    return () => {
      active = false;
    };
  }, [enabled]);
  return enabled ? cc : null;
}
/** العضو المسجّل: دولة رقم جواله. والزائر قبل التسجيل: دولة عنوانه (طلب المالك 2026-12-08). */
function useMemberCountry() {
  const { user, ready } = useSession();
  const visitor = useVisitorCountry(ready && !user);
  const cc = user ? phoneCountry(user.phone) : visitor;
  return cc && cc !== "SA" ? cc : null;
}

function countryName(cc: string) {
  try {
    return new Intl.DisplayNames(["ar"], { type: "region" }).of(cc) ?? cc;
  } catch {
    return cc;
  }
}

/** العلم بجانب اسم الموقع. */
export function CountryFlag() {
  const cc = useMemberCountry();
  const { txb } = useTx();
  if (!cc) return null;
  return (
    // biome-ignore lint/performance/noImgElement: علم SVG صغير من الموقع نفسه
    <img
      className="country-flag"
      src={`/flags/${cc}`}
      alt={txb("country.flagAlt", { country: countryName(cc) })}
      width={27}
      height={18}
      data-country={cc}
    />
  );
}

/** معالم الدولة في خلفية الرأس. */
export function CountryBackdrop() {
  const cc = useMemberCountry();
  const landmark = landmarkOf(cc);
  if (!cc || !landmark) return null;
  return (
    <svg
      className="country-backdrop"
      viewBox="0 0 400 100"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
      data-country={cc}
    >
      <path
        d={landmark.d}
        fill="currentColor"
        fillRule={landmark.evenOdd ? "evenodd" : undefined}
      />
    </svg>
  );
}
