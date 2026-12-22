"use client";
import { askConfirm } from "@/components/public/confirm-host";
import Link from "next/link";
import { PageShare } from "./page-share";
import { RecipePdfButton, type RecipeForPdf } from "./recipe-pdf";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { T, useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import { api, useSession } from "@/components/forms/session";

/**
 * «مكتبة الطبخات» (طلب المالك 2026-12-16): نموذج الإضافة، و«طبخاتي» بحالاتها، وأزرار الطباعة والمشاركة.
 */
type Mine = {
  id: string;
  title: string;
  status: "pending" | "approved" | "rejected";
  reviewNote: string;
};
const MAX_IMAGES = 4;

/** زر الإضافة للعضو، ورابط الدخول للزائر، ثم طبخات العضو بحالاتها. */
export function RecipesMine() {
  const { user, ready } = useSession();
  const [mine, setMine] = useState<Mine[]>([]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    api<{ recipes: Mine[] }>("/api/recipes/mine")
      .then((d) => active && setMine(d.recipes))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);
  if (!ready) return null;
  if (!user)
    return (
      <p>
        <Link className="button" href="/login">
          <T k="recipes.loginToAdd" />
        </Link>
      </p>
    );
  return (
    <>
      <p>
        <Link className="button" href="/recipes/new">
          <T k="recipes.add" />
        </Link>
      </p>
      {mine.length > 0 && (
        <section className="recipes-mine" aria-labelledby="recipes-mine-title">
          <h2 id="recipes-mine-title">
            <T k="recipes.mine" />
          </h2>
          <ul>
            {mine.map((r) => (
              <li key={r.id}>
                <Link href={`/recipes/${r.id}`}>{r.title}</Link>
                <span className={`recipe-status recipe-${r.status}`}>
                  <T k={`recipes.status.${r.status}`} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** بيانات الطبخة لنموذج التعديل (طلب المالك 2026-12-20). */
export type RecipeDraft = {
  id: string;
  title: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  authorName: string;
  useRealName: boolean;
  allowShare: boolean;
  approved: boolean;
  imagesCount: number;
  categoryId: string | null;
};
/** خيار تصنيف: من أقسام الأكلات نفسها، بالاسم الكامل للقسم الفرعي. */
export type RecipeCategoryOption = { id: string; label: string };

/** نموذج إضافة طبخة أو تعديلها: النص أولًا، ثم الصور واحدة واحدة. التعديل يُحفظ بعد تأكيد. */
export function RecipeForm({
  initial,
  categories,
}: {
  initial?: RecipeDraft;
  categories: RecipeCategoryOption[];
}) {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [realName, setRealName] = useState(initial?.useRealName ?? false);
  /** الحقول الناقصة: كل حقل يُحاط بالأحمر وتحته ما ينقصه (طلب المالك 2026-12-20). */
  const [errors, setErrors] = useState<Record<string, string>>({});
  const maxImages = MAX_IMAGES - (initial?.imagesCount ?? 0);
  if (!ready) return null;
  const invalid = (name: string) =>
    errors[name]
      ? {
          "aria-invalid": true as const,
          "aria-describedby": `recipe-err-${name}`,
        }
      : {};
  const fieldError = (name: string) =>
    errors[name] ? (
      <small id={`recipe-err-${name}`} className="field-error">
        {errors[name]}
      </small>
    ) : null;
  const labelClass = (name: string) =>
    errors[name] ? "field-invalid" : undefined;
  /** يمنع الحفظ مع النواقص: رسالة تسمّي الحقول، وينتقل لأولها. */
  function missing(form: HTMLFormElement, f: FormData) {
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const checks: [string, boolean, SiteTextKey, SiteTextKey][] = [
      [
        "title",
        text("title").length < 2,
        "x.err.recipe.title",
        "recipes.form.name",
      ],
      [
        "categoryId",
        !text("categoryId"),
        "x.err.recipe.category",
        "recipes.form.category",
      ],
      [
        "ingredients",
        text("ingredients").length < 3,
        "x.err.recipe.ingredients",
        "recipes.form.ingredients",
      ],
      [
        "method",
        text("method").length < 3,
        "x.err.recipe.method",
        "recipes.form.method",
      ],
      [
        "authorName",
        text("authorName").length < 2,
        "x.err.recipe.authorName",
        "recipes.form.author",
      ],
    ];
    const bad = checks.filter(([, isBad]) => isBad);
    setErrors(Object.fromEntries(bad.map(([n, , msg]) => [n, txb(msg)])));
    if (!bad.length) return false;
    setError(
      txb("recipes.form.missing", {
        fields: bad.map(([, , , label]) => txb(label)).join("، "),
      }),
    );
    const first = form.elements.namedItem(bad[0][0]);
    if (first instanceof HTMLElement) {
      first.scrollIntoView({ block: "center", behavior: "smooth" });
      first.focus({ preventScroll: true });
    }
    return true;
  }
  if (!user)
    return (
      <p>
        <Link className="button" href="/login">
          <T k="recipes.loginToAdd" />
        </Link>
      </p>
    );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setError("");
    if (missing(form, f)) return;
    const files = f
      .getAll("images")
      .filter((x): x is File => x instanceof File && x.size > 0);
    if (files.length > maxImages) {
      setErrors({ images: txb("recipes.form.tooMany") });
      setError(txb("recipes.form.tooMany"));
      return;
    }
    if (
      initial &&
      !(await askConfirm(
        txb(
          initial.approved
            ? "recipes.edit.confirmApproved"
            : "recipes.edit.confirm",
          { title: String(f.get("title") ?? "") },
        ),
        { yes: txb("recipes.edit.confirmYes") },
      ))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>(
        initial ? `/api/recipes/${initial.id}` : "/api/recipes",
        {
          method: initial ? "PATCH" : "POST",
          saved: initial ? "toast.recipeUpdated" : false,
          body: JSON.stringify({
            title: f.get("title"),
            ingredients: f.get("ingredients"),
            method: f.get("method"),
            benefits: f.get("benefits") ?? "",
            notes: f.get("notes") ?? "",
            authorName: f.get("authorName"),
            useRealName: f.get("useRealName") === "on",
            allowShare: f.get("allowShare") === "on",
            categoryId: f.get("categoryId") || null,
          }),
        },
      );
      for (const file of files) {
        const body = new FormData();
        body.set("file", file);
        try {
          await api(`/api/recipes/${id}/images`, {
            method: "POST",
            saved: false,
            body,
          });
        } catch (err) {
          setError(
            txb("recipes.form.imageFailed", { error: (err as Error).message }),
          );
        }
      }
      router.push(initial ? `/recipes/${id}` : `/recipes/${id}?sent=1`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      document
        .getElementById("recipe-form-error")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  return (
    <form
      className="recipe-form"
      onSubmit={submit}
      noValidate
      onInput={(e) => {
        const name = (e.target as HTMLInputElement).name;
        if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
      }}
    >
      <label className={labelClass("title")}>
        <T k="recipes.form.name" />
        <input
          name="title"
          required
          minLength={2}
          maxLength={120}
          defaultValue={initial?.title}
          {...invalid("title")}
        />
        {fieldError("title")}
      </label>
      <label className={labelClass("categoryId")}>
        <T k="recipes.form.category" />
        <select
          name="categoryId"
          required
          defaultValue={initial?.categoryId ?? ""}
          {...invalid("categoryId")}
          onChange={() =>
            errors.categoryId && setErrors(({ categoryId: _, ...rest }) => rest)
          }
        >
          <option value="" disabled>
            {txb("recipes.form.categoryPick")}
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        {fieldError("categoryId")}
      </label>
      <label className={labelClass("ingredients")}>
        <T k="recipes.form.ingredients" />
        <textarea
          name="ingredients"
          required
          minLength={3}
          maxLength={5000}
          rows={6}
          placeholder={txb("recipes.form.ingredientsHint")}
          defaultValue={initial?.ingredients}
          {...invalid("ingredients")}
        />
        {fieldError("ingredients")}
      </label>
      <label className={labelClass("method")}>
        <T k="recipes.form.method" />
        <textarea
          name="method"
          required
          minLength={3}
          maxLength={10000}
          rows={8}
          defaultValue={initial?.method}
          {...invalid("method")}
        />
        {fieldError("method")}
      </label>
      <label>
        <T k="recipes.form.benefits" />
        <textarea
          name="benefits"
          maxLength={3000}
          rows={3}
          defaultValue={initial?.benefits}
        />
      </label>
      {maxImages > 0 && (
        <label className={labelClass("images")}>
          <T k="recipes.form.images" />
          <input
            type="file"
            name="images"
            accept="image/jpeg,image/png"
            multiple
            {...invalid("images")}
          />
          {fieldError("images")}
        </label>
      )}
      <label>
        <T k="recipes.form.notes" />
        <textarea
          name="notes"
          maxLength={3000}
          rows={3}
          defaultValue={initial?.notes}
        />
      </label>
      <label className={labelClass("authorName")}>
        <T k="recipes.form.author" />
        <input
          name="authorName"
          required
          minLength={2}
          maxLength={80}
          defaultValue={initial?.authorName ?? user.name}
          disabled={realName}
          {...invalid("authorName")}
        />
        {fieldError("authorName")}
      </label>
      {realName && <input type="hidden" name="authorName" value={user.name} />}
      <label className="recipe-check">
        <input
          type="checkbox"
          name="useRealName"
          checked={realName}
          onChange={(e) => setRealName(e.target.checked)}
        />
        <T k="recipes.form.realName" vars={{ name: user.name }} />
      </label>
      <label className="recipe-check">
        <input
          type="checkbox"
          name="allowShare"
          defaultChecked={initial?.allowShare}
        />
        <T k="recipes.form.allowShare" />
      </label>
      {error && (
        <p role="alert" id="recipe-form-error" className="form-error-box">
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={busy}>
        {busy
          ? txb("recipes.form.sending")
          : txb(initial ? "recipes.edit.save" : "recipes.form.submit")}
      </button>
    </form>
  );
}

/** الطباعة والمشاركة: تظهر فقط إن سمح الكاتب. */
export function RecipeShare({ title }: { title: string }) {
  const { txb } = useTx();
  return (
    <div className="recipe-actions no-print">
      <button
        type="button"
        className="button secondary"
        onClick={() => printAs(title)}
      >
        {txb("recipes.print")}
      </button>
      <PageShare page="recipe" title={title} />
    </div>
  );
}

/**
 * زر مشاركة بارز أعلى صفحة الطبخة تحت اسم الكاتب، وبجانبه «حفظ PDF» (طلب المالك 2026-12-19): يفتح نافذة
 * الطباعة باسم الطبخة اسمًا للملف، فيختار «حفظ كـ PDF» أو الطابعة.
 */
export function RecipeShareTop({
  recipe,
  likes,
  liked,
  pdfDownloads,
  shares,
  views,
  signedIn,
  mine,
  showLikers = false,
}: {
  recipe: RecipeForPdf;
  likes: number;
  liked: boolean;
  pdfDownloads: number;
  shares: number;
  views: number;
  signedIn: boolean;
  mine: boolean;
  /** كاتب الطبخة أو الإدارة: يرى أسماء المعجبين (طلب المالك 2026-12-22). */
  showLikers?: boolean;
}) {
  const { id, title } = recipe;
  const { txb } = useTx();
  const [state, setState] = useState({ likes, liked });
  // عدادات الطبخة (طلب المالك 2026-12-20): الإعجابات وتنزيلات PDF والمشاركات.
  const [counts, setCounts] = useState({ pdfDownloads, shares, views });
  // كل فتح للصفحة مشاهدة (طلب المالك 2026-12-20)؛ الخادم يستثني الكاتب ومحركات البحث.
  // biome-ignore lint/correctness/useExhaustiveDependencies: مرة لكل فتح للطبخة
  useEffect(() => {
    api<{ views: number }>(`/api/recipes/${id}/view`, {
      method: "POST",
      saved: false,
    })
      .then((r) => setCounts((c) => ({ ...c, views: r.views })))
      .catch(() => {});
  }, [id]);
  const shared = () =>
    api<{ shares: number }>(`/api/recipes/${id}/count`, {
      method: "POST",
      body: JSON.stringify({ kind: "share" }),
      saved: false,
    })
      .then((r) => setCounts((c) => ({ ...c, shares: r.shares })))
      .catch(() => {});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  async function like() {
    if (!signedIn) return setNote("login");
    setBusy(true);
    setNote("");
    try {
      setState(
        await api(`/api/recipes/${id}/like`, {
          method: "PUT",
          body: JSON.stringify({ on: !state.liked }),
          saved: state.liked ? "family.toast.unliked" : "family.toast.liked",
        }),
      );
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="recipe-top-actions no-print">
      <PageShare
        page="recipe"
        title={title}
        label={txb("recipes.shareTop")}
        prominent
        onShared={() => void shared()}
      />
      {!mine && (
        <button
          type="button"
          className={`button secondary recipe-like${state.liked ? " is-on" : ""}`}
          aria-pressed={state.liked}
          disabled={busy || !ready}
          onClick={like}
        >
          {txb(state.liked ? "recipes.liked" : "recipes.like")}
        </button>
      )}
      <RecipePdfButton
        recipe={recipe}
        onCounted={(n) => setCounts((c) => ({ ...c, pdfDownloads: n }))}
      />
      <dl className="recipe-stats" aria-label={txb("recipes.stats.aria")}>
        <div>
          <dt>{txb("recipes.stats.views")}</dt>
          <dd>👁 {counts.views}</dd>
        </div>
        <div>
          <dt>{txb("recipes.stats.likes")}</dt>
          <dd>♥ {state.likes}</dd>
        </div>
        <div>
          <dt>{txb("recipes.stats.pdf")}</dt>
          <dd>📄 {counts.pdfDownloads}</dd>
        </div>
        <div>
          <dt>{txb("recipes.stats.shares")}</dt>
          <dd>↗ {counts.shares}</dd>
        </div>
      </dl>
      {showLikers && <RecipeLikers id={id} count={state.likes} />}
      {note === "login" ? (
        <p role="status" className="recipe-like-note">
          <Link href="/login">{txb("recipes.likeLogin")}</Link>
        </p>
      ) : (
        note && (
          <p role="alert" className="recipe-like-note">
            {note}
          </p>
        )
      )}
    </div>
  );
}
/**
 * من أعجب بالطبخة (طلب المالك 2026-12-22): قائمة مطوية تحت الإحصائيات لكاتبها وللإدارة، تُحمَّل عند فتحها.
 */
function RecipeLikers({ id, count }: { id: string; count: number }) {
  const { txb } = useTx();
  const [likers, setLikers] = useState<{ name: string; at: string }[] | null>(
    null,
  );
  const [error, setError] = useState("");
  const load = () =>
    api<{ likers: { name: string; at: string }[] }>(`/api/recipes/${id}/likers`)
      .then((r) => setLikers(r.likers))
      .catch((e) => setError((e as Error).message));
  return (
    <details
      className="recipe-likers"
      data-popup="off"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) void load();
      }}
    >
      <summary>{txb("recipes.likers.title", { n: count })}</summary>
      {error ? (
        <p role="alert">{error}</p>
      ) : !likers ? (
        <p role="status">{txb("recipes.likers.loading")}</p>
      ) : !likers.length ? (
        <p>{txb("recipes.likers.empty")}</p>
      ) : (
        <ul>
          {likers.map((l, i) => (
            <li key={`${l.at}-${i}`}>
              <span>♥ {l.name}</span>
              <time dateTime={l.at}>
                {new Date(l.at).toLocaleDateString("ar-SA-u-nu-latn", {
                  day: "numeric",
                  month: "long",
                })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** الطباعة باسم الطبخة: اسم ملف الـ PDF يأتي من عنوان الصفحة. */
function printAs(title: string) {
  const before = document.title;
  document.title = title;
  window.print();
  document.title = before;
}

/** الكاتب يعدّل طبخته (طلب المالك 2026-12-20). */
export function RecipeEditLink({ id }: { id: string }) {
  return (
    <p className="no-print">
      <Link className="button secondary" href={`/recipes/${id}/edit`}>
        <T k="recipes.edit" />
      </Link>
    </p>
  );
}

/** الكاتب يحذف طبخته. */
export function RecipeDelete({ id, title }: { id: string; title: string }) {
  const { txb } = useTx();
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <div className="no-print">
      <button
        type="button"
        className="button secondary"
        onClick={async () => {
          if (
            !(await askConfirm(txb("recipes.deleteConfirm", { title }), {
              danger: true,
            }))
          )
            return;
          try {
            await api(`/api/recipes/${id}`, {
              method: "DELETE",
              saved: "toast.recipeDeleted",
            });
            router.push("/recipes");
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        {txb("recipes.delete")}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
