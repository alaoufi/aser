"use client";
import { askConfirm } from "@/components/public/confirm-host";
import Link from "next/link";
import { PageShare } from "./page-share";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { T, useTx } from "@/components/site-texts";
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

/** نموذج إضافة طبخة: النص أولًا، ثم الصور واحدة واحدة. */
export function RecipeForm() {
  const { user, ready } = useSession();
  const { txb } = useTx();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [realName, setRealName] = useState(false);
  if (!ready) return null;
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
    const f = new FormData(e.currentTarget);
    const files = f
      .getAll("images")
      .filter((x): x is File => x instanceof File && x.size > 0);
    if (files.length > MAX_IMAGES) {
      setError(txb("recipes.form.tooMany"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/recipes", {
        method: "POST",
        saved: false,
        body: JSON.stringify({
          title: f.get("title"),
          ingredients: f.get("ingredients"),
          method: f.get("method"),
          benefits: f.get("benefits") ?? "",
          notes: f.get("notes") ?? "",
          authorName: f.get("authorName"),
          useRealName: f.get("useRealName") === "on",
          allowShare: f.get("allowShare") === "on",
        }),
      });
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
      router.push(`/recipes/${id}?sent=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className="recipe-form" onSubmit={submit}>
      <label>
        <T k="recipes.form.name" />
        <input name="title" required minLength={2} maxLength={120} />
      </label>
      <label>
        <T k="recipes.form.ingredients" />
        <textarea
          name="ingredients"
          required
          minLength={3}
          maxLength={5000}
          rows={6}
          placeholder={txb("recipes.form.ingredientsHint")}
        />
      </label>
      <label>
        <T k="recipes.form.method" />
        <textarea
          name="method"
          required
          minLength={3}
          maxLength={10000}
          rows={8}
        />
      </label>
      <label>
        <T k="recipes.form.benefits" />
        <textarea name="benefits" maxLength={3000} rows={3} />
      </label>
      <label>
        <T k="recipes.form.images" />
        <input
          type="file"
          name="images"
          accept="image/jpeg,image/png"
          multiple
        />
      </label>
      <label>
        <T k="recipes.form.notes" />
        <textarea name="notes" maxLength={3000} rows={3} />
      </label>
      <label>
        <T k="recipes.form.author" />
        <input
          name="authorName"
          required
          minLength={2}
          maxLength={80}
          defaultValue={user.name}
          disabled={realName}
        />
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
        <input type="checkbox" name="allowShare" />
        <T k="recipes.form.allowShare" />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="button" disabled={busy}>
        {busy ? txb("recipes.form.sending") : txb("recipes.form.submit")}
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
export function RecipeShareTop({ title }: { title: string }) {
  const { txb } = useTx();
  return (
    <div className="recipe-top-actions no-print">
      <PageShare
        page="recipe"
        title={title}
        label={txb("recipes.shareTop")}
        prominent
      />
      <button
        type="button"
        className="button secondary recipe-pdf"
        onClick={() => printAs(title)}
      >
        {txb("recipes.pdf")}
      </button>
    </div>
  );
}
/** الطباعة باسم الطبخة: اسم ملف الـ PDF يأتي من عنوان الصفحة. */
function printAs(title: string) {
  const before = document.title;
  document.title = title;
  window.print();
  document.title = before;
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
