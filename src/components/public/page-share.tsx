"use client";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import { ShareButton } from "./share-button";

/**
 * زر «مشاركة» لكل صفحة عامة لها عمل (طلب المالك 2026-12-18: «أي صفحة لها وظيفة أو عمل … فيها أيقونة
 * مشاركة»): القائمة نفسها في صفحتي الأسرة والمنتج: قائمة الجوال، وواتساب وتيليجرام وفيسبوك وتويتر وسناب
 * مباشرة، وتيك توك وإنستغرام، ونسخ الرابط. الرابط رابط الصفحة الحالية بفلاترها، ونص الرسالة من «نصوص الموقع».
 */
export type SharePage =
  | "recipes"
  | "recipe"
  | "akalat"
  | "dish"
  | "offers"
  | "subscriptions"
  | "producers"
  | "browse"
  | "search"
  | "table"
  | "guide"
  | "about";

export function PageShare({
  page,
  title,
  image,
  label,
  prominent,
  onShared,
}: {
  page: SharePage;
  /** كلمة الزر بدل «مشاركة». */
  label?: string;
  /** زر بارز بلون الموقع (أعلى صفحة الطبخة، طلب المالك 2026-12-19: «وضّح أيقونة المشاركة»). */
  prominent?: boolean;
  /** اسم ما تعرضه الصفحة (الطبخة، الأكلة، القسم…)، ويدخل في نص الرسالة. */
  title?: string;
  image?: string | null;
  /** يُستدعى عند اختيار طريقة مشاركة (لعدّاد المشاركات). */
  onShared?: () => void;
}) {
  const { txb } = useTx();
  const text = txb(`share.page.${page}` as SiteTextKey, { title: title ?? "" });
  return (
    <div className="page-share no-print">
      <ShareButton
        title={title || text}
        text={text}
        image={image ?? null}
        label={label}
        className={prominent ? "share-prominent" : undefined}
        onShared={onShared}
      />
    </div>
  );
}
