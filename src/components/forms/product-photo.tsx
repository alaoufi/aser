"use client";
import { useState } from "react";
import { useTx } from "@/components/site-texts";
import { api, Message, s } from "./shared";
export function ProductPhoto({
  id,
  imageUrl,
  onUploaded,
}: {
  id: string;
  imageUrl: string | null;
  onUploaded: () => Promise<void>;
}) {
  const { txb } = useTx();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const f = new FormData(e.currentTarget);
    const file = f.get("file");
    if (!(file instanceof File) || !file.size) {
      setError(txb("x.familyProducts.photo.errorNoFile"));
      return;
    }
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png"].includes(file.type)
    ) {
      setError(txb("x.familyProducts.photo.errorType"));
      return;
    }
    setBusy(true);
    try {
      await api<{ imageUrl: string }>(
        `/api/producer/products/${encodeURIComponent(id)}/image`,
        { method: "POST", body: f, saved: "toast.photoSaved" },
      );
      await onUploaded();
      setSuccess(txb("x.familyProducts.photo.saved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {imageUrl && (
        <img
          src={imageUrl}
          alt={txb("x.familyProducts.photo.savedAlt")}
          width={240}
          height={180}
          loading="lazy"
          style={{ objectFit: "cover", borderRadius: 12, maxWidth: "100%" }}
        />
      )}
      <Message error={error} success={success} />
      <form className={s.form} onSubmit={upload}>
        <label className={s.field}>
          {txb("x.familyProducts.photo.fieldFile")}
          <input
            name="file"
            type="file"
            accept="image/jpeg,image/png"
            required
            disabled={busy}
          />
        </label>
        <button className={s.button} disabled={busy}>
          {busy
            ? txb("x.familyProducts.photo.uploading")
            : imageUrl
              ? txb("x.familyProducts.photo.replace")
              : txb("x.familyProducts.photo.upload")}
        </button>
      </form>
    </div>
  );
}
