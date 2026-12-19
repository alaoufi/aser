"use client";
import { DevicePushCard } from "./device-push";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import css from "./notifications-box.module.css";

/**
 * «صندوق الإشعارات» للعضو (طلب المالك 2026-12-06): كل إشعاراته الأحدث فالأقدم، وغير المقروء مميّز.
 * الجرس يبقى فيه غير المقروء وآخر ثلاثة مقروءة؛ وما سواها هنا. فتح الإشعار يعلّمه مقروءًا.
 * كل النصوص من «نصوص الموقع».
 */
type Item = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
  read: boolean;
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

export function NotificationsBox() {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const [items, setItems] = useState<Item[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api<{ items: Item[]; more: boolean }>("/api/notifications/box")
        .then((d) => {
          setItems(d.items);
          setMore(d.more);
        })
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    if (user) load();
  }, [user, load]);
  if (!ready) return null;
  if (!user)
    return (
      <p className={css.help}>
        {txb("notif.box.login")} <Link href="/login">→</Link>
      </p>
    );
  const older = async () => {
    const last = items?.at(-1);
    if (!last) return;
    try {
      const d = await api<{ items: Item[]; more: boolean }>(
        `/api/notifications/box?${new URLSearchParams({ before: last.createdAt })}`,
      );
      setItems([...(items ?? []), ...d.items]);
      setMore(d.more);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const read = (body: { read: string }) =>
    api("/api/notifications", {
      method: "POST",
      saved: false,
      body: JSON.stringify(body),
    }).catch(() => {});
  const unread = items?.some((n) => !n.read);
  return (
    <section className={css.page} aria-labelledby="notif-box-title">
      <div className={css.head}>
        <h1 id="notif-box-title">{txb("notif.box.title")}</h1>
        {unread && (
          <button
            type="button"
            className={css.link}
            onClick={async () => {
              await read({ read: "all" });
              setItems((items ?? []).map((n) => ({ ...n, read: true })));
            }}
          >
            {txb("notif.readAll")}
          </button>
        )}
      </div>
      <p className={css.help}>{txb("notif.box.help")}</p>
      <DevicePushCard />
      {error && (
        <p role="alert" className={css.empty}>
          {error}
        </p>
      )}
      {items?.length === 0 && <p className={css.empty}>{txb("notif.empty")}</p>}
      <ul className={css.list} aria-label={txb("notif.box.title")}>
        {items?.map((n) => (
          <li key={n.id}>
            <Link
              className={css.item}
              data-unread={!n.read}
              href={n.url}
              onClick={() => {
                if (!n.read) read({ read: n.id });
              }}
            >
              <strong>{n.title}</strong>
              {n.body && <span>{n.body}</span>}
              <small>{when(n.createdAt)}</small>
            </Link>
          </li>
        ))}
      </ul>
      {more && (
        <button
          type="button"
          className={`button secondary ${css.more}`}
          onClick={older}
        >
          {txb("notif.box.more")}
        </button>
      )}
    </section>
  );
}
