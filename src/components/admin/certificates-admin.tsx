"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import { useTx } from "@/components/site-texts";
import {
  CertificateArt,
  certificateStyles as cert,
} from "@/components/certificate/certificate";

/**
 * «شهادات التميز» (طلب المالك 2026-11-28): متابعة شهادة «أسرة مميزة» في الإدارة.
 * - الصادرة: الأسرة وتاريخ الإصدار ورابط الشهادة.
 * - في الطريق: الأسر المعتمدة بلا شهادة وتقدّمها (المقيِّمون بخمس نجوم من 10، ومن قيّم بأقل).
 * - نموذج الشهادة: الشهادة نفسها بالاسم الذي يُكتب وبالتوقيع، كما تصدر لمن تنطبق عليه الشروط.
 */
type Issued = {
  id: string;
  familyName: string;
  currentName: string;
  ratingsCount: number;
  issuedAt: string;
  status: string;
  slug: string | null;
};
type Progress = {
  id: string;
  name: string;
  slug: string | null;
  raters: number;
  fiveStar: number;
  below: number;
};
type Data = { needed: number; issued: Issued[]; progress: Progress[] };
const day = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeZone: "Asia/Riyadh",
  }).format(new Date(iso));

export function CertificatesAdmin() {
  const { tx, txb } = useTx();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [sample, setSample] = useState("");
  const [now] = useState(() => new Date().toISOString());
  useEffect(() => {
    api<Data>("/api/admin/certificates")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);
  return (
    <section aria-labelledby="certs-title">
      <h2 id="certs-title">{tx("certAdmin.title")}</h2>
      <p className={forms.muted}>
        {tx("certAdmin.rule", { n: data?.needed ?? 10 })}
      </p>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {!data && !error && <p role="status">{tx("certAdmin.loading")}</p>}
      {data && (
        <>
          <section
            className={forms.card}
            aria-label={tx("certAdmin.issuedTitle")}
          >
            <h3>
              {tx("certAdmin.issuedTitle")} ({data.issued.length})
            </h3>
            {data.issued.length === 0 ? (
              <p className={forms.notice}>{tx("certAdmin.noneIssued")}</p>
            ) : (
              <div className={forms.tableWrap}>
                <table className={`${forms.adminTable} ${forms.certTable}`}>
                  <thead>
                    <tr>
                      <th scope="col">{tx("certAdmin.family")}</th>
                      <th scope="col">{tx("certAdmin.view")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.issued.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.familyName}</strong>
                          <small>
                            {tx("certAdmin.issuedLine", {
                              date: day(c.issuedAt),
                              n: c.ratingsCount,
                            })}
                          </small>
                          {c.currentName !== c.familyName && (
                            <small>
                              {tx("certAdmin.nowNamed", {
                                name: c.currentName,
                              })}
                            </small>
                          )}
                          {c.status !== "approved" && (
                            <small>{tx("certAdmin.notApproved")}</small>
                          )}
                        </td>
                        <td>
                          <Link href={`/certificates/${c.id}`} target="_blank">
                            {txb("certAdmin.open")}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section
            className={forms.card}
            aria-label={tx("certAdmin.progressTitle")}
          >
            <h3>{tx("certAdmin.progressTitle")}</h3>
            <p className={forms.muted}>{tx("certAdmin.progressHint")}</p>
            {data.progress.length === 0 ? (
              <p className={forms.notice}>{tx("certAdmin.noneProgress")}</p>
            ) : (
              <div className={forms.tableWrap}>
                <table className={`${forms.adminTable} ${forms.certTable}`}>
                  <thead>
                    <tr>
                      <th scope="col">{tx("certAdmin.family")}</th>
                      <th scope="col">{tx("certAdmin.fiveStar")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.progress.map((p) => (
                      <tr key={p.id}>
                        <td>
                          {p.slug ? (
                            <Link href={`/producers/${p.slug}`} target="_blank">
                              {p.name}
                            </Link>
                          ) : (
                            <strong>{p.name}</strong>
                          )}
                          <small>
                            {p.below > 0
                              ? tx("certAdmin.blocked", { n: p.below })
                              : tx("certAdmin.remaining", {
                                  n: Math.max(0, data.needed - p.fiveStar),
                                })}
                          </small>
                        </td>
                        <td>
                          <span dir="ltr">
                            {Math.min(p.fiveStar, data.needed)}/{data.needed}
                          </span>
                          <progress
                            className={
                              p.below > 0 ? forms.certBlocked : undefined
                            }
                            max={data.needed}
                            value={Math.min(p.fiveStar, data.needed)}
                            aria-label={tx("certAdmin.fiveStar")}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <section className={forms.card} aria-label={tx("certAdmin.sampleTitle")}>
        <h3>{tx("certAdmin.sampleTitle")}</h3>
        <p className={forms.muted}>{tx("certAdmin.sampleHint")}</p>
        <label className={forms.field}>
          {tx("certAdmin.sampleName")}
          <input
            value={sample}
            maxLength={120}
            onChange={(e) => setSample(e.target.value)}
            placeholder={txb("certAdmin.sampleDefault")}
          />
        </label>
        <div className={cert.adminPreview}>
          <CertificateArt
            familyName={sample.trim() || txb("certAdmin.sampleDefault")}
            issuedAt={now}
            title={txb("certificate.title")}
            body={txb("certificate.body")}
            badge={txb("certificate.badge")}
          />
        </div>
        <p className={forms.muted}>{tx("certAdmin.sampleTexts")}</p>
      </section>
    </section>
  );
}
