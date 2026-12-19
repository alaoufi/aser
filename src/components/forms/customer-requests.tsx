"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { telHref, whatsappHref } from "@/lib/phone-links";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { enterNext } from "./enter-next";
import { FolderTabs } from "./folder-tabs";
import { T, useTx } from "@/components/site-texts";
import {
  AccountShell,
  Guard,
  Message,
  api,
  isFamilyAccount,
  s,
  useSession,
} from "./shared";

/**
 * «طلبات العملاء» (قرار المالك 2026-11-22):
 *   - العميل: «اطلب» (زر + في القائمة السفلية) ينشر ما يريد، ويختار ما يظهر من اسمه وجواله وواتسابه
 *     (لا شيء منها يظهر بلا موافقته)، ويغلق طلبه متى شاء.
 *   - الأسرة المعتمدة: ترى الطلبات المفتوحة، وتفلترها بـ«منطقتي» و«مشابه لمنتجاتي»، وتراسل صاحب الطلب.
 */
type Req = {
  id: string;
  body: string;
  categoryName: string | null;
  cityName: string;
  people: number | null;
  neededOn: string | null;
  createdAt: string;
  status: "open" | "closed" | "expired";
  name: string | null;
  phone: string | null;
  whatsapp: string | null;
  mine: boolean;
};
type Option = { id: string; name: string };
const when = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    day: "numeric",
    month: "long",
  }).format(new Date(iso));

export function CustomerRequests({
  cities,
  categories,
}: {
  cities: (Option & { regionName: string })[];
  categories: Option[];
}) {
  const session = useSession();
  const family = isFamilyAccount(session.user);
  return (
    <AccountShell>
      <Guard {...session} />
      {session.user &&
        (family ? (
          <FamilyRequests cities={cities} categories={categories} />
        ) : session.user.role === "courier" ? (
          <p className={s.notice}>
            <T k="x.courier.requests.courierNotice" />
          </p>
        ) : (
          <CustomerSide cities={cities} categories={categories} />
        ))}
    </AccountShell>
  );
}

/**
 * الأسرة في «الطلبات» (قرار المالك 2026-11-26): ترى طلبات العملاء لتعرض عليهم، وتطلب هي
 * من الأسر الأخرى كأي عميل («اطلب من الأسر»؛ رابط مباشر /requests#ask).
 */
function FamilyRequests({
  cities,
  categories,
}: {
  cities: (Option & { regionName: string })[];
  categories: Option[];
}) {
  const { txb } = useTx();
  const [tab, setTab] = useState<"board" | "ask">("board");
  useEffect(() => {
    const fromHash = () => setTab(location.hash === "#ask" ? "ask" : "board");
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("popstate", fromHash);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener("popstate", fromHash);
    };
  }, []);
  return (
    <FolderTabs
      label={txb("asCustomer.requestsTabs")}
      tabs={[
        { id: "board", label: txb("asCustomer.board") },
        { id: "ask", label: txb("asCustomer.ask") },
      ]}
      active={tab}
      onSelect={(id) => {
        setTab(id as "board" | "ask");
        history.replaceState(
          null,
          "",
          id === "ask" ? "#ask" : location.pathname + location.search,
        );
      }}
    >
      {tab === "board" ? (
        <FamilyBoard />
      ) : (
        <CustomerSide cities={cities} categories={categories} />
      )}
    </FolderTabs>
  );
}

