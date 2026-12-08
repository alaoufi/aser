"use client";
import { useEffect, useState } from "react";
import { Message, api, s } from "./shared";
import { useSiteTexts } from "./session";
import { type Line, TranscriptLine, when } from "./deleted-chats";

type Chat = {
  id: string;
  customerName: string;
  otherName: string;
  courier: boolean;
  lastAt: string | null;
  messages: number;
  voices: number;
  images: number;
  deleted: boolean;
};

/**
 * الإدارة ← «كل المحادثات» (قرار المالك 2026-12-08): اطلاع على أي محادثة بنصها وصوتها وصورها،
 * بصلاحية مستقلة. كل فتح يُسجَّل في «سجل النشاطات» باسم من فتحه.
 */
export function AllChatsAdmin() {
  const { tx } = useSiteTexts();
  const [list, setList] = useState<Chat[] | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState("");
  const [lines, setLines] = useState<Record<string, Line[]>>({});
  const [error, setError] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      api<{ chats: Chat[] }>(
        `/api/admin/chats?q=${encodeURIComponent(query.trim())}`,
      )
        .then((d) => setList(d.chats))
        .catch((e) => setError((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);
  async function toggle(id: string) {
    if (open === id) return setOpen("");
    setOpen(id);
    if (lines[id]) return;
    try {
      const d = await api<{ messages: Line[] }>(
        `/api/admin/chats/${encodeURIComponent(id)}`,
      );
      setLines((l) => ({ ...l, [id]: d.messages }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section aria-label={tx("adminChats.title")}>
      <h2>{tx("adminChats.title")}</h2>
      <p className={s.muted}>{tx("adminChats.intro")}</p>
      <label className={s.field}>
        <span>{tx("adminChats.search")}</span>
        <input
          type="search"
          value={query}
          maxLength={80}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <Message error={error} />
      {list === null && !error ? (
        <p role="status">{tx("adminChats.loading")}</p>
      ) : list?.length ? (
        <ul className={s.courierList}>
          {list.map((d) => (
            <li key={d.id} className={s.card}>
              <h3>
                {d.otherName} ↔ {d.customerName}
              </h3>
              <p className={s.muted}>
                {tx("adminChats.counts", {
                  messages: d.messages,
                  voices: d.voices,
                  images: d.images,
                })}
                {d.lastAt && ` · ${when(d.lastAt)}`}
                {d.courier && ` · ${tx("adminChats.courier")}`}
                {d.deleted && ` · ${tx("adminChats.deleted")}`}
              </p>
              <button
                type="button"
                className={s.buttonSecondary}
                aria-expanded={open === d.id}
                onClick={() => toggle(d.id)}
              >
                {open === d.id ? tx("adminChats.hide") : tx("adminChats.show")}
              </button>
              {open === d.id && (
                <ol
                  className="contract-transcript"
                  aria-label={`${d.otherName} ↔ ${d.customerName}`}
                >
                  {(lines[d.id] ?? []).map((m) => (
                    <TranscriptLine key={m.id} m={m} />
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.notice}>{tx("adminChats.empty")}</p>
      )}
    </section>
  );
}
