"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { useTx } from "@/components/site-texts";
import { categoryLabel } from "@/lib/category-label";
import { useEffect, useState } from "react";
import { enterNext } from "./enter-next";
import type { Product, Category } from "@/lib/types";
import { ProductPhoto } from "./product-photo";
import { LibraryPicker, type LibraryPhoto } from "./library";
import { DeliveryScopeFields, readDeliveryScope } from "./delivery-scope";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import {
  fieldShown,
  type ProductFieldKey,
  type ProductFields,
} from "@/lib/product-fields";
/** حقل أخفته الإدارة: لا يظهر، وتبقى قيمته السابقة كما هي عند الحفظ. */
function Keep({ name, value }: { name: string; value: unknown }) {
  return <input type="hidden" name={name} value={String(value ?? "")} />;
}
import { productStatusLabels } from "@/lib/site-texts";
import { ShareAction } from "./share-action";
export function Products() {
  const session = useSession();
  const { tx, txb } = useTx();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [familyScope, setFamilyScope] = useState<{
    deliveryScope: "coverage" | "kingdom";
    shippingFee: number | null;
  }>({ deliveryScope: "coverage", shippingFee: null });
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [contactPrice, setContactPrice] = useState(false);
  const [libraryPhoto, setLibraryPhoto] = useState("");
  const [fields, setFields] = useState<ProductFields | null>(null);
  // أسماء حالة المنتج من «نصوص الموقع» (جاهز، غير جاهز، حسب الطلب).
  const [statusLabels, setStatusLabels] = useState<Record<string, string>>(
    productStatusLabels(),
  );
  const show = (k: ProductFieldKey) => fieldShown(fields, k);
  async function load() {
    const [p, c] = await Promise.all([
      api<{
        products: Product[];
        fields?: ProductFields;
        statusLabels?: Record<string, string>;
      }>("/api/producer/products"),
      api<{
        categories: Category[];
        profile: {
          categoryIds?: string[];
          deliveryScope?: "coverage" | "kingdom";
          shippingFee?: number | null;
        } | null;
      }>("/api/producer/profile"),
    ]);
    setProducts(p.products);
    if (p.statusLabels) setStatusLabels(p.statusLabels);
    setFields(p.fields ?? null);
    setCategories(c.categories);
    setMine(c.profile?.categoryIds ?? []);
    setFamilyScope({
      deliveryScope: c.profile?.deliveryScope ?? "coverage",
      shippingFee: c.profile?.shippingFee ?? null,
    });
  }
  useEffect(() => {
    if (session.user?.role === "producer" || session.user?.role === "admin")
      load()
        .catch((e) => setError(e.message))
        .finally(() => setLoaded(true));
  }, [session.user]);
  // المنتجات مجمّعة في أقسام الأسرة: يُفتح القسم فتظهر منتجاته وأمام كل منتج أزراره.
  const groups = [
    ...categories
      .filter(
        (c) =>
          mine.includes(c.id) ||
          products.some((p) => p.categoryIds?.includes(c.id)),
      )
      .map((c) => ({
        id: c.id,
        label: categoryLabel(c, categories),
        items: products.filter((p) => p.categoryIds?.includes(c.id)),
      })),
    {
      id: "",
      label: txb("x.familyProducts.common.noCategory"),
      items: products.filter(
        (p) =>
          !p.categoryIds?.some((id) => categories.some((c) => c.id === id)),
      ),
    },
  ].filter((g) => g.items.length);
  async function manage(p: Product, action: "hide" | "show" | "delete") {
    if (
      action === "delete" &&
      !(await askConfirm(
        txb("x.familyProducts.products.confirmDelete", { name: p.name }),
        { danger: true },
      ))
    )
      return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const done =
        action === "delete"
          ? txb("x.familyProducts.products.deleted", { name: p.name })
          : action === "hide"
            ? txb("x.familyProducts.products.hidden", { name: p.name })
            : txb("x.familyProducts.products.shown", { name: p.name });
      await api("/api/producer/products", {
        method: "PUT",
        saved: done,
        body: JSON.stringify({ id: p.id, action }),
      });
      await load();
      setSuccess(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function edit(p: Product | null) {
    setEditing(p);
    setLibraryPhoto("");
    setContactPrice(p?.price === null);
    setSuccess("");
    setError("");
  }
  // زر (+) في القائمة السفلية يفتح «منتج جديد» مباشرة (?new=1).
  // biome-ignore lint/correctness/useExhaustiveDependencies: مرة واحدة عند الفتح.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") !== "1") return;
    edit(null);
    window.history.replaceState(null, "", window.location.pathname);
    requestAnimationFrame(() =>
      document
        .querySelector("form[data-product-form]")
        ?.scrollIntoView({ block: "start" }),
    );
  }, []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const f = new FormData(e.currentTarget);
    const categoryIds = f.getAll("categoryIds").map(String);
    if (!categoryIds.length) {
      setError(txb("x.familyProducts.products.errorCategory"));
      return;
    }
    const price = !show("price")
      ? (editing?.price ?? null)
      : contactPrice
        ? null
        : Number(f.get("price"));
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError(txb("x.familyProducts.products.errorPrice"));
      return;
    }
    const payload: Record<string, unknown> = {
      id: editing?.id,
      name: f.get("name"),
      description: f.get("description"),
      price,
      unit: f.get("unit"),
      status: f.get("status"),
      categoryIds,
      ...(libraryPhoto ? { libraryPhotoId: libraryPhoto } : {}),
      ...readDeliveryScope(f),
      allergens: String(f.get("allergens") || "")
        .split("،")
        .map((v) => v.trim())
        .filter(Boolean),
    };
    for (const k of [
      "ingredients",
      "storage",
      "shelfLife",
      "preparationTime",
      "story",
    ])
      payload[k] = f.get(k) || null;
    setBusy(true);
    try {
      // المصطلح واحد (قرار المالك 2026-11-23): «إضافة المنتج» ← «تمت إضافة المنتج»، و«حفظ التعديلات» ← «تم حفظ التعديلات».
      const done = editing
        ? txb("x.familyProducts.products.savedEdit")
        : txb("x.familyProducts.products.savedNew");
      await api("/api/producer/products", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(payload),
        saved: done,
      });
      await load();
      setEditing(undefined);
      setSuccess(`${done} ✓`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      <h1>{txb("x.familyProducts.products.title")}</h1>
      <Guard {...session} />
      {session.ready && session.user && session.user.role === "customer" && (
        <p className={s.notice}>
          {tx("x.familyProducts.products.customerNotice")}{" "}
          <a href="/register">
            {txb("x.familyProducts.products.customerNoticeLink")}
          </a>
          .
        </p>
      )}
      {session.user && session.user.role !== "customer" && (
        <>
          <p className={s.muted}>{tx("x.familyProducts.products.intro")}</p>
          <Message error={error} success={success} />
          <button
            type="button"
            className={s.addProduct}
            onClick={() => edit(null)}
          >
            <span aria-hidden="true">＋</span>{" "}
            {txb("x.familyProducts.products.addButton")}
          </button>
          {editing !== undefined && (
            <form
              className={`${s.card} ${s.form} compact-form`}
              key={editing?.id || "new"}
              onSubmit={save}
              onKeyDown={enterNext}
              data-product-form
            >
              <h2>
                {editing
                  ? txb("x.familyProducts.products.formEditTitle")
                  : txb("x.familyProducts.products.formNewTitle")}
              </h2>
              {show("library") && (
                <LibraryPicker
                  value={libraryPhoto}
                  onPick={(photo: LibraryPhoto | null) => {
                    setLibraryPhoto(photo?.id ?? "");
                    if (!photo) return;
                    // اختيار طبق من المكتبة يملأ الاسم والوصف والقسم إن كانت فارغة.
                    const form = document.querySelector<HTMLFormElement>(
                      `form[data-product-form]`,
                    );
                    const fill = (name: string, value: string) => {
                      const el = form?.querySelector<
                        HTMLInputElement | HTMLTextAreaElement
                      >(`[name="${name}"]`);
                      if (el && !el.value.trim() && value) el.value = value;
                    };
                    fill("name", photo.name);
                    fill("description", photo.description);
                    if (photo.categoryId) {
                      const boxes = form?.querySelectorAll<HTMLInputElement>(
                        'input[name="categoryIds"]',
                      );
                      if (boxes && ![...boxes].some((b) => b.checked))
                        for (const b of boxes)
                          if (b.value === photo.categoryId) b.checked = true;
                    }
                  }}
                />
              )}
              {/* الأساسي أولًا بترتيب ما تفكر فيه الأسرة: الاسم، القسم، السعر، ثم التفاصيل والتوصيل (طلب المالك 2026-11-24). */}
              <div className={s.grid}>
                <label className={s.field}>
                  {txb("x.familyProducts.products.fieldName")}
                  <input
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={editing?.name}
                  />
                </label>
              </div>
              <fieldset>
                <legend>
                  {txb("x.familyProducts.products.categoryLegend")}
                </legend>
                {mine.length === 0 && (
                  <p className={s.notice}>
                    {tx("x.familyProducts.products.noCategoriesNotice")}
                  </p>
                )}
                <div className={s.checks}>
                  {categories
                    .filter((c) => mine.includes(c.id))
                    .map((c) => (
                      <label key={c.id}>
                        <input
                          type="checkbox"
                          name="categoryIds"
                          value={c.id}
                          defaultChecked={editing?.categoryIds.includes(c.id)}
                        />
                        {categoryLabel(c, categories)}
                      </label>
                    ))}
                </div>
              </fieldset>
              <div className={s.grid}>
                {show("price") && (
                  <label className={s.field}>
                    {txb("x.familyProducts.products.fieldPrice")}
                    <input
                      name="price"
                      type="number"
                      min="0"
                      step="0.01"
                      required={!contactPrice}
                      disabled={contactPrice}
                      defaultValue={editing?.price ?? ""}
                    />
                  </label>
                )}
                {show("unit") ? (
                  <label className={s.field}>
                    {txb("x.familyProducts.products.fieldUnit")}
                    <input
                      name="unit"
                      required
                      defaultValue={editing?.unit || "طبق"}
                      maxLength={60}
                    />
                  </label>
                ) : (
                  <Keep name="unit" value={editing?.unit || "طبق"} />
                )}
              </div>
              <label className={s.checks} hidden={!show("price")}>
                <input
                  type="checkbox"
                  checked={contactPrice}
                  onChange={(e) => setContactPrice(e.target.checked)}
                />
                {txb("x.familyProducts.products.contactPrice")}
              </label>
              {/* حالتا «جاهز / حسب الطلب» أُلغيتا من النموذج (طلب المالك 2026-11-24): المنتج المنشور متوفر، والإخفاء بزر «إخفاء». */}
              <Keep name="status" value="available" />
              {show("description") ? (
                <label className={s.field}>
                  {txb("x.familyProducts.products.fieldDescription")}
                  <textarea
                    name="description"
                    required
                    maxLength={4000}
                    defaultValue={editing?.description}
                  />
                </label>
              ) : (
                <Keep name="description" value={editing?.description} />
              )}
              {/* يُعرض في كل إضافة: افتراضي الأسرة، أو قيمة المنتج عند التعديل. */}
              {show("deliveryScope") ? (
                <DeliveryScopeFields
                  legend={txb("x.familyProducts.products.deliveryLegend")}
                  defaultScope={
                    editing?.deliveryScope ?? familyScope.deliveryScope
                  }
                  defaultFee={
                    editing
                      ? (editing.shippingFee ?? null)
                      : familyScope.shippingFee
                  }
                />
              ) : (
                <>
                  <Keep
                    name="deliveryScope"
                    value={editing?.deliveryScope ?? familyScope.deliveryScope}
                  />
                  <Keep
                    name="shippingFee"
                    value={
                      editing
                        ? (editing.shippingFee ?? "")
                        : (familyScope.shippingFee ?? "")
                    }
                  />
                </>
              )}
              {/* غير الأساسي مطويّ، فالنموذج قصير؛ يُفتح تلقائيًا إن كان في المنتج شيء منه. */}
              <details
                className="form-more"
                hidden={
                  !(
                    show("allergens") ||
                    show("ingredients") ||
                    show("storage") ||
                    show("shelfLife") ||
                    show("preparationTime") ||
                    show("story")
                  )
                }
                open={Boolean(
                  editing &&
                  (editing.allergens.length ||
                    editing.ingredients ||
                    editing.storage ||
                    editing.shelfLife ||
                    editing.preparationTime ||
                    editing.story),
                )}
              >
                <summary>
                  {txb("x.familyProducts.products.moreSummary")}
                </summary>
                <div className={s.form}>
                  {show("allergens") ? (
                    <label className={s.field}>
                      {txb("x.familyProducts.products.fieldAllergens")}
                      <input
                        name="allergens"
                        defaultValue={editing?.allergens.join("، ")}
                        placeholder={txb(
                          "x.familyProducts.products.allergensPlaceholder",
                        )}
                      />
                    </label>
                  ) : (
                    <Keep
                      name="allergens"
                      value={editing?.allergens.join("، ")}
                    />
                  )}
                  <div className={s.grid}>
                    {(
                      [
                        [
                          "ingredients",
                          "x.familyProducts.products.fieldIngredients",
                        ],
                        ["storage", "x.familyProducts.products.fieldStorage"],
                        [
                          "shelfLife",
                          "x.familyProducts.products.fieldShelfLife",
                        ],
                        [
                          "preparationTime",
                          "x.familyProducts.products.fieldPreparationTime",
                        ],
                      ] as const
                    ).map(([key, labelKey]) =>
                      !show(key) ? (
                        <Keep key={key} name={key} value={editing?.[key]} />
                      ) : (
                        <label className={s.field} key={key}>
                          {txb(labelKey)}
                          <input
                            name={key}
                            defaultValue={editing?.[key] || ""}
                            maxLength={1000}
                          />
                        </label>
                      ),
                    )}
                  </div>
                  {show("story") ? (
                    <label className={s.field}>
                      {txb("x.familyProducts.products.fieldStory")}
                      <textarea
                        name="story"
                        defaultValue={editing?.story || ""}
                        maxLength={3000}
                      />
                    </label>
                  ) : (
                    <Keep name="story" value={editing?.story} />
                  )}
                </div>
              </details>
              <p className={s.muted}>
                {editing
                  ? tx("x.familyProducts.products.hintEdit")
                  : tx("x.familyProducts.products.hintNew")}
              </p>
              <div className={s.actions}>
                <button className={s.button} disabled={busy}>
                  {busy
                    ? editing
                      ? txb("x.familyProducts.common.saving")
                      : txb("x.familyProducts.common.adding")
                    : editing
                      ? txb("x.familyProducts.common.saveChanges")
                      : txb("x.familyProducts.products.submitNew")}
                </button>
                <button
                  className={s.button}
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing(undefined)}
                >
                  {txb("x.familyProducts.common.cancel")}
                </button>
              </div>
            </form>
          )}
          {editing && (
            <div className={s.card}>
              <h3>
                {txb("x.familyProducts.products.photoTitle", {
                  name: editing.name,
                })}
              </h3>
              <ProductPhoto
                id={editing.id}
                imageUrl={editing.imageUrl}
                onUploaded={load}
              />
            </div>
          )}
          {!loaded ? (
            <p role="status">{tx("x.familyProducts.products.loading")}</p>
          ) : !products.length ? (
            <p className={s.notice}>{tx("x.familyProducts.products.empty")}</p>
          ) : (
            <div className={s.productGroups}>
              <p className={s.shareAll}>
                <ShareAction
                  query={`family=${encodeURIComponent(products[0].producerSlug)}`}
                  title={products[0].producerName}
                  text={txb("share.familyOwnText", {
                    name: products[0].producerName,
                  })}
                  label={txb("x.familyProducts.products.shareAllLabel")}
                  buttonText={txb("x.familyProducts.products.shareAllButton")}
                  className={s.button}
                />{" "}
                <span className={s.muted}>
                  {tx("x.familyProducts.products.shareAllHint")}
                </span>
              </p>
              {groups.map((g, i) => (
                <details
                  key={g.id || "none"}
                  className={s.productGroup}
                  open={i === 0}
                >
                  <summary>
                    <span>{g.label}</span>
                    <small>
                      {tx("x.familyProducts.products.groupCount", {
                        count: g.items.length,
                      })}
                    </small>
                  </summary>
                  <ul className={s.productRows}>
                    {g.items.map((p) => (
                      <li key={p.id} className={s.productRow}>
                        <div className={s.productInfo}>
                          <strong>{p.name}</strong>
                          <small>
                            {statusLabels[p.status]} ·{" "}
                            {p.price === null
                              ? txb("x.familyProducts.products.contactPrice")
                              : `${p.price} ${txb("x.familyProducts.sar")} / ${p.unit}`}
                            {p.visible === false && (
                              <em className={s.hiddenTag}>
                                {p.hiddenBy === "admin"
                                  ? ` · ${txb("x.familyProducts.products.hiddenByAdmin")}`
                                  : p.hiddenBy === "docs"
                                    ? tx("docs.family.hiddenTag")
                                    : ` · ${txb("x.familyProducts.products.hiddenFromVisitors")}`}
                              </em>
                            )}
                          </small>
                        </div>
                        <div className={s.productActions}>
                          <button
                            type="button"
                            onClick={() => edit(p)}
                            aria-label={txb(
                              "x.familyProducts.common.editNamed",
                              { name: p.name },
                            )}
                          >
                            {txb("x.familyProducts.common.edit")}
                          </button>
                          {p.hiddenBy !== "admin" && p.hiddenBy !== "docs" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                manage(p, p.visible === false ? "show" : "hide")
                              }
                              aria-label={
                                p.visible === false
                                  ? txb("x.familyProducts.products.showNamed", {
                                      name: p.name,
                                    })
                                  : txb("x.familyProducts.products.hideNamed", {
                                      name: p.name,
                                    })
                              }
                            >
                              {p.visible === false
                                ? txb("x.familyProducts.products.show")
                                : txb("x.familyProducts.products.hide")}
                            </button>
                          )}
                          {p.visible !== false && (
                            <ShareAction
                              query={`product=${encodeURIComponent(p.id)}`}
                              title={p.name}
                              text={txb("share.productOwnText", {
                                name: p.name,
                                family: p.producerName,
                                price:
                                  p.price !== null
                                    ? ` — ${p.price} ${txb("x.familyProducts.sar")}`
                                    : "",
                              })}
                              label={txb(
                                "x.familyProducts.products.shareNamed",
                                { name: p.name },
                              )}
                            />
                          )}
                          <button
                            type="button"
                            className={s.deleteAction}
                            disabled={busy}
                            onClick={() => manage(p, "delete")}
                            aria-label={txb(
                              "x.familyProducts.common.deleteNamed",
                              { name: p.name },
                            )}
                          >
                            {txb("x.familyProducts.products.delete")}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </>
      )}
    </AccountShell>
  );
}
