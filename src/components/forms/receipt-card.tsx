"use client";
import { useSiteTexts } from "./session";
import c from "./chat.module.css";

export type ReceiptFile = {
  mime: string;
  name: string;
  size: number;
  width: number | null;
  height: number | null;
};

const sizeLabel = (n: number) =>
  n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} م.ب`
    : `${Math.max(1, Math.round(n / 1024))} ك.ب`;

/**
 * السند في الرسالة (طلب المالك 2026-12-12): الصورة مصغّرة تُفتح كاملة بدقتها، وPDF باسمه وحجمه،
 * وزر «تحميل السند» للاثنين. `src` رابط الملف (للطرفين أو للإدارة).
 */
export function ReceiptCard({
  src,
  receipt,
  caption,
}: {
  src: string;
  receipt: ReceiptFile;
  caption: string;
}) {
  const { tx } = useSiteTexts();
  const pdf = receipt.mime === "application/pdf";
  return (
    <span className={c.receipt} data-testid="chat-receipt">
      <strong className={c.receiptTitle}>
        <span aria-hidden="true">🧾</span> {tx("chat.receipt.title")}
      </strong>
      {pdf ? (
        <span className={c.receiptFile}>
          <span aria-hidden="true">📄</span>
          <bdi>{receipt.name}</bdi>
          <small>{sizeLabel(receipt.size)}</small>
        </span>
      ) : (
        <a
          href={src}
          target="_blank"
          rel="noopener"
          title={tx("chat.receipt.open")}
        >
          {/* biome-ignore lint/performance/noImgElement: ملف خاص بطرفي المحادثة لا يمر بمحسّن الصور العام */}
          <img
            src={src}
            width={receipt.width ?? undefined}
            height={receipt.height ?? undefined}
            loading="lazy"
            alt={receipt.name}
          />
        </a>
      )}
      <a
        className={c.receiptDownload}
        href={`${src}?download=1`}
        download={receipt.name}
      >
        <span aria-hidden="true">⬇</span> {tx("chat.receipt.download")}
        {!pdf && <small> ({sizeLabel(receipt.size)})</small>}
      </a>
      {caption !== tx("chat.receipt.body") && caption}
    </span>
  );
}
