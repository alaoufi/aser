"use client";
import { useEffect, useRef, useState } from "react";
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

/**
 * خلفية الرأس (طلب المالك 2026-12-08: «الأفضل يكون العلم كبير وشفاف بالخلفية»): علم الدولة كبيرًا شفافًا يملأ
 * الرأس، وفوقه ظلال معالمها إن رُسمت. تُرسم خلفيةً للرأس نفسه (طبقات background) لا عنصرًا فوقه، فلا تتغير
 * طبقات القوائم المنبثقة في الرأس ولا تعترض الضغط. ويُقرأ اسم الدولة لقارئ الشاشة.
 */
export function CountryBackdrop() {
  const cc = useMemberCountry();
  const { txb } = useTx();
  const marker = useRef<HTMLSpanElement>(null);
  const landmark = landmarkOf(cc);
  useEffect(() => {
    const header = marker.current?.closest("header");
    if (!header) return;
    if (!cc) {
      header.removeAttribute("data-country");
      header.style.removeProperty("--country-flag");
      header.style.removeProperty("--country-landmark");
      return;
    }
    header.setAttribute("data-country", cc);
    header.style.setProperty("--country-flag", `url("/flags/${cc}")`);
    if (landmark) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" preserveAspectRatio="xMidYMax meet"><path fill="#3b2a1a" fill-opacity="0.13"${landmark.evenOdd ? ' fill-rule="evenodd"' : ""} d="${landmark.d}"/></svg>`;
      header.style.setProperty(
        "--country-landmark",
        `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
      );
    } else header.style.removeProperty("--country-landmark");
    return () => {
      header.removeAttribute("data-country");
      header.style.removeProperty("--country-flag");
      header.style.removeProperty("--country-landmark");
    };
  }, [cc, landmark]);
  return (
    <span ref={marker} className="sr-only" data-testid="country-backdrop">
      {cc ? txb("country.flagAlt", { country: countryName(cc) }) : ""}
    </span>
  );
}
