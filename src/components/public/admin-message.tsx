"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { siteDateTime } from "@/lib/site-dates";
import css from "./notifications-box.module.css";
import { Linkify } from "./linkify";

/**
 * رسالة من الإدارة لمستلمها (طلب المالك 2026-12-18): العنوان والتاريخ والصورة والنص والرابط.
 * فتحها يعلّمها مقروءة. الرابط خارجي فيُفتح في نافذة جديدة. كل النصوص من «نصوص الموقع».
 */
type Message = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  image: string | null;
  createdAt: string;
};

export function AdminMessage({ id }: { id: string }) {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const [m, setM] = useState<Message | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (user)
      api<Message>(`/api/notifications/messages/${encodeURIComponent(id)}`)
        .then(setM)
        .catch((e) => setError((e as Error).message));
  }, [user, id]);
  if (!ready) return null;
  if (!user)
    return (
      <p className={css.help}>
        {txb("notif.box.login")} <Link href="/login">→</Link>
      </p>
    );
  return (
    <article className={css.page}>
      {error && <p role="alert">{error}</p>}
      {!m && !error && <p role="status">{txb("adminMsg.loading")}</p>}
      {m && (
        <>
          <p className={css.help}>{txb("adminMsg.from")}</p>
          <h1>{m.title}</h1>
          <time className={css.help} dateTime={m.createdAt}>
            {siteDateTime(m.createdAt)}
          </time>
          {m.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={m.image}
              alt=""
              style={{ maxWidth: "100%", height: "auto", borderRadius: 14 }}
            />
          )}
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.8, margin: 0 }}>
            <Linkify text={m.body} />
          </p>
          {m.link && (
            <p>
              <a
                className="button"
                href={m.link}
                target="_blank"
                rel="noopener noreferrer nofollow"
              >
                {txb("adminMsg.openLink")}
              </a>
            </p>
          )}
        </>
      )}
      <Link href="/notifications">{txb("adminMsg.back")}</Link>
    </article>
  );
}
