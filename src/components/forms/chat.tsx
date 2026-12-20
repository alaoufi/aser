"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AccountShell,
  Guard,
  api,
  isFamilyAccount,
  useSession,
} from "./shared";
import c from "./chat.module.css";
import { UNREAD_REFRESH } from "@/components/public/message-alert";
import { onLive } from "./live";
import { CHAT_SENT_EVENT } from "@/components/public/order-receipt-event";
import { chime } from "@/lib/chime";
import { CHAT_HEAD_ACTION, ChatOrders } from "./chat-orders";
import { useSiteTexts } from "./session";
import { ReceiptCard } from "./receipt-card";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";

/** الطرف الآخر في المحادثة، ويحدد تبويبها. */
type Kind = "family" | "courier" | "customer";
const kindLabels: Record<Kind, SiteTextKey> = {
  family: "x.account.chat.tab.family",
  courier: "x.account.chat.tab.courier",
  customer: "x.account.chat.tab.customer",
};
type Summary = {
  id: string;
  side: "customer" | "producer";
  kind?: Kind;
  title: string;
  preview: string | null;
  lastAt: string;
  unread: number;
};
type Message = {
  id: string;
  body: string;
  mine: boolean;
  createdAt: string;
  /** مدة الرسالة الصوتية بالميلي ثانية؛ غيابها يعني رسالة نصية. */
  voiceMs?: number | null;
  /** أبعاد الصورة إن كانت الرسالة صورة. */
  image?: { width: number; height: number } | null;
  /** سند (صورة أو PDF) إن كانت الرسالة سندًا. */
  receipt?: {
    mime: string;
    name: string;
    size: number;
    width: number | null;
    height: number | null;
  } | null;
  /** تظهر فورًا قبل رد الخادم (🕓)، ثم تُستبدل بالرسالة المحفوظة. */
  pending?: boolean;
};
/** آخر ما عُرض من كل محادثة ومن القائمة: يفتح فورًا ثم يتحدّث في الخلفية. */
const threadCache = new Map<string, Thread>();
let listCache: Summary[] | null = null;
/** طلب القائمة الجاري يتشاركه من يطلبها معه: عند فتح الصفحة كان يُرسل مرتين (قبل معرفة الحساب وبعدها). */
let listRequest: Promise<{ conversations: Summary[] }> | null = null;
const fetchList = () => {
  if (!listRequest) {
    const p = api<{ conversations: Summary[] }>("/api/conversations");
    listRequest = p;
    const done = () => {
      if (listRequest === p) listRequest = null;
    };
    p.then(done, done);
  }
  return listRequest;
};
/**
 * أحدث المحادثات تُحمَّل مسبقًا في الخلفية (دون تعليمها مقروءة)، فتفتح فورًا عند الضغط
 * ثم تُحدَّث وتُعلَّم مقروءة كالمعتاد. مرة واحدة لكل محادثة.
 */
const preloading = new Set<string>();
function preloadThreads(list: Summary[]) {
  for (const x of list.slice(0, 4)) {
    if (threadCache.has(x.id) || preloading.has(x.id)) continue;
    preloading.add(x.id);
    api<Thread>(`/api/conversations/${encodeURIComponent(x.id)}?read=0`)
      .then((d) => {
        if (!threadCache.has(x.id)) threadCache.set(x.id, d);
      })
      .catch(() => {})
      .finally(() => preloading.delete(x.id));
  }
}
/** يجمع تحديثات متقاربة (رسالة وقراءة معًا) في طلب واحد. */
function debounce(fn: () => void, ms = 250) {
  let t: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    if (t) clearTimeout(t);
    t = setTimeout(fn, ms);
  };
  run.cancel = () => t && clearTimeout(t);
  return run;
}
/** الحد الأقصى للرسالة الصوتية: دقيقتان. */
const VOICE_LIMIT = 120_000;
const clock = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
type Thread = {
  conversation: {
    id: string;
    title: string;
    side: "customer" | "producer";
    kind?: Kind;
    producerSlug: string | null;
    blocked?: boolean;
    blockedByMe?: boolean;
    otherReadAt?: string;
    otherDeliveredAt?: string;
  };
  messages: Message[];
};

const time = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  }).format(new Date(iso));
const day = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Riyadh",
  }).format(new Date(iso));
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join(" ");

