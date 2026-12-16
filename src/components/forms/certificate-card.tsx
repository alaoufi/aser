"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, s } from "./shared";
import { useTx } from "@/components/site-texts";

type Data = {
  certificate: { id: string; issuedAt: string } | null;
  progress: { total: number; allFive: boolean; needed: number } | null;
  how: string;
};

/** بطاقة شهادة «أسرة مميزة» في «لوحتي»: الشهادة إن صدرت، وإلا التقدّم نحوها. */
export function CertificateCard() {
  const { tx, txb } = useTx();
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    api<Data>("/api/producer/certificate")
      .then(setData)
      .catch(() => setData(null));
  }, []);
  if (!data?.progress) return null;
  const { certificate, progress } = data;
  return (
    <section
      className={`${s.card} ${s.certificateCard}`}
      aria-labelledby="certificate-card-title"
    >
      <h2 id="certificate-card-title">
        <span aria-hidden="true">★</span>{" "}
        {txb("x.familyProfile.certificate.title")}
      </h2>
      {certificate ? (
        <>
          <p>{tx("x.familyProfile.certificate.congrats")}</p>
          <Link className={s.button} href={`/certificates/${certificate.id}`}>
            {txb("x.familyProfile.certificate.view")}
          </Link>
        </>
      ) : (
        <>
          <p className={s.muted}>{data.how}</p>
          <p>
            {tx("x.familyProfile.certificate.ratings")}{" "}
            <strong>
              {txb("x.familyProfile.certificate.progress", {
                count: Math.min(progress.total, progress.needed),
                needed: progress.needed,
              })}
            </strong>
            {progress.total > 0 &&
              " " +
                (progress.allFive
                  ? tx("x.familyProfile.certificate.allFive")
                  : tx("x.familyProfile.certificate.notAllFive"))}
          </p>
          <progress
            max={progress.needed}
            value={Math.min(progress.total, progress.needed)}
            aria-label={txb("x.familyProfile.certificate.progressLabel")}
          />
        </>
      )}
    </section>
  );
}
