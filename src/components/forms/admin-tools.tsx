"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Category, City } from "@/lib/types";
import { categoryLabel, categoryParentOptions } from "@/lib/category-label";
import {
  categoryFrames,
  frameFor,
  frameThickness,
  frameTypes,
  identityProps,
} from "@/lib/brand";
import {
  siteTextParagraphs,
  siteTextTitleKeys,
  type SiteTextKey,
} from "@/lib/site-texts";
import {
  siteTextLabels,
  siteTextSection,
  siteTextSections,
} from "@/lib/site-text-labels";
import { api, Message, s, showSaved } from "./shared";
import { useTx } from "@/components/site-texts";
import { PasswordField } from "./password-field";
import { adminCache, fetchAdmin } from "./admin-cache";
import { SectionIcon as AdminIcon } from "./section-icon";
export { prefetchAdmin } from "./admin-cache";
import {
  productFieldKeys,
  productFieldLabels,
  type ProductFields,
  type ProductFieldState,
} from "@/lib/product-fields";
function useResource<T>(url: string) {
  const [data, setData] = useState<T | null>(
    () => (adminCache.get(url) as T | undefined) ?? null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState("");
  async function refresh() {
    setData(await fetchAdmin<T>(url));
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [url]);
  /** `done`: رسالة النجاح بحسب المصطلح («تمت إضافة التصنيف»…). بلا نص: «تم الحذف» أو «تم الحفظ». */
  async function write(method: string, body: unknown, done?: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    const message =
      done ?? (method.toUpperCase() === "DELETE" ? "تم الحذف" : "تم الحفظ");
    try {
      try {
        await api(url, { method, body: JSON.stringify(body), saved: message });
      } catch (err) {
        // الخادم يطلب تأكيدًا لإجراء له أثر (مثل حذف منتجات القسم معه): نسأل ثم نعيد بالتأكيد.
        const e = err as Error & {
          data?: { confirm?: boolean; confirmWith?: string };
        };
        if (!e.data?.confirm || !e.data.confirmWith) throw err;
        if (!(await askConfirm(e.message))) return false;
        await api(url, {
          method,
          saved: message,
          body: JSON.stringify({
            ...(body as object),
            [e.data.confirmWith]: true,
          }),
        });
      }
      await refresh();
      setSuccess(`${message} ✓`);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { data, error, busy, success, write, refresh, setError, setSuccess };
}
type AdminCategory = Category & {
  productCount?: number;
  childCount?: number;
  familyCount?: number;
  /** القسم مع فروعه: الأسر المسجلة، والمنتجات، والمعروض الآن. */
  stats?: { families: number; products: number; live: number };
};
/**
 * «إحصائية الأقسام» (طلب المالك 2026-11-28): لكل قسم رئيسي (مع فروعه) كم أسرة مسجلة فيه
 * وكم منتج، وكم منها معروض الآن. الأكثر أسرًا أولًا.
 */
function CategoryStats({ all }: { all: AdminCategory[] }) {
  const { tx } = useTx();
  const main = all
    .filter((c) => !c.parentId)
    .sort(
      (a, b) =>
        (b.stats?.families ?? 0) - (a.stats?.families ?? 0) ||
        (b.stats?.products ?? 0) - (a.stats?.products ?? 0),
    );
  if (!main.length) return null;
  const sum = (k: "families" | "products" | "live") =>
    main.reduce((n, c) => n + (c.stats?.[k] ?? 0), 0);
  return (
    <section className={s.card} aria-label={tx("categoryStats.title")}>
      <h3>{tx("categoryStats.title")}</h3>
      <p className={s.muted}>{tx("categoryStats.hint")}</p>
      <div className={s.tableWrap}>
        <table className={`${s.adminTable} ${s.statsTable}`}>
          <thead>
            <tr>
              <th scope="col">{tx("categoryStats.category")}</th>
              <th scope="col">{tx("categoryStats.families")}</th>
              <th scope="col">{tx("categoryStats.products")}</th>
              <th scope="col">{tx("categoryStats.live")}</th>
            </tr>
          </thead>
          <tbody>
            {main.map((c) => (
              <tr key={c.id}>
                <th scope="row">
                  {c.icon} {c.name}
                  {c.hidden && <em className={s.hiddenTag}> · مخفي</em>}
                </th>
                <td>{c.stats?.families ?? 0}</td>
                <td>{c.stats?.products ?? 0}</td>
                <td>{c.stats?.live ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.muted}>
        {tx("categoryStats.note", {
          families: sum("families"),
          products: sum("products"),
        })}
      </p>
    </section>
  );
}

export function CategoriesAdmin() {
  const { tx } = useTx();
  const r = useResource<{ categories: AdminCategory[] }>(
    "/api/admin/categories",
  );
  // "new" = نموذج قسم جديد، أو معرف القسم المفتوح تحت سطره مباشرة.
  const [openId, setOpenId] = useState("");
  const all = r.data?.categories ?? [];
  const toggle = (id: string) => setOpenId((v) => (v === id ? "" : id));
  // ترتيب الأقسام بالأسهم (طلب المالك 2026-12-21): بين أقسام المستوى نفسه، ويظهر بالترتيب نفسه في كل الموقع.
  const [ordering, setOrdering] = useState(false);
  const siblingsOf = (c: AdminCategory) =>
    all.filter((x) => (x.parentId ?? null) === (c.parentId ?? null));
  async function reorder(c: AdminCategory, direction: "up" | "down") {
    setOrdering(true);
    try {
      const res = await api<{ moved: boolean; position?: number }>(
        "/api/admin/categories/order",
        {
          method: "POST",
          saved: false,
          body: JSON.stringify({ id: c.id, direction }),
        },
      );
      if (res.moved)
        showSaved(
          `نُقل قسم «${c.name}» ${direction === "up" ? "لأعلى" : "لأسفل"}؛ ترتيبه الآن ${res.position} في الموقع كله.`,
        );
      await r.refresh();
    } catch (e) {
      r.setError((e as Error).message);
    } finally {
      setOrdering(false);
    }
  }
  return (
    <section>
      <h2>إدارة الأقسام</h2>
      <p className={s.notice}>
        رتّب الأقسام بالسهمين ↑ ↓؛ يظهر الترتيب نفسه في الرئيسية والبحث وصفحات
        الأقسام ومكتبة الطبخات.
      </p>
      <Message error={r.error} success={r.success} />
      <CategoryStats all={all} />
      <div className={`${s.card} ${s.categoryList}`}>
        <div className={s.categoryItem}>
          <button
            type="button"
            className={s.button}
            aria-expanded={openId === "new"}
            onClick={() => toggle("new")}
          >
            ＋ إضافة قسم
          </button>
          {openId === "new" && (
            <CategoryEditor
              resource={r}
              all={all}
              onDone={() => setOpenId("")}
            />
          )}
        </div>
        {!r.data && !r.error && <p role="status">جارٍ تحميل الأقسام…</p>}
        {all.map((c) => (
          <div className={s.categoryItem} key={c.id}>
            <div className={s.categoryLine}>
              <button
                type="button"
                className={s.categoryRow}
                aria-expanded={openId === c.id}
                onClick={() => toggle(c.id)}
              >
                <span>
                  {c.icon} {categoryLabel(c, all)}
                  {c.hidden && <em className={s.hiddenTag}> · مخفي</em>}
                </span>
                <small>
                  {tx("categoryStats.row", {
                    families: c.stats?.families ?? 0,
                    products: c.stats?.products ?? 0,
                  })}{" "}
                  <span aria-hidden="true">{openId === c.id ? "▴" : "▾"}</span>
                </small>
              </button>
              <div className={s.productActions}>
                {(() => {
                  const sibs = siblingsOf(c);
                  const at = sibs.findIndex((x) => x.id === c.id);
                  return (
                    <>
                      <button
                        type="button"
                        disabled={ordering || r.busy || at <= 0}
                        onClick={() => reorder(c, "up")}
                        aria-label={`تحريك قسم ${c.name} لأعلى`}
                        title="لأعلى"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={
                          ordering ||
                          r.busy ||
                          at === -1 ||
                          at >= sibs.length - 1
                        }
                        onClick={() => reorder(c, "down")}
                        aria-label={`تحريك قسم ${c.name} لأسفل`}
                        title="لأسفل"
                      >
                        ↓
                      </button>
                    </>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => toggle(c.id)}
                  aria-label={`تعديل قسم ${c.name}`}
                >
                  تعديل
                </button>
                <button
                  type="button"
                  disabled={r.busy}
                  onClick={() =>
                    r.write(
                      "PUT",
                      { id: c.id, hidden: !c.hidden },
                      c.hidden ? "ظهر القسم" : "أُخفي القسم",
                    )
                  }
                  aria-label={`${c.hidden ? "إظهار" : "إخفاء"} قسم ${c.name}`}
                >
                  {c.hidden ? "إظهار" : "إخفاء"}
                </button>
                <button
                  type="button"
                  className={s.deleteAction}
                  disabled={r.busy}
                  onClick={async () => {
                    if (
                      await askConfirm(
                        `حذف قسم «${c.name}»؟ إن كانت عليه منتجات ننبهك بعددها قبل حذفها؛ أو أخفِه بدلًا من ذلك.`,
                        { danger: true },
                      )
                    )
                      r.write("DELETE", { id: c.id }, "حُذف القسم");
                  }}
                  aria-label={`حذف قسم ${c.name}`}
                >
                  حذف
                </button>
              </div>
            </div>
            {openId === c.id && (
              <CategoryEditor
                key={c.id}
                resource={r}
                all={all}
                category={c}
                onDone={() => setOpenId("")}
              />
            )}
          </div>
        ))}
        {r.data && !all.length && (
          <p className={s.notice}>لا توجد أقسام بعد.</p>
        )}
      </div>
    </section>
  );
}
/**
 * نقل منتجات القسم إلى قسم آخر (طلب المالك 2026-12-20): كلها ليتحرر القسم فيُحذف، أو منتجًا بعينه إلى قسمه
 * الصحيح. القسم الجديد يُضاف لأقسام الأسرة تلقائيًا. كل نقل بتأكيد، ورسالته تقول ماذا نُقل وإلى أين.
 */
function CategoryMove({
  from,
  all,
  onMoved,
}: {
  from: AdminCategory;
  all: AdminCategory[];
  onMoved: () => Promise<void>;
}) {
  type Item = {
    id: string;
    name: string;
    producerName: string;
    visible: boolean;
  };
  type Family = { id: string; name: string; products: number };
  const [items, setItems] = useState<Item[] | null>(null);
  // الأسر التي اختارت القسم تُنقل كذلك ليتحرر للحذف (طلب المالك 2026-12-21).
  const [families, setFamilies] = useState<Family[] | null>(null);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const url = `/api/admin/categories/products?id=${encodeURIComponent(from.id)}`;
  const familiesUrl = `/api/admin/categories/families?id=${encodeURIComponent(from.id)}`;
  const load = () =>
    Promise.all([
      api<{ products: Item[] }>(url).then((d) => setItems(d.products)),
      api<{ families: Family[] }>(familiesUrl).then((d) =>
        setFamilies(d.families),
      ),
    ]).catch((e) => setError((e as Error).message));
  useEffect(() => {
    void load();
    // يُعاد التحميل عند فتح قسم آخر.
  }, [url]);
  const targets = all.filter((c) => c.id !== from.id);
  const toName = targets.find((c) => c.id === to);
  async function move(productIds?: string[]) {
    if (!to || !toName) {
      setError("اختر القسم الذي تُنقل إليه المنتجات أولًا.");
      return;
    }
    const what = productIds
      ? `«${items?.find((i) => i.id === productIds[0])?.name ?? ""}»`
      : `كل منتجات «${from.name}» (${items?.length ?? 0})`;
    if (
      !(await askConfirm(
        `نقل ${what} إلى «${categoryLabel(toName, all)}»؟ يُضاف القسم الجديد لأقسام الأسرة إن لم يكن فيها.`,
        { yes: "نعم، انقل" },
      ))
    )
      return;
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await api<{
        moved: number;
        familiesAdded: number;
        fromName: string;
        toName: string;
      }>("/api/admin/categories/products", {
        method: "POST",
        saved: false,
        body: JSON.stringify({ from: from.id, to, productIds }),
      });
      const text = `نُقل ${r.moved} منتج من «${r.fromName}» إلى «${r.toName}»${r.familiesAdded ? `، وأُضيف «${r.toName}» لأقسام ${r.familiesAdded} أسرة` : ""}.`;
      setDone(text);
      showSaved(text);
      await load();
      await onMoved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function moveFamilies(producerIds?: string[]) {
    if (!to || !toName) {
      setError("اختر القسم الذي تُنقل إليه الأسر أولًا.");
      return;
    }
    const one = producerIds && families?.find((f) => f.id === producerIds[0]);
    const what = one
      ? `أسرة «${one.name}»${one.products ? ` ومنتجاتها في القسم (${one.products})` : ""}`
      : `كل الأسر التي اختارت «${from.name}» (${families?.length ?? 0}) ومنتجاتها فيه`;
    if (
      !(await askConfirm(
        `نقل ${what} إلى «${categoryLabel(toName, all)}»؟ يُزال «${from.name}» من أقسامها ويُضاف الجديد.`,
        { yes: "نعم، انقل" },
      ))
    )
      return;
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await api<{
        moved: number;
        products: number;
        photos?: number;
        fromName: string;
        toName: string;
      }>("/api/admin/categories/families", {
        method: "POST",
        saved: false,
        body: JSON.stringify({ from: from.id, to, producerIds }),
      });
      const text = `نُقلت ${r.moved} أسرة من «${r.fromName}» إلى «${r.toName}»${r.products ? `، ومعها ${r.products} منتج` : ""}${r.photos ? ` و${r.photos} صورة من مكتبة صورها` : ""}.`;
      setDone(text);
      showSaved(text);
      await load();
      await onMoved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const empty = items?.length === 0 && families?.length === 0;
  return (
    <fieldset className={s.docsControls} disabled={busy}>
      <legend>نقل المنتجات والأسر إلى قسم آخر</legend>
      <Message error={error} success={done} />
      <label className={s.field}>
        انقل إلى القسم
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">اختر القسم</option>
          {targets.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryLabel(c, all)}
            </option>
          ))}
        </select>
      </label>
      {items === null ? (
        <p role="status">جارٍ تحميل منتجات القسم…</p>
      ) : items.length === 0 ? (
        <p className={s.muted}>
          {empty
            ? "لا منتجات ولا أسر على هذا القسم الآن، ويمكن حذفه."
            : "لا منتجات على هذا القسم الآن."}
        </p>
      ) : (
        <>
          <div className={s.actions}>
            <button
              type="button"
              className={s.button}
              disabled={!to}
              onClick={() => move()}
            >
              نقل كل المنتجات ({items.length})
            </button>
          </div>
          <ul className={s.list}>
            {items.map((i) => (
              <li key={i.id}>
                <span>
                  {i.name} — {i.producerName}
                  {!i.visible && " (مخفي)"}
                </span>{" "}
                <button
                  type="button"
                  className={s.buttonSecondary}
                  disabled={!to}
                  aria-label={`نقل ${i.name}`}
                  onClick={() => move([i.id])}
                >
                  نقل هذا المنتج
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {families && families.length > 0 && (
        <>
          <h4>الأسر التي اختارت هذا القسم</h4>
          <div className={s.actions}>
            <button
              type="button"
              className={s.button}
              disabled={!to}
              onClick={() => moveFamilies()}
            >
              نقل كل الأسر ({families.length})
            </button>
          </div>
          <ul className={s.list}>
            {families.map((f) => (
              <li key={f.id}>
                <span>
                  {f.name}
                  {f.products > 0 && ` (${f.products} منتج في القسم)`}
                </span>{" "}
                <button
                  type="button"
                  className={s.buttonSecondary}
                  disabled={!to}
                  aria-label={`نقل أسرة ${f.name}`}
                  onClick={() => moveFamilies([f.id])}
                >
                  نقل هذه الأسرة
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}

function CategoryEditor({
  resource: r,
  all,
  category: editing,
  onDone,
}: {
  resource: ReturnType<typeof useResource<{ categories: AdminCategory[] }>>;
  all: AdminCategory[];
  category?: AdminCategory;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await r.write(
      editing ? "PATCH" : "POST",
      {
        id: editing?.id,
        name: f.get("name"),
        icon: f.get("icon"),
        parentId: f.get("parentId") || null,
      },
      editing ? "تم حفظ تعديلات القسم" : "تمت إضافة القسم",
    );
    if (ok && !editing) onDone();
  }
  async function remove() {
    if (editing && (await r.write("DELETE", { id: editing.id }, "حُذف القسم")))
      onDone();
  }
  const products = editing?.productCount ?? 0;
  const children = editing?.childCount ?? 0;
  // الأقسام الفرعية تمنع الحذف؛ أما المنتجات فننبه بها ونطلب تأكيدًا ثم تُحذف معه.
  const blocked = children > 0;
  return (
    <form onSubmit={save} className={s.form}>
      <div className={s.grid}>
        <label className={s.field}>
          اسم القسم
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={editing?.name}
          />
        </label>
        <label className={s.field}>
          الرمز
          <input
            name="icon"
            required
            maxLength={20}
            defaultValue={editing?.icon || "✦"}
          />
        </label>
        <label className={s.field}>
          القسم الرئيسي
          <select name="parentId" defaultValue={editing?.parentId || ""}>
            <option value="">قسم رئيسي مستقل</option>
            {categoryParentOptions(all, editing?.id).map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c, all)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {editing && <CategoryFrame category={editing} />}
      {editing && (
        <p className={s.muted}>
          {products} منتج · {children} قسم فرعي · {editing.familyCount ?? 0}{" "}
          أسرة اختارته
        </p>
      )}
      <div className={s.actions}>
        <button className={s.button} disabled={r.busy}>
          {r.busy ? "جارٍ الحفظ…" : editing ? "حفظ التعديلات" : "إضافة القسم"}
        </button>
        {editing && (
          <button
            type="button"
            className={s.buttonSecondary}
            disabled={r.busy}
            onClick={() =>
              r.write(
                "PUT",
                { id: editing.id, hidden: !editing.hidden },
                editing.hidden ? "ظهر القسم" : "أُخفي القسم",
              )
            }
          >
            {editing.hidden ? "إظهار القسم" : "إخفاء القسم"}
          </button>
        )}
        {editing && !confirming && (
          <button
            type="button"
            className={s.danger}
            disabled={r.busy || blocked}
            onClick={() => setConfirming(true)}
          >
            حذف القسم
          </button>
        )}
        {editing && confirming && (
          <>
            <button
              type="button"
              className={s.danger}
              disabled={r.busy}
              onClick={remove}
            >
              تأكيد حذف «{editing.name}»
            </button>
            <button
              type="button"
              className={s.button}
              onClick={() => setConfirming(false)}
            >
              تراجع
            </button>
          </>
        )}
      </div>
      {editing && (products > 0 || (editing.familyCount ?? 0) > 0) && (
        <CategoryMove from={editing} all={all} onMoved={r.refresh} />
      )}
      {editing && blocked && (
        <p className={s.notice}>
          لا يمكن حذف هذا القسم الآن: احذف أقسامه الفرعية أو انقلها أولًا (
          {children} قسم).
        </p>
      )}
      {editing && !blocked && products > 0 && (
        <p className={s.notice}>
          تنبيه: على هذا القسم {products} منتج. حذفه يحذف منتجاته التي ليس لها
          قسم آخر، وتُفصل الباقية عنه، بعد تأكيد ثانٍ يبيّن عمرها.
        </p>
      )}
      {editing && confirming && (editing.familyCount ?? 0) > 0 && (
        <p className={s.notice}>
          سيُزال القسم من اختيارات {editing.familyCount} أسرة منتجة.
        </p>
      )}
    </form>
  );
}
type Locations = {
  regions: { id: string; name: string }[];
  cities: City[];
  neighborhoods: { id: string; name: string; cityId: string }[];
};
export function LocationsAdmin() {
  const r = useResource<Locations>("/api/admin/locations");
  const [kind, setKind] = useState("region");
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (
      await r.write(
        "POST",
        {
          kind,
          name: f.get("name"),
          regionId: f.get("regionId") || undefined,
          cityId: f.get("cityId") || undefined,
        },
        "تمت إضافة الموقع",
      )
    )
      form.reset();
  }
  return (
    <section>
      <h2>المناطق والمدن والأحياء</h2>
      <p className={s.muted}>
        كل مدينة ترتبط بمنطقة، وكل حي يرتبط بمدينة. تحقق من القوائم قبل إضافة
        اسم جديد.
      </p>
      <Message error={r.error} success={r.success} />
      <form onSubmit={save} className={`${s.card} ${s.form}`}>
        <label className={s.field}>
          <span className="sr-only">نوع الموقع</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="" disabled>
              اختر نوع الموقع
            </option>
            <option value="region">منطقة</option>
            <option value="city">مدينة</option>
            <option value="neighborhood">حي</option>
          </select>
        </label>
        {kind === "city" && (
          <label className={s.field}>
            <span className="sr-only">المنطقة</span>
            <select name="regionId" required defaultValue="">
              <option value="" disabled>
                اختر المنطقة
              </option>
              {r.data?.regions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === "neighborhood" && (
          <label className={s.field}>
            <span className="sr-only">المدينة</span>
            <select name="cityId" required defaultValue="">
              <option value="" disabled>
                اختر المدينة
              </option>
              {r.data?.cities.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.regionName}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={s.field}>
          الاسم
          <input name="name" required maxLength={120} />
        </label>
        <button className={s.button} disabled={r.busy || !r.data}>
          {r.busy ? "جارٍ الإضافة…" : "إضافة الموقع"}
        </button>
      </form>
      {!r.data && !r.error ? (
        <p role="status">جارٍ تحميل المواقع…</p>
      ) : !r.data?.regions.length ? (
        <p className={s.notice}>لا توجد مناطق مسجلة.</p>
      ) : (
        r.data.regions.map((region) => (
          <article className={s.card} key={region.id}>
            <h3>{region.name}</h3>
            {r.data?.cities
              .filter((c) => c.regionId === region.id)
              .map((city) => (
                <div key={city.id}>
                  <h4>{city.name}</h4>
                  <p>
                    {r.data?.neighborhoods
                      .filter((n) => n.cityId === city.id)
                      .map((n) => n.name)
                      .join(" · ") || "لا توجد أحياء مسجلة"}
                  </p>
                </div>
              ))}
          </article>
        ))
      )}
    </section>
  );
}
type ModeratedProduct = {
  id: string;
  productNo?: number;
  name: string;
  producerId: string;
  producerName: string;
  producerSlug?: string;
  producerStatus?: string;
  cityName: string;
  status: string;
  visible: boolean;
  hiddenBy?: "admin" | "family" | "docs" | null;
  featured: boolean;
  categoryIds?: string[];
};
/** يطلب سبب الإجراء (يُحفظ في سجل الإدارة)؛ الإلغاء يعيد null. */
function askReason(question: string, fallback: string) {
  const v = window.prompt(
    `${question}\nاكتب السبب (يُحفظ في سجل الإدارة):`,
    fallback,
  );
  if (v === null) return null;
  return v.trim().length >= 5 ? v.trim() : fallback;
}
function ProductCategories({
  product,
  categories,
  busy,
  onSave,
}: {
  product: ModeratedProduct;
  categories: Category[];
  busy: boolean;
  onSave: (body: unknown) => Promise<boolean>;
}) {
  return (
    <form
      className={`${s.card} ${s.form}`}
      aria-label={`أقسام ${product.name}`}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await onSave({
          id: product.id,
          categoryIds: f.getAll("categoryIds"),
          reason: "نقل المنتج إلى القسم المناسب",
        });
      }}
    >
      <fieldset>
        <legend>أقسام «{product.name}»</legend>
        <div className={s.checks}>
          {categories.map((c) => (
            <label key={c.id}>
              <input
                name="categoryIds"
                type="checkbox"
                value={c.id}
                defaultChecked={product.categoryIds?.includes(c.id)}
              />
              {categoryLabel(c, categories)}
            </label>
          ))}
        </div>
      </fieldset>
      <button className={s.button} disabled={busy}>
        حفظ الأقسام
      </button>
    </form>
  );
}
/**
 * «المنتجات» في الإدارة: كل منتجات الأسر في الموقع، وأمام كل منتج
 * عرض، إخفاء/إظهار، تمييز، نقل القسم، حذف، وإيقاف الأسرة المخالفة.
 */
export function ProductsAdmin() {
  const { tx } = useTx();
  const r = useResource<{ products: ModeratedProduct[] }>(
    "/api/admin/products",
  );
  const c = useResource<{ categories: Category[] }>("/api/admin/categories");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const all = r.data?.products ?? [];
  const [show, setShow] = useState<"all" | "visible" | "hidden" | "featured">(
    "all",
  );
  const q = query.trim();
  const list = all
    .filter(
      (p) =>
        !q ||
        p.name.includes(q) ||
        p.producerName.includes(q) ||
        String(p.productNo ?? "") === q.replace(/^#/, ""),
    )
    .filter((p) =>
      show === "visible"
        ? p.visible
        : show === "hidden"
          ? !p.visible
          : show === "featured"
            ? p.featured
            : true,
    );
  const busy = r.busy;
  async function blockFamily(p: ModeratedProduct) {
    const reason = askReason(
      `إيقاف أسرة «${p.producerName}»؟ تختفي كل منتجاتها من الموقع ولا تستقبل طلبات حتى تُعاد من «مراجعة الأسر».`,
      "مخالفة شروط المنصة",
    );
    if (!reason) return;
    r.setError("");
    r.setSuccess("");
    try {
      await api(`/api/admin/producers/${p.producerId}/review`, {
        method: "POST",
        saved: `أُوقفت أسرة «${p.producerName}»`,
        body: JSON.stringify({ decision: "suspended", reason }),
      });
      await r.refresh();
      r.setSuccess(`أُوقفت أسرة «${p.producerName}».`);
    } catch (e) {
      r.setError((e as Error).message);
    }
  }
  return (
    <section aria-labelledby="admin-products-title">
      <h2 id="admin-products-title">المنتجات</h2>
      <p className={s.muted}>
        هنا كل منتجات الأسر المنشورة في الموقع، لمراقبة المحتوى وإدارته. أمام كل
        منتج: <strong>عرض</strong> صفحته، <strong>إخفاء</strong> عن الزوار (لا
        تستطيع الأسرة إظهاره)، <strong>تمييز</strong> في الواجهة، تغيير
        <strong> القسم</strong>، <strong>حذف</strong> نهائي من الموقع، و
        <strong>حظر الأسرة</strong> المخالفة فتختفي كل منتجاتها.
      </p>
      <Message error={r.error || c.error} success={r.success} />
      <label className={s.field}>
        بحث باسم المنتج أو الأسرة أو رقم المنتج
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className={s.filterChips} role="group" aria-label="عرض المنتجات">
        {(
          [
            ["all", "الكل"],
            ["visible", "الظاهرة"],
            ["hidden", "المخفية"],
            ["featured", "المميزة"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            aria-pressed={show === v}
            onClick={() => setShow(v)}
          >
            {label} (
            {v === "all"
              ? all.length
              : all.filter((p) =>
                  v === "visible"
                    ? p.visible
                    : v === "hidden"
                      ? !p.visible
                      : p.featured,
                ).length}
            )
          </button>
        ))}
      </div>
      {!r.data && !r.error ? (
        <p role="status">جارٍ تحميل المنتجات…</p>
      ) : list.length ? (
        <div className={s.tableWrap}>
          <table className={s.adminTable}>
            <thead>
              <tr>
                <th scope="col">اسم المنتج</th>
                <th scope="col">الأسرة المنتجة</th>
                <th scope="col">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const blocked = p.producerStatus === "suspended";
                return (
                  <Fragment key={p.id}>
                    <tr>
                      <td>
                        <strong>{p.name}</strong>
                        {p.productNo != null && (
                          <small> رقم {p.productNo}</small>
                        )}
                        {!p.visible && (
                          <em className={s.hiddenTag}>
                            {p.hiddenBy === "family"
                              ? "أخفته الأسرة"
                              : p.hiddenBy === "docs"
                                ? tx("docs.admin.productTag")
                                : "مخفي من الإدارة"}
                          </em>
                        )}
                        {p.featured && <em className={s.hiddenTag}>مميز</em>}
                      </td>
                      <td>
                        {p.producerSlug ? (
                          <a
                            href={`/producers/${p.producerSlug}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {p.producerName}
                          </a>
                        ) : (
                          p.producerName
                        )}
                        <small>{p.cityName}</small>
                        {blocked && (
                          <em className={s.hiddenTag}>الأسرة موقوفة</em>
                        )}
                      </td>
                      <td>
                        <div className={s.productActions}>
                          <a
                            href={`/products/${p.id}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`عرض ${p.name}`}
                          >
                            عرض
                          </a>
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`${p.visible ? "إخفاء" : "إظهار"} ${p.name}`}
                            onClick={() => {
                              const reason = p.visible
                                ? askReason(
                                    `إخفاء «${p.name}» عن الزوار؟`,
                                    "مخالفة المحتوى",
                                  )
                                : "إظهار المنتج بعد المراجعة";
                              if (reason)
                                r.write(
                                  "PATCH",
                                  {
                                    id: p.id,
                                    visible: !p.visible,
                                    reason,
                                  },
                                  p.visible ? "أُخفي المنتج" : "ظهر المنتج",
                                );
                            }}
                          >
                            {p.visible ? "إخفاء" : "إظهار"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`${p.featured ? "إلغاء تمييز" : "تمييز"} ${p.name}`}
                            onClick={() =>
                              r.write(
                                "PATCH",
                                {
                                  id: p.id,
                                  featured: !p.featured,
                                  reason: p.featured
                                    ? "إلغاء تمييز المنتج"
                                    : "تمييز المنتج في الواجهة",
                                },
                                p.featured
                                  ? "أُلغي تمييز المنتج"
                                  : "مُيّز المنتج",
                              )
                            }
                          >
                            {p.featured ? "إلغاء التمييز" : "تمييز"}
                          </button>
                          <button
                            type="button"
                            aria-expanded={openId === p.id}
                            aria-label={`أقسام ${p.name}`}
                            onClick={() =>
                              setOpenId(openId === p.id ? "" : p.id)
                            }
                          >
                            القسم
                          </button>
                          <button
                            type="button"
                            className={s.deleteAction}
                            disabled={busy}
                            aria-label={`حذف ${p.name}`}
                            onClick={() => {
                              const reason = askReason(
                                `حذف «${p.name}» نهائيًا من الموقع؟`,
                                "مخالفة المحتوى",
                              );
                              if (reason)
                                r.write(
                                  "PATCH",
                                  {
                                    id: p.id,
                                    deleted: true,
                                    reason,
                                  },
                                  "حُذف المنتج",
                                );
                            }}
                          >
                            حذف
                          </button>
                          {!blocked && (
                            <button
                              type="button"
                              className={s.deleteAction}
                              disabled={busy}
                              aria-label={`حظر أسرة ${p.producerName}`}
                              onClick={() => blockFamily(p)}
                            >
                              حظر الأسرة
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {openId === p.id && (
                      <tr>
                        <td colSpan={3}>
                          <ProductCategories
                            key={p.categoryIds?.join()}
                            product={p}
                            categories={c.data?.categories || []}
                            busy={busy || !c.data}
                            onSave={(body) =>
                              r.write("PATCH", body, "حُفظ المنتج")
                            }
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={s.notice}>
          {q ? "لا توجد منتجات بهذا الاسم." : "لا توجد منتجات بعد."}
        </p>
      )}
    </section>
  );
}
type Report = {
  id: string;
  status: string;
  reason: string;
  productId?: string;
  producerId?: string;
  productName?: string;
  producerName?: string;
  createdAt?: string;
  reporterName?: string | null;
  reportedName?: string | null;
  reportedIsFamily?: boolean | null;
};
export function ReportsAdmin() {
  const r = useResource<{ reports: Report[] }>("/api/admin/reports");
  return (
    <section>
      <h2>البلاغات والشكاوى</h2>
      <Message error={r.error} success={r.success} />
      {!r.data && !r.error ? (
        <p role="status">جارٍ تحميل البلاغات…</p>
      ) : r.data?.reports.length ? (
        r.data.reports.map((report) => (
          <form
            key={`${report.id}-${report.status}`}
            className={`${s.card} ${s.form}`}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await r.write(
                "PATCH",
                {
                  id: report.id,
                  status: f.get("status"),
                  reason: f.get("reason"),
                },
                "حُفظ قرار البلاغ",
              );
            }}
          >
            <h3>بلاغ {report.id.slice(0, 8)}</h3>
            <p>{report.reason}</p>
            {report.reportedName && (
              <p>
                المبلَّغ عنه: <strong>{report.reportedName}</strong>
                {report.reportedIsFamily ? " (الأسرة)" : ""}
              </p>
            )}
            {report.reporterName && <p>المبلِّغ: {report.reporterName}</p>}
            <p>
              {report.productName} {report.producerName}
            </p>
            <label className={s.field}>
              <span className="sr-only">الحالة</span>
              <select name="status" defaultValue={report.status}>
                <option value="new">حالة البلاغ: جديد</option>
                <option value="reviewing">حالة البلاغ: قيد المراجعة</option>
                <option value="resolved">حالة البلاغ: تم الحل</option>
                <option value="dismissed">حالة البلاغ: مستبعد</option>
              </select>
            </label>
            <label className={s.field}>
              سبب الإجراء
              <textarea name="reason" required minLength={3} maxLength={2000} />
            </label>
            <button className={s.button} disabled={r.busy}>
              حفظ إجراء البلاغ
            </button>
          </form>
        ))
      ) : (
        <p className={s.notice}>لا توجد بلاغات حاليًا.</p>
      )}
    </section>
  );
}
const meals: Record<string, string> = {
  breakfast: "فطور",
  lunch: "غداء",
  dinner: "عشاء",
  occasion: "مناسبة",
};
const orderStatus: Record<string, string> = {
  pending: "جديد بانتظار الأسرة المنتجة",
  accepted: "مقبول",
  preparing: "قيد التجهيز",
  ready: "جاهز",
  completed: "تم التسليم",
  declined: "اعتذرت الأسرة المنتجة",
  cancelled: "ملغى",
};
type Summary = Record<string, number>;
/** ملخص الإدارة: ثلاث بطاقات (الأسر، الطلبات، المنتجات والبلاغات)، وما يحتاج انتباهًا بالأحمر. */
export function AdminSummary({ onOpen }: { onOpen: (tab: string) => void }) {
  const r = useResource<{ summary: Summary }>("/api/admin/summary");
  const v = r.data?.summary;
  const { txb } = useTx();
  const groups: {
    title: string;
    icon: string;
    stats: [label: string, value: number, tab: string, alert?: boolean][];
  }[] = v
    ? [
        {
          title: "الأسر",
          icon: "producers",
          stats: [
            [
              "تنتظر الاعتماد",
              v.familiesPending,
              // كل ما يخص الأسر في «الأسر المنتجة» (قرار المالك 2026-11-28).
              "producers?filter=review",
              v.familiesPending > 0,
            ],
            ["بانتظار الاستكمال", v.familiesIncomplete, "producers"],
            ["نشطة", v.familiesApproved, "producers"],
          ],
        },
        {
          title: "الطلبات",
          icon: "orders",
          stats: [
            ["آخر 24 ساعة", v.ordersToday, "orders"],
            ["بلا رد منذ 24 ساعة", v.ordersStale, "orders", v.ordersStale > 0],
            [
              txb("admin.summary.ordersCompleted"),
              v.ordersCompleted ?? 0,
              "orders",
            ],
            [
              txb("admin.summary.ordersCancelled"),
              v.ordersCancelled ?? 0,
              "orders",
            ],
          ],
        },
        {
          title: "المنتجات والبلاغات",
          icon: "products",
          stats: [
            ["منتجات ظاهرة", v.productsLive, "products"],
            ["بلاغات مفتوحة", v.reportsOpen, "reports", v.reportsOpen > 0],
          ],
        },
      ]
    : [];
  return (
    <section aria-label="ملخص الإدارة" className={s.summaryBoard}>
      {r.error && <Message error={r.error} />}
      {!v && !r.error && <p role="status">جارٍ تحميل الملخص…</p>}
      {groups.map((g) => (
        <article
          key={g.title}
          className={s.summaryGroup}
          aria-label={`ملخص ${g.title}`}
        >
          <h2 className={s.summaryGroupTitle}>
            <AdminIcon name={g.icon} />
            {g.title}
          </h2>
          <div className={s.summaryStats}>
            {g.stats.map(([label, value, tab, alert]) => (
              <button
                type="button"
                key={label}
                className={`${s.summaryStat} ${alert ? s.summaryAlert : ""}`}
                onClick={() => onOpen(tab)}
              >
                <strong>{value}</strong>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
type AdminOrder = {
  id: string;
  status: string;
  productName: string;
  producerName: string;
  producerSlug: string;
  customerName: string;
  phone: string;
  quantity: number;
  meal: string;
  startDate: string;
  createdAt: string;
  stale: boolean;
  /** طلب أسرة «مراجعة المتجر» التجريبية. */
  trial?: boolean;
};
export function OrdersAdmin() {
  const r = useResource<{ orders: AdminOrder[] }>("/api/admin/orders");
  const [filter, setFilter] = useState("open");
  const open = ["pending", "accepted", "preparing", "ready"];
  const list = (r.data?.orders ?? []).filter((o) =>
    filter === "all"
      ? true
      : filter === "stale"
        ? o.stale
        : filter === "open"
          ? open.includes(o.status)
          : !open.includes(o.status),
  );
  return (
    <section>
      <h2>متابعة الطلبات</h2>
      <p className={s.muted}>
        للاطلاع والمتابعة فقط؛ الأسرة المنتجة تدير حالة طلبها. الاتفاق والسداد
        خارج الموقع.
      </p>
      <Message error={r.error} />
      <div className={s.actions} role="group" aria-label="تصفية الطلبات">
        {[
          ["open", "قيد التنفيذ"],
          ["stale", "بلا رد منذ 24 ساعة"],
          ["done", "منتهية"],
          ["all", "الكل"],
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={s.buttonSecondary}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {!r.data && !r.error ? (
        <p role="status">جارٍ تحميل الطلبات…</p>
      ) : list.length ? (
        list.map((o) => (
          <article
            key={o.id}
            className={`${s.card} ${o.stale ? s.cardNew : ""}`}
          >
            <div className={s.orderHead}>
              <h3>{o.productName}</h3>
              <span className={o.stale ? s.tagNew : s.tag}>
                {o.stale
                  ? "بلا رد +24 ساعة"
                  : (orderStatus[o.status] ?? o.status)}
              </span>
            </div>
            <p>
              الأسرة المنتجة:{" "}
              <a href={`/producers/${o.producerSlug}`}>{o.producerName}</a>
            </p>
            <p>
              العميل: {o.customerName} —{" "}
              <a href={`tel:${o.phone}`} dir="ltr">
                {o.phone}
              </a>
            </p>
            <p>
              {o.quantity} · {o.meal ? `${meals[o.meal] ?? o.meal} · ` : ""}من{" "}
              <bdi>{o.startDate}</bdi> · أُرسل{" "}
              <bdi>
                {new Date(o.createdAt).toLocaleString("ar-SA-u-nu-latn")}
              </bdi>
            </p>
            {o.trial && (
              // طلب تجريبي لحسابات مراجعة المتجر: يحذفه المدير العام بمتعلقاته (طلب المالك 2026-12-18).
              <p>
                <button
                  type="button"
                  className={s.buttonSecondary}
                  disabled={r.busy}
                  onClick={async () => {
                    if (
                      await askConfirm(
                        `حذف الطلب التجريبي «${o.productName}» نهائيًا مع محادثته وتقييماته وإشعاراته؟ لا يمكن التراجع.`,
                        { danger: true },
                      )
                    )
                      void r.write(
                        "DELETE",
                        { id: o.id },
                        "حُذف الطلب التجريبي",
                      );
                  }}
                >
                  حذف الطلب التجريبي
                </button>
              </p>
            )}
          </article>
        ))
      ) : (
        <p className={s.notice}>لا توجد طلبات في هذا التصنيف.</p>
      )}
    </section>
  );
}
/** قالب الواجهة: الباب النجدي أو الكلاسيكي أو الحديث أو البوابة والمائدة، ويسري فورًا على كل الصفحات. */
export function TemplateAdmin() {
  const r = useResource<{
    template: "najdi" | "classic" | "modern" | "gate";
  }>("/api/admin/settings");
  const options = [
    [
      "najdi",
      "الباب النجدي",
      "جدار طين وباب ونوافذ خشب، والأقسام نوافذ، والتوفر أبواب.",
    ],
    [
      "classic",
      "الكلاسيكي",
      "القوس النجدي وطبق الخوص وصور الأطباق، كما كان الموقع.",
    ],
    [
      "modern",
      "الحديث",
      "ألوان الورق والزيتون، وأعلى الرئيسية «مقدمة الرئيسية»: عنوان بمدن الأسر وصور أطباق حقيقية وثلاث خطوات وزرا «تصفح الأكلات» و«سجّل أسرتك».",
    ],
    [
      "gate",
      "البوابة والمائدة",
      "الشكل القديم: البوابة بصحون آخر الأطباق، ومائدة اليوم، وزرا «متوفر الآن» و«اطلب الآن» أعلى الرئيسية، ولو أُخفيت من «الإعدادات ← الرئيسية».",
    ],
  ] as const;
  return (
    <section>
      <h2>قالب الموقع</h2>
      <Message error={r.error} success={r.success} />
      {!r.data && !r.error ? (
        <p role="status">جارٍ تحميل القالب…</p>
      ) : (
        <fieldset className={`${s.card} ${s.form}`}>
          <legend>اختر قالب الواجهة</legend>
          {options.map(([id, label, hint]) => (
            <label key={id} className={s.field}>
              <span>
                <input
                  type="radio"
                  name="template"
                  value={id}
                  checked={r.data?.template === id}
                  disabled={r.busy}
                  onChange={() =>
                    r.write("PUT", { template: id }, "تم تفعيل القالب")
                  }
                />{" "}
                <strong>{label}</strong>
                {r.data?.template === id ? " (المفعّل)" : ""}
              </span>
              <small>{hint}</small>
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}
/** يوحّد الهمزات والتاء المربوطة والياء والتشكيل حتى يجد البحث «اعتماد» و«إعتماد». */
function normalizeSearch(v: string) {
  return v
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}
/**
 * النص بمتغيّر مثل «إضافة لـ{meal}» يظهر في الموقع «إضافة لـفطور» (ملاحظة المالك 2026-12-18: بحث عنه
 * بصيغته الظاهرة فلم يجده). يطابق إن احتوى البحث جزءًا ثابتًا من النص (3 أحرف فأكثر) بين المتغيرات.
 */
function templateMatch(text: string, q: string) {
  if (!q || !text.includes("{")) return false;
  return normalizeSearch(text)
    .split(/\{\w+\}/)
    .map((part) => part.trim())
    .some((part) => part.length >= 3 && q.includes(part));
}
type AdminText = {
  key: string;
  value: string;
  original: string;
  edited: boolean;
  hidden: boolean;
};
/** نصوص الموقع: تعديل أي نص ظاهر، أو حذفه، أو إعادته للأصل. */
export function TextsAdmin() {
  const { tx } = useTx();
  const r = useResource<{ texts: AdminText[] }>("/api/admin/texts");
  const [query, setQuery] = useState("");
  // القسم (الواجهة، واجهة العميل، واجهة الأسرة، الرسائل، التنبيهات…) تبويبات، وفي القسم تبويب لكل صفحة
  // أو مكان (طلب المالك 2026-12-19: «أي شيء يكون في تبويب تقسيم سهل الوصول له»).
  const [section, setSection] = useState("");
  const [page, setPage] = useState("");
  const q = normalizeSearch(query);
  const groupOf = (t: AdminText) =>
    (siteTextLabels[t.key as SiteTextKey] ?? ["أخرى"])[0];
  const inSection = (r.data?.texts ?? []).filter(
    (t) => !section || siteTextSection(groupOf(t)) === section,
  );
  const pageCount = (name: string) =>
    inSection.filter((t) => groupOf(t) === name).length;
  const pages = section
    ? [
        ...(siteTextSections.find(([name]) => name === section)?.[1] ?? []),
        ...new Set(inSection.map(groupOf)),
      ].filter((name, i, list) => list.indexOf(name) === i && pageCount(name))
    : [];
  const all = inSection.filter((t) => !page || groupOf(t) === page);
  const sectionCount = (name: string) =>
    (r.data?.texts ?? []).filter(
      (t) =>
        siteTextSection(
          (siteTextLabels[t.key as SiteTextKey] ?? ["أخرى"])[0],
        ) === name,
    ).length;
  // البحث في اسم القسم ووصف النص ونصه الحالي والأصلي؛ والفقرة تظهر كاملة إن طابق عنوانها أو نصها.
  const matches = (t: AdminText) => {
    const [group, label] = siteTextLabels[t.key as SiteTextKey] ?? [
      "أخرى",
      t.key,
    ];
    return [group, label, t.value, t.original].some(
      (v) => normalizeSearch(v).includes(q) || templateMatch(v, q),
    );
  };
  const shown = new Set(
    all
      .filter((t) => {
        if (!q || matches(t)) return true;
        const key = t.key as SiteTextKey;
        const pair =
          siteTextParagraphs.get(key) ??
          [...siteTextParagraphs].find(([, text]) => text === key)?.[0];
        const other = pair && all.find((x) => x.key === pair);
        return Boolean(other && matches(other));
      })
      .map((t) => t.key),
  );
  const groups = new Map<string, AdminText[]>();
  for (const t of all) {
    if (!shown.has(t.key)) continue;
    const [group] = siteTextLabels[t.key as SiteTextKey] ?? ["أخرى", t.key];
    groups.set(group, [...(groups.get(group) ?? []), t]);
  }
  return (
    <section>
      <h2>نصوص الموقع</h2>
      <p className={s.muted}>{tx("admin.texts.intro")}</p>
      <div
        className={s.textTabs}
        role="tablist"
        aria-label={tx("admin.texts.section")}
      >
        {["", ...siteTextSections.map(([name]) => name), "أخرى"]
          .filter((name) => !name || sectionCount(name) > 0)
          .map((name) => (
            <button
              key={name || "all"}
              type="button"
              role="tab"
              aria-selected={section === name}
              className={s.textTab}
              onClick={(e) => {
                setSection(name);
                setPage("");
                e.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "nearest",
                });
              }}
            >
              {name
                ? `${name} (${sectionCount(name)})`
                : tx("admin.texts.allSections")}
            </button>
          ))}
      </div>
      {pages.length > 1 && (
        <div
          className={`${s.textTabs} ${s.textSubTabs}`}
          role="tablist"
          aria-label={`صفحات ${section}`}
        >
          {["", ...pages].map((name) => (
            <button
              key={name || "all"}
              type="button"
              role="tab"
              aria-selected={page === name}
              className={s.textTab}
              onClick={(e) => {
                setPage(name);
                e.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "nearest",
                });
              }}
            >
              {name ? `${name} (${pageCount(name)})` : `كل ${section}`}
            </button>
          ))}
        </div>
      )}
      <label className={s.field}>
        بحث في النصوص
        <input
          type="search"
          value={query}
          placeholder="اكتب كلمة من النص أو اسم مكانه، مثل: البحث، الاعتماد، التقييم"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {(q || section || page) && r.data && (
        <p className={s.muted} role="status">
          {shown.size ? `${shown.size} نتيجة` : "لا توجد نصوص مطابقة."}
        </p>
      )}
      <Message error={r.error} success={r.success} />
      {!r.data && !r.error && <p role="status">جارٍ تحميل النصوص…</p>}
      {[...groups].map(([group, items]) => (
        <fieldset key={group} className={`${s.card} ${s.textList}`}>
          <legend>{group}</legend>
          {items.map((t) => {
            const key = t.key as SiteTextKey;
            // فقرة: عنوانها ونصها سطران متلاصقان في إطار واحد.
            const textKey = siteTextParagraphs.get(key);
            const text = textKey && items.find((x) => x.key === textKey);
            if (text)
              return (
                <div
                  key={t.key}
                  className={s.textPair}
                  role="group"
                  aria-label={siteTextLabels[key][1]}
                >
                  <TextRow item={t} resource={r} />
                  <TextRow item={text} resource={r} />
                </div>
              );
            if ([...siteTextParagraphs.values()].includes(key)) return null;
            return <TextRow key={t.key} item={t} resource={r} />;
          })}
        </fieldset>
      ))}
    </section>
  );
}
type TextsResource = ReturnType<typeof useResource<{ texts: AdminText[] }>>;
/**
 * سطر نص مضغوط (طلب المالك 2026-11-26): الوصف والنص الحالي في سطر، وأمامه زر ⋮ فيه
 * تعديل، وحفظ أثناء التعديل، وإخفاء أو إظهار، وحذف، واستعادة الأصل.
 */
function TextRow({
  item,
  resource: r,
}: {
  item: AdminText;
  resource: TextsResource;
}) {
  const { tx } = useTx();
  const label = siteTextLabels[item.key as SiteTextKey]?.[1] ?? item.key;
  const id = "text-" + item.key.replace(/\W/g, "-");
  const [draft, setDraft] = useState(item.value);
  const [editing, setEditing] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => setDraft(item.value), [item.value]);
  // القائمة تُغلق بالضغط خارجها.
  useEffect(() => {
    const out = (e: PointerEvent) => {
      const el = menu.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, []);
  // الحقل يتمدد مع النص: سطر للقصير، ويطول كلما زادت الكتابة.
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [draft, editing]);
  const status = [
    item.hidden ? tx("admin.texts.hiddenTag") : "",
    !item.edited
      ? ""
      : item.value === ""
        ? tx("admin.texts.deletedTag")
        : tx("admin.texts.editedTag"),
  ]
    .filter(Boolean)
    .join("، ");
  const isTitle = siteTextTitleKeys.has(item.key as SiteTextKey);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  const act = (body: Record<string, unknown>) => {
    close();
    r.write(
      "PUT",
      { key: item.key, ...body },
      "hidden" in body
        ? body.hidden
          ? "أُخفي النص"
          : "ظهر النص"
        : body.value === null
          ? "أُعيد النص إلى أصله"
          : body.value === ""
            ? "حُذف النص"
            : "حُفظ النص",
    );
  };
  const save = async () => {
    close();
    await r.write("PUT", { key: item.key, value: draft }, "حُفظ النص");
    setEditing(false);
  };
  const changed = draft !== item.value;
  return (
    <div className={s.textRow} data-editing={editing || undefined}>
      <div className={s.textHead}>
        <label htmlFor={id} id={id + "-label"} className={s.textLabel}>
          {label}
          {status && <small> ({status})</small>}
        </label>
        <details className={s.textMenu} ref={menu} data-keep-open>
          <summary aria-label={tx("admin.texts.menu", { name: label })}>
            ⋮
          </summary>
          <div className={s.textMenuList}>
            {editing ? (
              <>
                <button
                  type="button"
                  disabled={r.busy || !changed}
                  onClick={save}
                >
                  {tx("admin.texts.save")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    setDraft(item.value);
                    setEditing(false);
                  }}
                >
                  {tx("admin.texts.cancel")}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  close();
                  setEditing(true);
                  requestAnimationFrame(() => box.current?.focus());
                }}
              >
                {tx("admin.texts.edit")}
              </button>
            )}
            <button
              type="button"
              disabled={r.busy}
              onClick={() => act({ hidden: !item.hidden })}
            >
              {tx(
                item.hidden
                  ? isTitle
                    ? "admin.texts.showTitle"
                    : "admin.texts.showText"
                  : isTitle
                    ? "admin.texts.hideTitle"
                    : "admin.texts.hideText",
              )}
            </button>
            {item.edited && (
              <button
                type="button"
                disabled={r.busy}
                onClick={() => act({ value: null })}
              >
                {tx("admin.texts.restore")}
              </button>
            )}
            <button
              type="button"
              className={s.textMenuDanger}
              disabled={r.busy || item.value === ""}
              onClick={() => act({ value: "" })}
            >
              {tx("admin.texts.delete")}
            </button>
          </div>
        </details>
      </div>
      {editing ? (
        <div className={s.textEdit}>
          <textarea
            id={id}
            ref={box}
            rows={1}
            className={s.autoGrow}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            className={s.button}
            disabled={r.busy || !changed}
            onClick={save}
          >
            {tx("admin.texts.save")}
          </button>
        </div>
      ) : (
        // مجموعة باسم الوصف: يقرأ قارئ الشاشة «الوصف» ثم النص الحالي.
        <div
          id={id}
          role="group"
          aria-labelledby={id + "-label"}
          className={s.textValue}
          data-empty={!item.value || undefined}
        >
          {item.value || tx("admin.texts.deletedValue")}
        </div>
      )}
    </div>
  );
}

type AppLinksData = {
  androidPackage: string;
  androidFingerprints: string[];
  iosAppIds: string[];
  showAppStore: boolean;
  showPlayStore: boolean;
};
/** ربط تطبيقي قوقل بلاي وآبل بالموقع: يُعبَّأ مرة بعد إنشاء التطبيق في المتجر. */
export function AppLinksAdmin() {
  const r = useResource<{ links: AppLinksData }>("/api/admin/app-links");
  const links = r.data?.links;
  const lines = (v: FormDataEntryValue | null) =>
    String(v ?? "")
      .split(/\s*[\n,]\s*/)
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <section>
      <h2>تطبيق الجوال</h2>
      <p className={s.muted}>
        التطبيق يعرض الموقع نفسه، فكل تعديل ننشره يظهر فيه فورًا دون تحديث
        المتجر. هذه البيانات تُعبَّأ مرة واحدة بعد إنشاء التطبيق، وتُنشر في
        <bdi> /.well-known/assetlinks.json </bdi>و
        <bdi> /.well-known/apple-app-site-association</bdi>.
      </p>
      <Message error={r.error} success={r.success} />
      {!links && !r.error ? (
        <p role="status">جارٍ التحميل…</p>
      ) : links ? (
        <form
          key={JSON.stringify(links)}
          className={`${s.card} ${s.form}`}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            r.write(
              "PUT",
              {
                androidPackage: String(f.get("androidPackage") ?? "").trim(),
                androidFingerprints: lines(f.get("androidFingerprints")),
                iosAppIds: lines(f.get("iosAppIds")),
                showAppStore: f.get("showAppStore") === "on",
                showPlayStore: f.get("showPlayStore") === "on",
              },
              "حُفظت إعدادات التطبيق",
            );
          }}
        >
          <div className={s.field}>
            <label htmlFor="app-android-package">
              اسم حزمة أندرويد (Package name)
            </label>
            <input
              id="app-android-package"
              name="androidPackage"
              dir="ltr"
              placeholder="com.jdatna.app"
              defaultValue={links.androidPackage}
            />
          </div>
          <div className={s.field}>
            <label htmlFor="app-android-fingerprints">
              بصمة شهادة التوقيع SHA-256 من Play Console (سطر لكل بصمة)
            </label>
            <textarea
              id="app-android-fingerprints"
              name="androidFingerprints"
              dir="ltr"
              rows={3}
              defaultValue={links.androidFingerprints.join("\n")}
            />
          </div>
          <div className={s.field}>
            <label htmlFor="app-ios-ids">
              معرّف تطبيق آبل TeamID.BundleID (سطر لكل معرّف)
            </label>
            <textarea
              id="app-ios-ids"
              name="iosAppIds"
              dir="ltr"
              rows={2}
              placeholder="ABCDE12345.com.jdatna.app"
              defaultValue={links.iosAppIds.join("\n")}
            />
          </div>
          <fieldset className={s.field}>
            <legend>أزرار تحميل التطبيق أسفل الموقع</legend>
            <p className={s.muted}>
              زر «حمّل من App Store» ظاهر دائمًا (تطبيق الآيفون منشور). وزر
              Google Play يظهر وحده عند نشر التطبيق في المتجر، أو بتفعيله هنا.
              لا تظهر الأزرار داخل التطبيقين نفسيهما.
            </p>
            <input type="hidden" name="showAppStore" value="on" />
            <label className={s.checks}>
              <input
                type="checkbox"
                name="showPlayStore"
                defaultChecked={links.showPlayStore}
              />
              زر «احصل عليه من Google Play» (أندرويد)
            </label>
          </fieldset>
          <button className={s.button} disabled={r.busy}>
            {r.busy ? "جارٍ الحفظ…" : "حفظ بيانات التطبيق"}
          </button>
        </form>
      ) : null}
    </section>
  );
}

type StoreReview = {
  until: string | null;
  client: boolean;
  family: boolean;
  familySlug: string;
  usernames: { client: string; family: string };
  phones: { client: string; family: string; signup: string };
  code: string;
};
/**
 * حسابات مراجعة المتاجر (Apple وGoogle): المالك يختار كلمة المرور هنا فلا تُحفظ في المستودع،
 * و«وضع المراجعة» يوقف رمز SMS لرقم إنشاء الحساب التجريبي فقط حتى تنتهي مدته.
 */
export function StoreReviewAdmin() {
  const r = useResource<StoreReview>("/api/admin/store-review");
  const d = r.data;
  const local = (p: string) => p.replace("+966", "0");
  return (
    <section>
      <h2>مراجعة المتاجر</h2>
      <p className={s.muted}>
        حسابان لمراجع Apple وGoogle يدخلان باسم المستخدم وكلمة المرور بلا رمز
        جوال: حساب عميل وحساب أسرة منتجة، ومعهما طبق وطلب ومحادثة تجريبية.
        الأسرة التجريبية لا تظهر في قوائم الموقع، ولا يتعامل معها إلا حساب
        مراجعة، وحساب المراجعة لا يطلب من أسرة حقيقية.
      </p>
      <Message error={r.error} success={r.success} />
      {!d && !r.error ? (
        <p role="status">جارٍ التحميل…</p>
      ) : d ? (
        <>
          <div className={s.card}>
            <p>
              حساب العميل: <bdi dir="ltr">{d.usernames.client}</bdi>{" "}
              {d.client ? "✅ جاهز" : "— لم يُنشأ بعد"}
            </p>
            <p>
              حساب الأسرة: <bdi dir="ltr">{d.usernames.family}</bdi>{" "}
              {d.family ? "✅ جاهز" : "— لم يُنشأ بعد"}
              {d.family && (
                <>
                  {" "}
                  (<a href={`/producers/${d.familySlug}`}>صفحة الأسرة</a>)
                </>
              )}
            </p>
            <p>
              وضع المراجعة:{" "}
              {d.until
                ? `مفتوح حتى ${new Date(d.until).toLocaleString("ar-SA-u-nu-latn")}`
                : "مغلق"}
            </p>
            <p className={s.muted}>
              أثناء وضع المراجعة فقط يُنشأ حساب جديد بالرقم{" "}
              <bdi dir="ltr">{local(d.phones.signup)}</bdi> والرمز{" "}
              <bdi dir="ltr">{d.code}</bdi> بلا رسالة (لعرض إنشاء الحساب ثم
              حذفه). باقي الأرقام يصلها رمز SMS كالمعتاد دائمًا.
            </p>
          </div>
          <form
            className={`${s.card} ${s.form}`}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const password = String(f.get("password") ?? "");
              if (password !== String(f.get("confirm") ?? "")) {
                r.setError("كلمتا المرور غير متطابقتين");
                return;
              }
              if (
                await r.write(
                  "PUT",
                  {
                    ...(password ? { password } : {}),
                    days: Number(f.get("days")),
                  },
                  "حُفظت إعدادات مراجعة المتجر",
                )
              )
                form.reset();
            }}
          >
            <PasswordField
              id="review-password"
              label="كلمة مرور الحسابين (ثمانية أحرف على الأقل؛ اتركها فارغة للإبقاء على الحالية)"
              name="password"
              autoComplete="new-password"
              minLength={8}
              required={!d.client || !d.family}
            />
            <PasswordField
              id="review-confirm"
              label="تأكيد كلمة المرور"
              name="confirm"
              autoComplete="new-password"
            />
            <div className={s.field}>
              <label htmlFor="review-days">مدة وضع المراجعة</label>
              <select id="review-days" name="days" defaultValue="14">
                <option value="1">يوم واحد</option>
                <option value="7">سبعة أيام</option>
                <option value="14">أسبوعان (حتى تنتهي مراجعة المتجر)</option>
                <option value="30">شهر</option>
                <option value="0">إغلاق وضع المراجعة الآن</option>
              </select>
            </div>
            <button className={s.button} disabled={r.busy}>
              {r.busy ? "جارٍ التجهيز…" : "تجهيز الحسابين وحفظ المدة"}
            </button>
          </form>
        </>
      ) : null}
    </section>
  );
}

/** حقول نموذج «إضافة منتج» عند الأسر: إخفاء أو حذف أو إعادة كل حقل. */
export function ProductFieldsAdmin() {
  const r = useResource<{ fields: ProductFields }>("/api/admin/product-fields");
  const fields = r.data?.fields;
  const set = (key: string, state: ProductFieldState) =>
    r.write(
      "PUT",
      { key, state },
      state === "deleted"
        ? "حُذف الحقل من النموذج"
        : state === "hidden"
          ? "أُخفي الحقل"
          : "ظهر الحقل",
    );
  const shown = productFieldKeys.filter((k) => fields?.[k] !== "deleted");
  const deleted = productFieldKeys.filter((k) => fields?.[k] === "deleted");
  return (
    <section aria-labelledby="product-fields-title">
      <h2 id="product-fields-title">حقول إضافة المنتج</h2>
      <p className={s.muted}>
        الحقول التي تظهر للأسرة عند إضافة منتج. اسم المنتج والقسم أساسيان ولا
        يُخفيان. الحقل المخفي أو المحذوف لا يظهر في النموذج، وتبقى قيم المنتجات
        السابقة كما هي.
      </p>
      <Message error={r.error} success={r.success} />
      {!fields && !r.error && <p role="status">جارٍ التحميل…</p>}
      {fields && (
        <div className={s.productRows}>
          {shown.map((k) => (
            <div className={s.productRow} key={k}>
              <span className={s.productInfo}>
                {productFieldLabels[k]}
                {fields[k] === "hidden" && (
                  <em className={s.hiddenTag}> · مخفي</em>
                )}
              </span>
              <div className={s.productActions}>
                <button
                  type="button"
                  disabled={r.busy}
                  onClick={() =>
                    set(k, fields[k] === "hidden" ? "shown" : "hidden")
                  }
                  aria-label={`${fields[k] === "hidden" ? "إظهار" : "إخفاء"} حقل ${productFieldLabels[k]}`}
                >
                  {fields[k] === "hidden" ? "إظهار" : "إخفاء"}
                </button>
                <button
                  type="button"
                  className={s.deleteAction}
                  disabled={r.busy}
                  onClick={async () => {
                    if (
                      await askConfirm(
                        `حذف حقل «${productFieldLabels[k]}» من نموذج إضافة المنتج؟ يمكنك استعادته لاحقًا.`,
                        { danger: true },
                      )
                    )
                      set(k, "deleted");
                  }}
                  aria-label={`حذف حقل ${productFieldLabels[k]}`}
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
          {deleted.length > 0 && (
            <>
              <h3>حقول محذوفة</h3>
              {deleted.map((k) => (
                <div className={s.productRow} key={k}>
                  <span className={s.productInfo}>
                    <s>{productFieldLabels[k]}</s>
                  </span>
                  <div className={s.productActions}>
                    <button
                      type="button"
                      disabled={r.busy}
                      onClick={() => set(k, "shown")}
                      aria-label={`استعادة حقل ${productFieldLabels[k]}`}
                    >
                      استعادة
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}

type Suggestion = {
  id: string;
  name: string | null;
  contact: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
};
/** الاقتراحات: يرسلها الجميع، ويقرؤها مسؤول الإدارة فقط. */
export function SuggestionsAdmin() {
  const r = useResource<{ suggestions: Suggestion[] }>(
    "/api/admin/suggestions",
  );
  const list = r.data?.suggestions ?? [];
  const unread = list.filter((x) => !x.readAt).length;
  return (
    <section aria-label="الاقتراحات">
      <h2>الاقتراحات</h2>
      <p className={s.muted}>
        يرسلها الزوار والأعضاء من صفحة «الاقتراحات»، ولا يراها غيرك.
        {unread > 0 && ` جديدة: ${unread}.`}
      </p>
      <Message error={r.error} success={r.success} />
      {!r.data && !r.error && <p role="status">جارٍ تحميل الاقتراحات…</p>}
      {r.data && list.length === 0 && (
        <p className={s.notice}>لا توجد اقتراحات بعد.</p>
      )}
      {list.map((x) => (
        <article
          key={x.id}
          className={s.card}
          style={x.readAt ? undefined : { borderColor: "#9c2f1e" }}
        >
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {x.body}
          </p>
          <p className={s.muted}>
            {x.name || "زائر"}
            {x.contact && (
              <>
                {" "}
                · <bdi dir="ltr">{x.contact}</bdi>
              </>
            )}{" "}
            ·{" "}
            {new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Riyadh",
            }).format(new Date(x.createdAt))}
            {!x.readAt && " · جديد"}
          </p>
          <div className={s.actions}>
            {!x.readAt && (
              <button
                type="button"
                className={s.buttonSecondary}
                disabled={r.busy}
                onClick={() =>
                  r.write("PUT", { id: x.id, action: "read" }, "عُلّم مقروءًا")
                }
              >
                تعليمه مقروءًا
              </button>
            )}
            <button
              type="button"
              className={s.danger}
              disabled={r.busy}
              onClick={async () => {
                if (await askConfirm("حذف هذا الاقتراح؟", { danger: true }))
                  r.write("PUT", { id: x.id, action: "delete" }, "حُذف");
              }}
            >
              حذف
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

/** هوية القسم: برواز يظهر حول بطاقات منتجاته، بلون كل أسرة. */
function CategoryFrame({ category }: { category: AdminCategory }) {
  const current = frameFor(category.id, category.frame);
  const [type, setType] = useState(current.type);
  const [thick, setThick] = useState(String(current.thick));
  const [state, setState] = useState("");
  const look = (id: string) =>
    identityProps(
      "site",
      { palette: "c8-4", pattern: "plain", effect: "soft", scale: 2 },
      { chosen: id },
    );
  async function choose(nextType: string, nextThick: string) {
    const before = [type, thick];
    setType(nextType);
    setThick(nextThick);
    setState("");
    try {
      await api("/api/admin/categories/frame", {
        method: "PUT",
        saved: "حُفظ إطار الأقسام",
        body: JSON.stringify({
          id: category.id,
          frame: `${nextType}-${nextThick}`,
        }),
      });
      setState("تم حفظ برواز القسم ✓");
    } catch (e) {
      setType(before[0]);
      setThick(before[1]);
      setState((e as Error).message);
    }
  }
  return (
    <fieldset className={s.frameChoices}>
      <legend>
        هوية القسم: البرواز حول بطاقات منتجاته ({categoryFrames.length} برواز)
      </legend>
      {frameTypes.map((f) => {
        const p = look(`${f.id}-${thick}`);
        return (
          <label
            key={f.id}
            className={`${s.frameSwatch} ${p.className}`}
            style={p.style}
          >
            <input
              type="radio"
              name={"frame-" + category.id}
              checked={type === f.id}
              onChange={() => choose(f.id, thick)}
            />{" "}
            {f.name}
          </label>
        );
      })}
      <div
        className={s.frameThickness}
        role="radiogroup"
        aria-label="سماكة البرواز"
      >
        {frameThickness.map((k) => (
          <label key={k.id} className={s.optionChip}>
            <input
              type="radio"
              name={"thick-" + category.id}
              checked={thick === k.id}
              onChange={() => choose(type, k.id)}
            />{" "}
            {k.name}
          </label>
        ))}
      </div>
      <p role="status" className={s.muted}>
        {state}
      </p>
    </fieldset>
  );
}

/**
 * إثبات ملكية النطاق لدى المركز السعودي للأعمال (طريقة Meta Tag): المالك يلصق الرمز أو الوسم
 * كاملًا، فيظهر الوسم في <head> كل صفحة بعد الحفظ مباشرة.
 */
export function DomainVerificationAdmin() {
  const r = useResource<{ code: string }>("/api/admin/verification");
  const code = r.data?.code;
  return (
    <section>
      <h2>إثبات ملكية النطاق</h2>
      <p className={s.muted}>
        للمركز السعودي للأعمال بطريقة «وسم Meta». الصق الرمز أو الوسم كاملًا كما
        يظهر في المنصة، ثم احفظ. يظهر الوسم في الصفحة الرئيسية فورًا، وبعدها
        اضغط «تحقق من إثبات الملكية» في المنصة. إن مُسحت الخانة يعود الرمز
        المسجّل (نفسه في سجل DNS).
      </p>
      <Message error={r.error} success={r.success} />
      {code === undefined && !r.error ? (
        <p role="status">جارٍ التحميل…</p>
      ) : code !== undefined ? (
        <form
          key={code}
          className={`${s.card} ${s.form} domain-verify`}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            r.write(
              "PUT",
              { code: String(f.get("code") ?? "") },
              "حُفظ رمز إثبات الملكية",
            );
          }}
        >
          <div className={s.field}>
            <label htmlFor="domain-verification">
              رمز التحقق أو الوسم كاملًا
            </label>
            <textarea
              id="domain-verification"
              name="code"
              dir="ltr"
              rows={3}
              placeholder='<meta name="domain-verification" content="…">'
              defaultValue={code}
            />
          </div>
          {code ? (
            <p className={s.notice}>
              الوسم الظاهر الآن في الموقع:
              <br />
              <code dir="ltr">
                {`<meta name="domain-verification" content="${code}">`}
              </code>
            </p>
          ) : (
            <p className={s.muted}>لا يوجد رمز محفوظ.</p>
          )}
          <button className={s.button} disabled={r.busy}>
            {r.busy ? "جارٍ الحفظ…" : "حفظ"}
          </button>
        </form>
      ) : null}
    </section>
  );
}