export function Messages() {
  const session = useSession();
  const { tx, txb } = useTx();
  const params = useSearchParams();
  const router = useRouter();
  const openId = params.get("c") ?? "";
  // رسالة مقترحة من رابط (مثل «أنا في منطقة… هل يمكن التوصيل؟»): تُكتب في الخانة ولا تُرسل حتى يرسلها العضو.
  const suggested = (params.get("text") ?? "").slice(0, 1000);
  const [list, setList] = useState<Summary[] | null>(() => listCache);
  // تبويبات المحادثات بحسب الحساب: العميل (الأسر والمندوبين)، والأسرة (العملاء والمندوبين)،
  // والمندوب (الأسر والعملاء).
  const tabs: Kind[] =
    session.user?.role === "courier"
      ? ["family", "customer"]
      : isFamilyAccount(session.user)
        ? ["customer", "courier"]
        : ["family", "courier"];
  const [chosenTab, setTab] = useState<Kind | null>(null);
  const openKind = list?.find((x) => x.id === openId)?.kind;
  const tab: Kind =
    chosenTab ??
    (openKind && tabs.includes(openKind) ? openKind : undefined) ??
    // يبدأ بالتبويب الذي فيه رسائل جديدة، وإلا بأول تبويب فيه محادثات.
    tabs.find((k) =>
      list?.some((x) => (x.kind ?? "family") === k && x.unread > 0),
    ) ??
    tabs.find((k) => list?.some((x) => (x.kind ?? "family") === k)) ??
    tabs[0];
  const kindOf = (x: Summary): Kind => {
    const k = x.kind ?? "family";
    // نوع لا تبويب له في هذا الحساب يظهر في التبويب الأول.
    return tabs.includes(k) ? k : tabs[0];
  };
  const shown = list?.filter((x) => kindOf(x) === tab) ?? null;
  // فتح محادثة من رابط أو تنبيه ينقل لتبويبها.
  useEffect(() => {
    if (openId) setTab(null);
  }, [openId]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // تحميل القائمة يبدأ فورًا مع فحص الجلسة لا بعده، فلا ينتظر المستخدم طلبين متتاليين.
  const signedOut = session.ready && !session.user;
  useEffect(() => {
    if (signedOut) return;
    let active = true;
    const load = () =>
      fetchList()
        .then((d) => {
          if (!active) return;
          listCache = d.conversations;
          setList(d.conversations);
          preloadThreads(d.conversations);
        })
        .catch((e) => {
          if (active && session.ready) setError((e as Error).message);
        });
    load();
    const later = debounce(load);
    const timer = setInterval(load, 30000);
    const off = onLive(later);
    return () => {
      active = false;
      later.cancel();
      clearInterval(timer);
      off();
    };
  }, [signedOut, session.user?.id]);
  // على الجوال تثبت المحادثة المفتوحة بين ترويسة الموقع والقائمة السفلية مثل واتساب: الرأس (اسم الطرف)
  // لا يتحرك، والرسائل وحدها تتمرر (طلب المالك 2026-12-16). تُقاس الترويسة والقائمة لأن ارتفاعهما يتغير
  // بحجم الخط في الجهاز.
  useEffect(() => {
    if (!openId) return;
    const root = document.documentElement;
    const measure = () => {
      const head = document.querySelector(".site-header");
      const nav = document.querySelector(".bottom-nav");
      const top = head ? Math.max(0, head.getBoundingClientRect().bottom) : 0;
      const bottom =
        nav && getComputedStyle(nav).position === "fixed"
          ? Math.max(0, innerHeight - nav.getBoundingClientRect().top)
          : 0;
      root.style.setProperty("--chat-top", `${Math.round(top)}px`);
      root.style.setProperty("--chat-bottom", `${Math.round(bottom)}px`);
    };
    measure();
    const later = () => requestAnimationFrame(measure);
    addEventListener("resize", later);
    visualViewport?.addEventListener("resize", later);
    const t = setTimeout(measure, 400);
    return () => {
      clearTimeout(t);
      removeEventListener("resize", later);
      visualViewport?.removeEventListener("resize", later);
      root.style.removeProperty("--chat-top");
      root.style.removeProperty("--chat-bottom");
    };
  }, [openId]);
  const open = (id: string) => {
    // فتح محادثة يقرؤها: تختفي شارتها فورًا دون انتظار إعادة تحميل القائمة.
    setList((l) => l && l.map((x) => (x.id === id ? { ...x, unread: 0 } : x)));
    setNotice("");
    router.push(id ? `/messages?c=${encodeURIComponent(id)}` : "/messages");
  };
  const removed = (id: string) => {
    setList((l) => {
      const next = l ? l.filter((x) => x.id !== id) : l;
      listCache = next;
      return next;
    });
    threadCache.delete(id);
    setNotice(txb("x.account.chat.deletedNotice"));
    router.push("/messages");
  };
  return (
    // صفحة المحادثات بلا سطر روابط الحساب ولا فراغ علوي: الرسائل والقائمة في الرأس أصلًا.
    <AccountShell navigation={false} compact>
      {session.ready && <Guard {...session} />}
      {!signedOut && !session.error && (
        <div className={c.app} data-open={openId ? "true" : "false"}>
          <aside
            className={c.list}
            aria-label={txb("x.account.chat.listTitle")}
          >
            <div className={c.listHead}>
              <h1>{txb("x.account.chat.listTitle")}</h1>
            </div>
            <div
              className={c.tabs}
              role="tablist"
              aria-label={txb("x.account.chat.tabsAria")}
            >
              {tabs.map((k) => {
                const unread = (list ?? [])
                  .filter((x) => kindOf(x) === k)
                  .reduce((n, x) => n + x.unread, 0);
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    className={c.tab}
                    onClick={() => setTab(k)}
                  >
                    {txb(kindLabels[k])}
                    {unread > 0 && (
                      <span className={c.unread}>
                        {unread}
                        <span className="sr-only">
                          {" "}
                          {txb("x.account.chat.unreadTab")}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {error && <p className={c.error}>{error}</p>}
            {notice && (
              <p role="status" className={c.safetyNotice}>
                {notice}
              </p>
            )}
            {shown === null ? (
              <p role="status" className={c.empty}>
                {txb("x.account.chat.loadingList")}
              </p>
            ) : shown.length === 0 ? (
              <p className={c.empty}>
                {tab === "family" ? (
                  <>
                    {txb("x.account.chat.empty.family")}{" "}
                    <Link href="/producers">
                      {txb("x.account.chat.empty.familyLink")}
                    </Link>
                  </>
                ) : tab === "courier" ? (
                  <>
                    {txb("x.account.chat.empty.courier")}{" "}
                    <Link href="/couriers">
                      {txb("x.account.chat.empty.courierLink")}
                    </Link>
                  </>
                ) : (
                  txb("x.account.chat.empty.customer")
                )}
              </p>
            ) : (
              shown.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={c.item}
                  aria-current={x.id === openId}
                  onClick={() => open(x.id)}
                >
                  <span className={c.avatar} aria-hidden="true">
                    {initials(x.title)}
                  </span>
                  <span className={c.itemText}>
                    <span className={c.itemTop}>
                      <strong>{x.title}</strong>
                      <time dateTime={x.lastAt}>{time(x.lastAt)}</time>
                    </span>
                    <span className={c.itemTop}>
                      <span className={c.preview}>
                        {x.preview ?? txb("x.account.chat.startPreview")}
                      </span>
                      {x.unread > 0 && (
                        <span className={c.unread}>
                          {x.unread}
                          <span className="sr-only">
                            {" "}
                            {txb("x.account.chat.unreadItem")}
                          </span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))
            )}
          </aside>
          <section
            className={c.thread}
            aria-label={txb("x.account.chat.threadAria")}
          >
            {openId ? (
              <Conversation
                key={openId}
                id={openId}
                initialDraft={suggested}
                onBack={() => open("")}
                onDeleted={() => removed(openId)}
              />
            ) : (
              <p className={c.empty}>{tx("x.account.chat.choose")}</p>
            )}
          </section>
        </div>
      )}
    </AccountShell>
  );
}

function Conversation({
  id,
  initialDraft = "",
  onBack,
  onDeleted,
}: {
  id: string;
  initialDraft?: string;
  onBack: () => void;
  onDeleted: () => void;
}) {
  // من الذاكرة فورًا إن فُتحت سابقًا، ثم تُحدَّث في الخلفية.
  const [thread, setThread] = useState<Thread | null>(
    () => threadCache.get(id) ?? null,
  );
  // حذفها الطرف الآخر وهي مفتوحة.
  const [gone, setGone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(initialDraft);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [recording, setRecording] = useState(false);
  const { tx, txb } = useSiteTexts();
  const [notice, setNotice] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  // قائمة الثلاث نقط تُغلق بلمس أي مكان خارجها أو بزر Esc (طلب المالك 2026-12-18).
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") el.open = false;
      } else if (!el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const input = useRef<HTMLTextAreaElement>(null);
  const composer = useRef<HTMLFormElement>(null);
  /** حقل الكتابة يتمدد مع الرسالة حتى ستة أسطر تقريبًا ثم يمرّر. */
  const grow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  };
  async function moderate(body: Record<string, unknown>) {
    setError("");
    try {
      const r = await api<{
        blocked: boolean;
        blockedByMe: boolean;
        reported?: boolean;
      }>(`/api/conversations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setThread((t) =>
        t
          ? {
              ...t,
              conversation: {
                ...t.conversation,
                blocked: r.blocked,
                blockedByMe: r.blockedByMe,
              },
            }
          : t,
      );
      setNotice(
        r.reported
          ? txb("x.account.chat.notice.reported")
          : r.blocked
            ? txb("x.account.chat.notice.blocked")
            : txb("x.account.chat.notice.unblocked"),
      );
      setReporting(false);
      setConfirmBlock(false);
      if (menu.current) menu.current.open = false;
    } catch (e) {
      setError((e as Error).message);
    }
  }
  // دمج بلا تكرار ومرتب بالوقت: رسالة وصلت متأخرة تأخذ مكانها الصحيح.
  const merge = (incoming: Message[]) =>
    setThread((t) => {
      if (!t) return t;
      const seen = new Set(t.messages.map((m) => m.id));
      const fresh = incoming.filter((m) => !seen.has(m.id));
      if (!fresh.length) return t;
      // رسالة من الطرف الآخر والمحادثة مفتوحة: نغمة واحدة (طلب المالك 2026-12-09).
      if (fresh.some((m) => !m.mine)) chime([880]);
      const messages = [...t.messages, ...fresh].sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
      );
      return { ...t, messages };
    });
  useEffect(() => {
    let active = true;
    api<Thread>(`/api/conversations/${encodeURIComponent(id)}`)
      .then((d) => {
        if (!active) return;
        setThread(d);
        // على الجوال: إظهار حقل الكتابة كاملًا عند فتح المحادثة.
        requestAnimationFrame(() =>
          composer.current?.scrollIntoView({ block: "nearest" }),
        );
        // قُرئت المحادثة: تحدّث شارة الرسائل الجديدة فورًا.
        window.dispatchEvent(new Event(UNREAD_REFRESH));
      })
      .catch((e) => {
        if (!active) return;
        if ((e as { status?: number }).status === 404 && threadCache.has(id))
          setGone(true);
        setError((e as Error).message);
        threadCache.delete(id);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (thread) threadCache.set(id, thread);
  }, [id, thread]);
  const last = thread?.messages.at(-1)?.createdAt;
  useEffect(() => {
    if (!thread) return;
    const refresh = () => {
      // نافذة تداخل دقيقة قبل آخر رسالة: لا تضيع رسالة الطرف الآخر إن سبقت رسالتي بلحظة.
      const params = new URLSearchParams();
      if (last)
        params.set("after", new Date(Date.parse(last) - 60_000).toISOString());
      // لا تُعلَّم مقروءة والصفحة مخفية؛ تُقرأ عند العودة إليها.
      if (document.visibilityState !== "visible") params.set("read", "0");
      const q = params.size ? `?${params}` : "";
      api<Thread>(`/api/conversations/${encodeURIComponent(id)}${q}`)
        .then((d) => {
          merge(d.messages);
          // تحديث علامات الوصول والقراءة لرسائلي السابقة.
          setThread((t) =>
            t
              ? {
                  ...t,
                  conversation: {
                    ...t.conversation,
                    otherReadAt: d.conversation.otherReadAt,
                    otherDeliveredAt: d.conversation.otherDeliveredAt,
                  },
                }
              : t,
          );
        })
        .catch((e) => {
          // حُذفت المحادثة من الطرف الآخر وهي مفتوحة.
          if ((e as { status?: number }).status === 404) {
            setGone(true);
            threadCache.delete(id);
          }
        });
    };
    // الرسائل والقراءة تصل لحظيًا، والتحديث كل 20 ثانية احتياط عند انقطاع البث.
    const later = debounce(refresh);
    const timer = setInterval(refresh, 20000);
    const off = onLive((e) => {
      if (e.c === id || e.type === "sync") later();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    // رسالة أُرسلت من خارج حقل الكتابة (مثل «أرسل موقعي» في شريط الطلبات): تظهر فورًا.
    window.addEventListener(CHAT_SENT_EVENT, later);
    return () => {
      later.cancel();
      clearInterval(timer);
      window.removeEventListener(CHAT_SENT_EVENT, later);
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, Boolean(thread), last]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [thread?.messages.length]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setError("");
    // تظهر الرسالة فورًا بعلامة 🕓، ويُفرَّغ الحقل دون انتظار الخادم.
    const temp: Message = {
      id: `pending-${Date.now()}`,
      body,
      mine: true,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    merge([temp]);
    setDraft("");
    requestAnimationFrame(() => grow(input.current));
    try {
      const m = await api<Message>(
        `/api/conversations/${encodeURIComponent(id)}`,
        { method: "POST", body: JSON.stringify({ body }) },
      );
      setThread((t) =>
        t
          ? {
              ...t,
              messages: t.messages.filter((x) => x.id !== temp.id),
            }
          : t,
      );
      merge([m]);
    } catch (err) {
      // لم تُرسل: تُزال وتعود للحقل كما كُتبت.
      setThread((t) =>
        t ? { ...t, messages: t.messages.filter((x) => x.id !== temp.id) } : t,
      );
      setDraft((d) => d || body);
      setError((err as Error).message);
    }
  }
  if (gone)
    return (
      <p role="status" className={c.empty}>
        {txb("x.account.chat.gone")}{" "}
        <button type="button" className={c.goneBack} onClick={onBack}>
          {txb("x.account.chat.goneBack")}
        </button>
      </p>
    );
  if (error && !thread) return <p className={c.error}>{error}</p>;
  if (!thread)
    return (
      <p role="status" className={c.empty}>
        {txb("x.account.chat.opening")}
      </p>
    );
  let lastDay = "";
  return (
    <>
      <div className={c.threadHead}>
        <button
          type="button"
          className={c.back}
          onClick={onBack}
          aria-label={txb("x.account.chat.backAria")}
        >
          →
        </button>
        <span className={c.avatar} aria-hidden="true">
          {initials(thread.conversation.title)}
        </span>
        <h2>
          {thread.conversation.side === "customer" &&
          thread.conversation.producerSlug ? (
            <Link
              href={`/producers/${encodeURIComponent(thread.conversation.producerSlug ?? "")}`}
              style={{ color: "inherit" }}
            >
              {thread.conversation.title}
            </Link>
          ) : (
            thread.conversation.title
          )}
        </h2>
        <span id={CHAT_HEAD_ACTION} className={c.headAction} />
        <details className={c.safety} ref={menu} data-keep-open>
          <summary aria-label={txb("x.account.chat.menuAria")}>⋮</summary>
          <div className={c.safetyMenu}>
            <button
              type="button"
              onClick={() => {
                setReporting(true);
                if (menu.current) menu.current.open = false;
              }}
            >
              {txb("x.account.chat.report")}
            </button>
            {thread.conversation.blockedByMe ? (
              <button
                type="button"
                onClick={() => moderate({ action: "unblock" })}
              >
                {txb("x.account.chat.unblock")}
              </button>
            ) : (
              !thread.conversation.blocked && (
                <button
                  type="button"
                  onClick={() => {
                    // الحظر بعد تأكيد صريح، لا من ضغطة واحدة.
                    setReporting(false);
                    setConfirmBlock(true);
                    if (menu.current) menu.current.open = false;
                  }}
                >
                  {txb("x.account.chat.block")}
                </button>
              )
            )}
            <button
              type="button"
              className={c.menuDanger}
              onClick={() => {
                setReporting(false);
                setConfirmBlock(false);
                setConfirmDelete(true);
                if (menu.current) menu.current.open = false;
              }}
            >
              {txb("x.account.chat.delete")}
            </button>
          </div>
        </details>
      </div>
      {confirmDelete && (
        <div
          className={c.report}
          role="alertdialog"
          aria-labelledby="chat-delete-title"
          aria-describedby="chat-delete-text"
        >
          <strong id="chat-delete-title">
            {txb("x.account.chat.deleteAsk.title", {
              name: thread.conversation.title,
            })}
          </strong>
          <p id="chat-delete-text">
            {tx("x.account.chat.deleteAsk.body", {
              name: thread.conversation.title,
            })}
          </p>
          <div className={c.reportActions}>
            <button
              type="button"
              className={c.danger}
              autoFocus
              onClick={async () => {
                setError("");
                try {
                  await api(`/api/conversations/${encodeURIComponent(id)}`, {
                    method: "DELETE",
                  });
                  threadCache.delete(id);
                  onDeleted();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {txb("x.account.chat.deleteAsk.yes")}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)}>
              {txb("x.account.chat.back")}
            </button>
          </div>
        </div>
      )}
      {confirmBlock && (
        <div
          className={c.report}
          role="alertdialog"
          aria-labelledby="chat-block-title"
          aria-describedby="chat-block-text"
        >
          <strong id="chat-block-title">
            {txb("x.account.chat.blockAsk.title", {
              name: thread.conversation.title,
            })}
          </strong>
          <p id="chat-block-text">{tx("x.account.chat.blockAsk.body")}</p>
          <div className={c.reportActions}>
            <button
              type="button"
              className={c.danger}
              autoFocus
              onClick={() => moderate({ action: "block" })}
            >
              {txb("x.account.chat.blockAsk.yes")}
            </button>
            <button type="button" onClick={() => setConfirmBlock(false)}>
              {txb("x.account.chat.back")}
            </button>
          </div>
        </div>
      )}
      {reporting && (
        <form
          className={c.report}
          aria-label={txb("x.account.chat.report")}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            moderate({
              action: "report",
              reason: String(f.get("reason") ?? ""),
              block: f.get("block") === "on",
            });
          }}
        >
          <label htmlFor="chat-report-reason">
            {txb("x.account.chat.reportReason")}
          </label>
          <textarea
            id="chat-report-reason"
            name="reason"
            minLength={10}
            maxLength={1000}
            required
            rows={3}
          />
          <label className={c.reportBlock}>
            <input type="checkbox" name="block" defaultChecked />{" "}
            {txb("x.account.chat.reportBlock")}
          </label>
          <div className={c.reportActions}>
            <button type="submit">{txb("x.account.chat.reportSend")}</button>
            <button type="button" onClick={() => setReporting(false)}>
              {txb("x.account.chat.cancel")}
            </button>
          </div>
        </form>
      )}
      {notice && (
        <p role="status" className={c.safetyNotice}>
          {notice}
        </p>
      )}
      {/* الطلب داخل المحادثة (قرار المالك 2026-11-27): محادثات الأسر المنتجة فقط. */}
      {thread.conversation.producerSlug && (
        <ChatOrders conversationId={id} refreshKey={last} />
      )}
      <div className={c.messages} aria-live="polite">
        {thread.messages.length === 0 && (
          <p className={c.day}>{tx("x.account.chat.first")}</p>
        )}
        {thread.messages.map((m) => {
          const d = day(m.createdAt);
          const label = d !== lastDay ? d : null;
          lastDay = d;
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {label && <p className={c.day}>{label}</p>}
              <p className={`${c.bubble} ${m.mine ? c.mine : ""}`}>
                {m.voiceMs != null ? (
                  <span className={c.voice}>
                    {/* biome-ignore lint/a11y/useMediaCaption: تسجيل صوتي بين طرفي المحادثة لا يوجد له نص مكتوب؛ مدته معروضة بجانبه */}
                    <audio
                      controls
                      preload="none"
                      src={`/api/conversations/${encodeURIComponent(id)}/voice/${encodeURIComponent(m.id)}`}
                      aria-label={txb("x.account.chat.voiceAria", {
                        time: clock(m.voiceMs),
                      })}
                    />
                    <small>🎤 {clock(m.voiceMs)}</small>
                  </span>
                ) : m.receipt ? (
                  <ReceiptCard
                    src={`/api/conversations/${encodeURIComponent(id)}/receipt/${encodeURIComponent(m.id)}`}
                    receipt={m.receipt}
                    caption={m.body}
                  />
                ) : m.image ? (
                  <span className={c.photo}>
                    <a
                      href={`/api/conversations/${encodeURIComponent(id)}/image/${encodeURIComponent(m.id)}`}
                      target="_blank"
                      rel="noopener"
                    >
                      {/* biome-ignore lint/performance/noImgElement: صورة خاصة بطرفي المحادثة لا تمر بمحسّن الصور العام */}
                      <img
                        src={`/api/conversations/${encodeURIComponent(id)}/image/${encodeURIComponent(m.id)}`}
                        width={m.image.width}
                        height={m.image.height}
                        loading="lazy"
                        alt={tx("chat.image.alt")}
                      />
                    </a>
                    {m.body !== tx("chat.image.body") && m.body}
                  </span>
                ) : (
                  m.body
                )}
                <span className={c.meta}>
                  <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
                  {m.mine && m.pending ? (
                    <span
                      className={c.ticks}
                      role="img"
                      aria-label={txb("x.account.chat.sendingTick")}
                      title={txb("x.account.chat.sendingTick")}
                    >
                      🕓
                    </span>
                  ) : (
                    m.mine && (
                      <Ticks
                        at={m.createdAt}
                        read={thread.conversation.otherReadAt}
                        delivered={thread.conversation.otherDeliveredAt}
                      />
                    )
                  )}
                </span>
              </p>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      {error && <p className={c.error}>{error}</p>}
      {thread.conversation.blocked ? (
        <p className={c.blockedNote}>
          {thread.conversation.blockedByMe
            ? txb("x.account.chat.blockedByMe")
            : txb("x.account.chat.blockedOther")}
        </p>
      ) : (
        <form className={c.composer} onSubmit={send} ref={composer}>
          <label className="sr-only" htmlFor="chat-message">
            {txb("x.account.chat.write")}
          </label>
          <textarea
            hidden={recording}
            id="chat-message"
            rows={1}
            maxLength={2000}
            placeholder={txb("x.account.chat.write")}
            value={draft}
            ref={input}
            onChange={(e) => {
              setDraft(e.target.value);
              grow(e.currentTarget);
            }}
            onKeyDown={(e) => {
              // الإدخال يبدأ سطرًا جديدًا؛ الإرسال بالزر (أو Ctrl/⌘ + الإدخال).
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {!recording && (
            // الصورة والسند فوق بعض، فيتسع حقل الكتابة وهو الأساس (طلب المالك 2026-12-17).
            <div className={c.attachStack}>
              {(["image", "receipt"] as const).map((kind) => (
                <AttachPicker
                  key={kind}
                  kind={kind}
                  id={id}
                  caption={draft}
                  onError={setError}
                  onSent={(m) => {
                    setDraft("");
                    merge([m]);
                  }}
                />
              ))}
            </div>
          )}
          {!draft.trim() && (
            <VoiceRecorder
              id={id}
              onRecording={setRecording}
              onError={setError}
              onSent={(m) => merge([m])}
            />
          )}
          <button
            className={c.send}
            hidden={!draft.trim()}
            disabled={busy || !draft.trim()}
            aria-label={txb("x.account.chat.sendAria")}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              style={{ transform: "scaleX(-1)" }}
            >
              <path d="M2 21l21-9L2 3v7l15 2-15 2z" />
            </svg>
          </button>
        </form>
      )}
    </>
  );
}

/** يصغّر الصورة في المتصفح (1600 بكسل، JPEG) قبل رفعها، فيسرع الرفع على الجوال. */
async function shrinkImage(file: File): Promise<Blob> {
  if (typeof createImageBitmap === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.85),
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    // صيغة لا يقرؤها المتصفح (مثل HEIC في بعض المتصفحات): يُرسل الأصل ويحكم الخادم.
    return file;
  }
}

/** نوعا المرفق من زر في خانة الكتابة: صورة (تُصغَّر) أو سند (بدقته الأصلية، صورة أو PDF). */
const ATTACH = {
  image: {
    path: "image",
    accept: "image/jpeg,image/png,image/webp,image/*",
    button: "chat.image.button",
    sending: "chat.image.sending",
    icon: "M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5z",
  },
  receipt: {
    path: "receipt",
    accept: "image/jpeg,image/png,image/webp,application/pdf,image/*",
    button: "chat.receipt.button",
    sending: "chat.receipt.sending",
    // ورقة سند بسطور وطرف مسنّن.
    icon: "M6 2h12v20l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 22zm3 5v2h6V7zm0 4v2h6v-2zm0 4v2h4v-2z",
  },
} as const;

/**
 * إرسال صورة (طلب المالك 2026-12-08) أو سند (2026-12-12): ما في حقل الكتابة يُرسل تعليقًا عليه.
 * الصورة تُصغَّر في المتصفح ثم يعيد الخادم معالجتها؛ السند يُرفع كما هو بدقته (حتى 10 ميجابايت)
 * والخادم يحذف بيانات الصورة المخفية فقط. لا يراه إلا طرفا المحادثة.
 */
function AttachPicker({
  kind,
  id,
  caption,
  onError,
  onSent,
}: {
  kind: keyof typeof ATTACH;
  id: string;
  caption: string;
  onError: (message: string) => void;
  onSent: (message: Message) => void;
}) {
  const { tx } = useSiteTexts();
  const a = ATTACH[kind];
  const [sending, setSending] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  async function pick(chosen: File | undefined) {
    if (!chosen) return;
    onError("");
    setSending(true);
    try {
      const form = new FormData();
      if (kind === "image")
        form.append("file", await shrinkImage(chosen), "image");
      else form.append("file", chosen, chosen.name);
      if (caption.trim()) form.append("caption", caption.trim());
      onSent(
        await api<Message>(
          `/api/conversations/${encodeURIComponent(id)}/${a.path}`,
          { method: "POST", body: form },
        ),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSending(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <>
      <input
        ref={file}
        type="file"
        accept={a.accept}
        hidden
        data-testid={`chat-${kind}-input`}
        onChange={(e) => pick(e.currentTarget.files?.[0])}
      />
      <button
        type="button"
        className={c.attach}
        onClick={() => file.current?.click()}
        disabled={sending}
        aria-label={sending ? tx(a.sending) : tx(a.button)}
        title={tx(a.button)}
      >
        {sending ? (
          <span className={c.recDot} aria-hidden="true" />
        ) : (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d={a.icon} />
          </svg>
        )}
      </button>
    </>
  );
}

/**
 * التسجيل الصوتي: ضغطة على الميكروفون تبدأ التسجيل (حتى دقيقتين)، ثم «إرسال» أو «إلغاء».
 * يتوقف ويُرسل تلقائيًا عند الحد. الميكروفون يُغلق فور الانتهاء.
 */
function VoiceRecorder({
  id,
  onRecording,
  onError,
  onSent,
}: {
  id: string;
  onRecording: (on: boolean) => void;
  onError: (message: string) => void;
  onSent: (message: Message) => void;
}) {
  const { txb } = useTx();
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const [elapsed, setElapsed] = useState(0);
  const active = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    cancel: boolean;
    timer: number;
  } | null>(null);
  useEffect(
    () => () => {
      // مغادرة المحادثة أثناء التسجيل: يُلغى ويُغلق الميكروفون.
      const r = active.current;
      if (!r) return;
      r.cancel = true;
      clearInterval(r.timer);
      if (r.recorder.state !== "inactive") r.recorder.stop();
      for (const t of r.stream.getTracks()) t.stop();
    },
    [],
  );
  async function start() {
    onError("");
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      onError(txb("x.account.chat.voice.unsupported"));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError(txb("x.account.chat.voice.denied"));
      return;
    }
    const mimeType = [
      "audio/webm;codecs=opus",
      "audio/mp4",
      "audio/ogg;codecs=opus",
    ].find((t) => MediaRecorder.isTypeSupported?.(t));
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: 32000,
    });
    const chunks: Blob[] = [];
    const started = Date.now();
    const r = { recorder, stream, cancel: false, timer: 0 };
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = async () => {
      clearInterval(r.timer);
      for (const t of stream.getTracks()) t.stop();
      active.current = null;
      const duration = Math.min(Date.now() - started, VOICE_LIMIT);
      if (r.cancel) {
        setState("idle");
        onRecording(false);
        return;
      }
      if (duration < 1000) {
        setState("idle");
        onRecording(false);
        onError(txb("x.account.chat.voice.tooShort"));
        return;
      }
      setState("sending");
      const form = new FormData();
      form.append(
        "file",
        new Blob(chunks, {
          type: recorder.mimeType || mimeType || "audio/webm",
        }),
        "voice",
      );
      form.append("duration", String(duration));
      try {
        onSent(
          await api<Message>(
            `/api/conversations/${encodeURIComponent(id)}/voice`,
            { method: "POST", body: form },
          ),
        );
      } catch (e) {
        onError((e as Error).message);
      } finally {
        setState("idle");
        onRecording(false);
      }
    };
    recorder.start(250);
    r.timer = window.setInterval(() => {
      const d = Date.now() - started;
      setElapsed(d);
      if (d >= VOICE_LIMIT && recorder.state === "recording") recorder.stop();
    }, 200);
    active.current = r;
    setElapsed(0);
    setState("recording");
    onRecording(true);
  }
  const finish = (cancel: boolean) => {
    const r = active.current;
    if (!r) return;
    r.cancel = cancel;
    if (r.recorder.state !== "inactive") r.recorder.stop();
  };
  if (state === "idle")
    return (
      <button
        type="button"
        className={c.send}
        onClick={start}
        aria-label={txb("x.account.chat.voice.startAria")}
        title={txb("x.account.chat.voice.startTitle")}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12z" />
        </svg>
      </button>
    );
  return (
    <>
      <p className={c.recording} role="status">
        <span className={c.recDot} aria-hidden="true" />
        {state === "sending"
          ? txb("x.account.chat.voice.sending")
          : txb("x.account.chat.voice.recording", {
              elapsed: clock(elapsed),
              limit: clock(VOICE_LIMIT),
            })}
      </p>
      <button
        type="button"
        className={c.recCancel}
        onClick={() => finish(true)}
        disabled={state === "sending"}
      >
        {txb("x.account.chat.cancel")}
      </button>
      <button
        type="button"
        className={c.send}
        onClick={() => finish(false)}
        disabled={state === "sending"}
        aria-label={txb("x.account.chat.voice.sendAria")}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          style={{ transform: "scaleX(-1)" }}
        >
          <path d="M2 21l21-9L2 3v7l15 2-15 2z" />
        </svg>
      </button>
    </>
  );
}

/** علامات الرسالة كواتساب: ✓ أُرسلت، ✓✓ رمادي وصلت، ✓✓ أزرق قُرئت. */
function Ticks({
  at,
  read,
  delivered,
}: {
  at: string;
  read?: string;
  delivered?: string;
}) {
  const { txb } = useTx();
  const t = Date.parse(at);
  const state =
    read && Date.parse(read) >= t
      ? "read"
      : delivered && Date.parse(delivered) >= t
        ? "delivered"
        : "sent";
  const label =
    state === "read"
      ? txb("x.account.chat.tick.read")
      : state === "delivered"
        ? txb("x.account.chat.tick.delivered")
        : txb("x.account.chat.tick.sent");
  return (
    <span
      className={`${c.ticks} ${state === "read" ? c.ticksRead : ""}`}
      role="img"
      aria-label={label}
      title={label}
      data-state={state}
    >
      <svg viewBox="0 0 18 12" width="17" height="11" aria-hidden="true">
        <path
          d="M1 6.5 4.5 10 11 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {state !== "sent" && (
          <path
            d="M7.5 9.2 8.3 10 14.8 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </span>
  );
}

/** زر «مراسلة» من الطلب: صاحب الطلب يراسل الأسرة، والأسرة تراسل صاحب الطلب. */
export function OrderChatButton({
  orderId,
  label,
  className = "button",
  courier = false,
}: {
  orderId: string;
  label: string;
  className?: string;
  /** محادثة التوصيل: العميل مع مندوب طلبه، أو المندوب مع عميل الطلب. */
  courier?: boolean;
}) {
  const router = useRouter();
  const { txb } = useTx();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const d = await api<{ id: string }>("/api/conversations", {
              method: "POST",
              body: JSON.stringify(
                courier ? { delivery: orderId } : { order: orderId },
              ),
            });
            router.push(`/messages?c=${encodeURIComponent(d.id)}`);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? txb("x.account.chat.opening") : label}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

/** زر «مراسلة الأسرة المنتجة» في صفحة المنتج أو الأسرة. */
export function ChatButton({
  producerSlug,
  text,
  label,
  className = "button",
  hideForGuest = false,
}: {
  producerSlug: string;
  /** لا يظهر للزائر: حين يوجد زر «سجّل لمراسلة الأسرة» آخر في الصفحة نفسها. */
  hideForGuest?: boolean;
  /** رسالة تُرسل للأسرة فور فتح المحادثة، ثم يكمل العميل النقاش (قرار المالك 2026-12-07). */
  text?: string | ((button: HTMLButtonElement) => string);
  label?: string;
  className?: string;
}) {
  const session = useSession();
  const { txb } = useTx();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<boolean | null>(null);
  const role = session.user?.role;
  useEffect(() => {
    if (role !== "producer") {
      setOwn(false);
      return;
    }
    // الأسرة لا تراسل نفسها: لا يظهر الزر في صفحاتها هي.
    let active = true;
    api<{ slug: string | null }>("/api/producer/status")
      .then((d) => active && setOwn(d.slug === producerSlug))
      .catch(() => active && setOwn(false));
    return () => {
      active = false;
    };
  }, [role, producerSlug]);
  if (!session.ready) return null;
  if (session.user && own !== false) return null;
  if (!session.user && hideForGuest) return null;
  if (!session.user)
    return (
      <Link className={className} href="/login">
        {txb("x.account.chat.button.login")}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async (event) => {
          const body = (
            typeof text === "function" ? text(event.currentTarget) : text
          )
            ?.trim()
            .slice(0, 1000);
          setBusy(true);
          setError("");
          try {
            const d = await api<{ id: string }>("/api/conversations", {
              method: "POST",
              body: JSON.stringify({ producer: producerSlug }),
            });
            if (body)
              await api(`/api/conversations/${encodeURIComponent(d.id)}`, {
                method: "POST",
                body: JSON.stringify({ body }),
              });
            router.push(`/messages?c=${encodeURIComponent(d.id)}`);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy
          ? txb("x.account.chat.opening")
          : (label ?? txb("x.account.chat.button.default"))}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
