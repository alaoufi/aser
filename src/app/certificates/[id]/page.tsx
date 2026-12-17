import Link from "next/link";
import { pageTitle } from "@/app/page-title";
import { notFound } from "next/navigation";
import {
  CertificateArt,
  certificateStyles as s,
} from "@/components/certificate/certificate";
import { PrintButton } from "@/components/certificate/print-button";
import { ShareButton } from "@/components/public/share-button";
import { getCertificate } from "@/server/certificates";
import { getSiteTexts } from "@/server/settings";
import { textOf } from "@/app/text-of";
import { T } from "@/components/site-texts";
import { siteTextDefaults } from "@/lib/site-texts";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const c = await getCertificate((await params).id);
  return {
    title: c
      ? await pageTitle("x.misc.title.certificate", { name: c.familyName })
      : await pageTitle("x.misc.title.certificateMissing"),
    robots: { index: false },
  };
}
export default async function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const c = await getCertificate((await params).id);
  if (!c) notFound();
  const t = await getSiteTexts();
  const txb = textOf(t);
  const text = (
    k:
      | "certificate.title"
      | "certificate.body"
      | "certificate.badge"
      | "certificate.site"
      | "certificate.download",
  ) => t[k] || siteTextDefaults[k];
  return (
    <div className="wrap page-space">
      <CertificateArt
        familyName={c.familyName}
        issuedAt={c.issuedAt}
        title={text("certificate.title")}
        body={text("certificate.body")}
        badge={text("certificate.badge")}
        site={t["certificate.site"] ?? siteTextDefaults["certificate.site"]}
        labels={{
          logoAlt: txb("x.misc.certificate.logoAlt"),
          starsAria: txb("x.misc.certificate.starsAria"),
          signatureAlt: txb("x.misc.certificate.signatureAlt"),
        }}
      />
      <div className={s.actions}>
        <PrintButton
          label={text("certificate.download")}
          fileName={txb("x.pages.certificate.fileName", { name: c.familyName })}
        />
        <ShareButton
          title={txb("x.pages.certificate.shareTitle", { name: c.familyName })}
        />
        {c.producerSlug && (
          <Link
            className="button secondary"
            href={`/producers/${c.producerSlug}`}
          >
            <T k="x.pages.certificate.familyLink" />
          </Link>
        )}
      </div>
    </div>
  );
}
