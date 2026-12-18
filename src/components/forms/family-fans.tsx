"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import v from "./family-fans.module.css";
import { useTx } from "@/components/site-texts";
import { siteDate } from "@/lib/site-dates";

type Fan = { name: string; at: string };
type Kind = "rating" | "like" | "follow";
type Data = {
  followers: Fan[];
  likes: Fan[];
  productLikes: (Fan & { productId: string; product: string })[];
  mutes: Kind[];
};
const KINDS: Kind[] = ["rating", "like", "follow"];

/**
 * لوحة الأسرة ← «المعجبون والمتابعون» (طلب المالك 2026-12-18): أسماء المتابعين والمعجبين بالأسرة
 * وبمنتجاتها، وخيارات إشعار التقييم والإعجاب والمتابعة. الإيقاف يمنع الإشعار فقط، والقوائم تبقى.
 */
function FamilyFans() {
  const { tx, txb } = useTx();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Kind | null>(null);
  useEffect(() => {
    api<Data>("/api/producer/fans")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);
  async function toggle(kind: Kind, on: boolean) {
    setBusy(kind);
    setError("");
    const before = data;
    // الخانة تتغير فورًا، وتعود إن تعذّر الحفظ.
    setData((d) =>
      d
        ? {
            ...d,
            mutes: on ? d.mutes.filter((m) => m !== kind) : [...d.mutes, kind],
          }
        : d,
    );
    try {
      setData(
        await api<Data>("/api/producer/fans", {
          method: "PATCH",
          body: JSON.stringify({ kind, on }),
          saved: txb("x.familyProfile.fans.saved"),
        }),
      );
    } catch (e) {
      setData(before);
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const people = (list: Fan[], extra?: (i: number) => React.ReactNode) =>
    list.length ? (
      <ul className={v.list}>
        {list.map((f, i) => (
          <li key={i}>
            <strong>{f.name}</strong>
            {extra?.(i)}
            <time dateTime={f.at}>{siteDate(f.at)}</time>
          </li>
        ))}
      </ul>
    ) : (
      <p className={s.muted}>{tx("x.familyProfile.fans.none")}</p>
    );
  return (
    <>
      <Message error={error} />
      {!data && !error && (
        <p role="status">{txb("x.familyProfile.fans.loading")}</p>
      )}
      {data && (
        <>
          <fieldset className={v.notify}>
            <legend>{txb("x.familyProfile.fans.notifyTitle")}</legend>
            <p className={s.muted}>{tx("x.familyProfile.fans.notifyHint")}</p>
            {KINDS.map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!data.mutes.includes(k)}
                  disabled={busy === k}
                  onChange={(e) => void toggle(k, e.target.checked)}
                />
                {txb(`x.familyProfile.fans.notify.${k}`)}
              </label>
            ))}
          </fieldset>
          <section className={v.group} aria-labelledby="fans-followers">
            <h2 id="fans-followers">
              {txb("x.familyProfile.fans.followers", {
                n: data.followers.length,
              })}
            </h2>
            {people(data.followers)}
          </section>
          <section className={v.group} aria-labelledby="fans-likes">
            <h2 id="fans-likes">
              {txb("x.familyProfile.fans.likes", { n: data.likes.length })}
            </h2>
            {people(data.likes)}
          </section>
          <section className={v.group} aria-labelledby="fans-products">
            <h2 id="fans-products">
              {txb("x.familyProfile.fans.productLikes", {
                n: data.productLikes.length,
              })}
            </h2>
            {people(data.productLikes, (i) => (
              <Link href={`/products/${data.productLikes[i].productId}`}>
                {txb("x.familyProfile.fans.onProduct", {
                  product: data.productLikes[i].product,
                })}
              </Link>
            ))}
          </section>
        </>
      )}
    </>
  );
}

export function FamilyFansPage() {
  const session = useSession();
  const { txb } = useTx();
  return (
    <AccountShell>
      <h1>{txb("x.familyProfile.fans.title")}</h1>
      <Guard {...session} />
      {session.user && <FamilyFans />}
    </AccountShell>
  );
}
