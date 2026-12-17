"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { useFamilyViews } from "./visit-stats";

/**
 * متابعة الأسرة والإعجاب بها، وإحصائيتها (طلب المالك 2026-12-17): المتابعون والإعجابات والمشاهدات
 * والمنتجات والطلبات وتاريخ الانضمام. الأعداد للجميع، والمتابعة والإعجاب للعضو المسجّل.
 */
type Social = {
  followers: number;
  likes: number;
  following: boolean;
  liked: boolean;
  own: boolean;
};
const num = (n: number) => new Intl.NumberFormat("ar-SA-u-nu-latn").format(n);

export function FamilySocial({
  producerId,
  products,
  orders,
  joined,
}: {
  producerId: string;
  products: number;
  orders: number;
  /** تاريخ الانضمام جاهزًا للعرض. */
  joined?: string;
}) {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const views = useFamilyViews();
  const [social, setSocial] = useState<Social | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"" | "login" | string>("");
  // جلبٌ بدأ قبل ضغطة المتابعة لا يكتب فوق نتيجتها.
  const changed = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: يُعاد الجلب عند تغيّر الحساب
  useEffect(() => {
    let active = true;
    const at = changed.current;
    api<Social>(`/api/family-social?producer=${encodeURIComponent(producerId)}`)
      .then((d) => active && at === changed.current && setSocial(d))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [producerId, user?.id]);
  async function toggle(kind: "follow" | "like") {
    if (!social || busy) return;
    const on = kind === "follow" ? !social.following : !social.liked;
    setBusy(true);
    setNote("");
    changed.current++;
    try {
      setSocial(
        await api<Social>("/api/family-social", {
          method: "POST",
          body: JSON.stringify({ producer: producerId, kind, on }),
        }),
      );
    } catch (e) {
      // الخادم يحسم: غير المسجّل يُدعى للدخول (الجلسة في المتصفح قد تتأخر عن الضغط).
      setNote(user ? (e as Error).message : "login");
    } finally {
      setBusy(false);
    }
  }
  const tiles: [string, string][] = [
    [txb("family.stats.followers"), social ? num(social.followers) : "—"],
    [txb("family.stats.likes"), social ? num(social.likes) : "—"],
    ...(views?.visible
      ? [[txb("family.stats.views"), num(views.views)] as [string, string]]
      : []),
    [txb("family.stats.products"), num(products)],
    [txb("family.stats.orders"), num(orders)],
    ...(joined
      ? [[txb("family.stats.joined"), joined] as [string, string]]
      : []),
  ];
  return (
    <div className="family-social">
      {ready && !social?.own && (
        <div className="family-social-actions">
          <button
            type="button"
            className={`button${social?.following ? " secondary" : ""}`}
            aria-pressed={Boolean(social?.following)}
            disabled={busy || !social}
            onClick={() => toggle("follow")}
          >
            {txb(social?.following ? "family.following" : "family.follow")}
          </button>
          <button
            type="button"
            className={`button secondary family-like${social?.liked ? " is-on" : ""}`}
            aria-pressed={Boolean(social?.liked)}
            disabled={busy || !social}
            onClick={() => toggle("like")}
          >
            {txb(social?.liked ? "family.liked" : "family.like")}
          </button>
        </div>
      )}
      {note === "login" ? (
        <p role="status" className="family-social-note">
          {txb("family.social.login")}{" "}
          <Link href="/login">{txb("family.social.loginLink")}</Link>
        </p>
      ) : (
        note && (
          <p role="alert" className="family-social-note">
            {note}
          </p>
        )
      )}
      <dl className="family-stats" aria-label={txb("family.stats.title")}>
        {tiles.map(([label, value]) => (
          <div
            key={label}
            className={
              label === txb("family.stats.joined") ? "family-joined" : undefined
            }
          >
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