function RequestCard({ r, children }: { r: Req; children?: React.ReactNode }) {
  const { txb } = useTx();
  return (
    <li className={`${s.card} request-card`}>
      <p className="request-body">{r.body}</p>
      <p className={s.muted}>
        {[
          r.categoryName,
          r.cityName,
          r.people
            ? txb("x.courier.requests.card.people", { count: r.people })
            : null,
          r.neededOn
            ? txb("x.courier.requests.card.neededOn", {
                date: when(r.neededOn),
              })
            : null,
          txb("x.courier.requests.card.published", { date: when(r.createdAt) }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="request-who">
        {r.name ?? txb("x.courier.requests.card.anonymous")}
        {r.status === "closed" && (
          <span className="request-closed">
            {" "}
            · {txb("x.courier.requests.card.closed")}
          </span>
        )}
        {r.status === "expired" && (
          <span className="request-closed">
            {" "}
            · {txb("x.courier.requests.card.expired")}
          </span>
        )}
      </p>
      {children}
    </li>
  );
}

function CustomerSide({
  cities,
  categories,
}: {
  cities: (Option & { regionName: string })[];
  categories: Option[];
}) {
  const { txb } = useTx();
  const [list, setList] = useState<Req[] | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [showWa, setShowWa] = useState(false);
  const load = () =>
    api<{ requests: Req[] }>("/api/requests")
      .then((d) => setList(d.requests))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    if (new URLSearchParams(window.location.search).get("new") === "1")
      requestAnimationFrame(() =>
        document.getElementById("request-body")?.focus(),
      );
  }, []);
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/api/requests", {
        method: "POST",
        saved: txb("x.courier.requests.ask.toastPublished"),
        body: JSON.stringify({
          body: f.get("body"),
          categoryId: f.get("categoryId") || null,
          cityId: f.get("cityId"),
          people: f.get("people") || null,
          neededOn: f.get("neededOn") || null,
          showName: f.get("showName") === "on",
          showPhone: f.get("showPhone") === "on",
          showWhatsapp: f.get("showWhatsapp") === "on",
          whatsapp: f.get("whatsapp") || null,
        }),
      });
      form.reset();
      setShowWa(false);
      setSuccess(txb("x.courier.requests.ask.published"));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="requests-title">
      <h1 id="requests-title">
        <T k="x.courier.requests.ask.title" />
      </h1>
      <p className={s.muted}>
        <T k="x.courier.requests.ask.intro" />
      </p>
      <Message error={error} success={success} />
      <form
        className={`${s.card} ${s.form} compact-form`}
        onSubmit={submit}
        onKeyDown={enterNext}
      >
        <label className={s.field}>
          <span>{txb("x.courier.requests.ask.body")}</span>
          <textarea
            id="request-body"
            name="body"
            required
            minLength={3}
            maxLength={500}
            placeholder={txb("x.courier.requests.ask.bodyHint")}
          />
        </label>
        <div className="request-row">
          <label className={s.field}>
            <span>{txb("x.courier.requests.ask.city")}</span>
            <select name="cityId" required defaultValue="">
              <option value="" disabled>
                {txb("x.courier.requests.ask.chooseCity")}
              </option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.regionName})
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>{txb("x.courier.requests.ask.category")}</span>
            <select name="categoryId" defaultValue="">
              <option value="">
                {txb("x.courier.requests.ask.noCategory")}
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {/* خانة «اليوم» أُلغيت (طلب المالك 2026-11-24: لا تواريخ، حقول أقل): يُكتب اليوم في نص الطلب. */}
          <label className={s.field}>
            <span>{txb("x.courier.requests.ask.people")}</span>
            <input
              name="people"
              type="number"
              min={1}
              max={1000}
              inputMode="numeric"
            />
          </label>
        </div>
        <fieldset className="request-consent">
          <legend>{txb("x.courier.requests.ask.consent")}</legend>
          <label>
            <input type="checkbox" name="showName" />{" "}
            {txb("x.courier.requests.ask.showName")}
          </label>
          <label>
            <input type="checkbox" name="showPhone" />{" "}
            {txb("x.courier.requests.ask.showPhone")}
          </label>
          <label>
            <input
              type="checkbox"
              name="showWhatsapp"
              onChange={(e) => setShowWa(e.target.checked)}
            />{" "}
            {txb("x.courier.whatsapp")}
          </label>
          {showWa && (
            <label className={s.field}>
              <span>{txb("x.courier.requests.ask.whatsappNumber")}</span>
              <input
                name="whatsapp"
                inputMode="tel"
                dir="ltr"
                required
                maxLength={30}
                placeholder="05xxxxxxxx"
              />
            </label>
          )}
          <small className={s.muted}>
            <T k="x.courier.requests.ask.consentNote" />
          </small>
        </fieldset>
        <div className={s.actions}>
          <button type="submit" className={s.button} disabled={busy}>
            {busy
              ? txb("x.courier.requests.ask.publishing")
              : txb("x.courier.requests.ask.publish")}
          </button>
        </div>
      </form>
      <h2>
        <T k="x.courier.requests.ask.mineTitle" />
      </h2>
      {!list ? (
        <p role="status">
          <T k="x.courier.loading" />
        </p>
      ) : !list.length ? (
        <p className={s.muted}>
          <T k="x.courier.requests.ask.empty" />
        </p>
      ) : (
        <ul className="request-list">
          {list.map((r) => (
            <RequestCard key={r.id} r={r}>
              {r.status === "open" && (
                <button
                  type="button"
                  className={s.buttonSecondary}
                  onClick={async () => {
                    if (
                      !(await askConfirm(
                        txb("x.courier.requests.ask.closeConfirm"),
                      ))
                    )
                      return;
                    try {
                      await api(`/api/requests/${r.id}`, {
                        method: "DELETE",
                        saved: txb("x.courier.requests.ask.toastClosed"),
                      });
                      await load();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {txb("x.courier.requests.ask.close")}
                </button>
              )}
            </RequestCard>
          ))}
        </ul>
      )}
    </section>
  );
}

function FamilyBoard() {
  const { txb } = useTx();
  const router = useRouter();
  const [mine, setMine] = useState<string[]>([]);
  const [list, setList] = useState<Req[] | null>(null);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const q = new URLSearchParams({
      scope: "open",
      ...(mine.length ? { mine: mine.join(",") } : {}),
    });
    api<{ requests: Req[]; summary: string }>(`/api/requests?${q}`)
      .then((d) => {
        setList(d.requests);
        setSummary(d.summary);
      })
      .catch((e) => setError(e.message));
  }, [mine]);
  const toggle = (k: string) =>
    setMine((m) => (m.includes(k) ? m.filter((x) => x !== k) : [...m, k]));
  return (
    <section aria-labelledby="requests-title">
      <h1 id="requests-title">
        <T k="x.courier.requests.board.title" />
      </h1>
      <p className={s.muted}>
        <T k="x.courier.requests.board.intro" />
      </p>
      <nav
        className="mine-bar"
        aria-label={txb("x.courier.requests.board.showMe")}
      >
        <div className="mine-panel">
          <span className="mine-title" aria-hidden="true">
            {txb("x.courier.requests.board.showMe")}
          </span>
          <div className="mine-segments">
            {[
              ["similar", txb("x.courier.requests.board.similar")],
              ["area", txb("x.courier.requests.board.area")],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className="mine-seg"
                role="checkbox"
                aria-checked={mine.includes(k)}
                onClick={() => toggle(k)}
              >
                <span className="mine-box" aria-hidden="true">
                  {mine.includes(k) ? "✓" : ""}
                </span>
                {label}
              </button>
            ))}
          </div>
        </div>
        {summary && (
          <p className="mine-note" role="status">
            {summary}
          </p>
        )}
      </nav>
      <Message error={error} />
      {!list ? (
        <p role="status">
          <T k="x.courier.loading" />
        </p>
      ) : !list.length ? (
        <p className={s.notice}>
          {mine.length ? (
            <T k="x.courier.requests.board.emptyFiltered" />
          ) : (
            <T k="x.courier.requests.board.empty" />
          )}
        </p>
      ) : (
        <ul className="request-list">
          {list.map((r) => (
            <RequestCard key={r.id} r={r}>
              <div className="request-contact">
                <button
                  type="button"
                  className={s.button}
                  onClick={async () => {
                    try {
                      const d = await api<{ id: string }>(
                        "/api/conversations",
                        {
                          method: "POST",
                          body: JSON.stringify({ request: r.id }),
                        },
                      );
                      router.push(`/messages?c=${encodeURIComponent(d.id)}`);
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {txb("x.courier.requests.board.message")}
                </button>
                {r.phone && (
                  <a
                    className={s.buttonSecondary}
                    href={telHref(r.phone) ?? undefined}
                  >
                    {txb("x.courier.call")}
                  </a>
                )}
                {r.whatsapp && whatsappHref(r.whatsapp) && (
                  <a
                    className={s.buttonSecondary}
                    href={whatsappHref(r.whatsapp) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {txb("x.courier.whatsapp")}
                  </a>
                )}
              </div>
            </RequestCard>
          ))}
        </ul>
      )}
    </section>
  );
}
