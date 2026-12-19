"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { useEffect, useState } from "react";
import type { Category } from "@/lib/types";
import { categoryLabel } from "@/lib/category-label";
import { useTx } from "@/components/site-texts";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";

export type LibraryPhoto = {
  id: string;
  name: string;
  description: string;
  categoryId: string | null;
  url: string;
  usedBy: number;
};

/** أقسام الأسرة فقط، لاختيار قسم الصورة. */
function useFamilyCategories() {
  const [all, setAll] = useState<Category[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => {
    api<{
      categories: Category[];
      profile: { categoryIds?: string[] } | null;
    }>("/api/producer/profile")
      .then((d) => {
        setAll(d.categories);
        setMine(d.profile?.categoryIds ?? []);
      })
      .catch(() => {});
  }, []);
  return { all, mine: all.filter((c) => mine.includes(c.id)) };
}

/** مكتبة صور الأسرة: ترفع صورة الطبق باسمه ووصفه وقسمه، وتختارها لاحقًا للمنتج. */
export function PhotoLibrary() {
  const session = useSession();
  const { tx, txb } = useTx();
  const { all, mine } = useFamilyCategories();
  const [photos, setPhotos] = useState<LibraryPhoto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState("");
  async function load() {
    setPhotos(
      (await api<{ photos: LibraryPhoto[] }>("/api/producer/library")).photos,
    );
  }
  useEffect(() => {
    if (session.user) load().catch((e) => setError((e as Error).message));
  }, [session.user?.id]);
  async function run(task: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await task();
      await load();
      setSuccess(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = new FormData(form);
    if (
      await run(
        () =>
          api("/api/producer/library", {
            method: "POST",
            body,
            saved: txb("x.familyProducts.library.toastAdded"),
          }),
        txb("x.familyProducts.library.added"),
      )
    )
      form.reset();
  }
  const categoryOptions = (id: string, selected?: string | null) => (
    <select id={id} name="categoryId" defaultValue={selected ?? ""}>
      <option value="">{txb("x.familyProducts.common.noCategory")}</option>
      {mine.map((c) => (
        <option key={c.id} value={c.id}>
          {categoryLabel(c, all)}
        </option>
      ))}
    </select>
  );
  return (
    <AccountShell>
      <Guard {...session} />
      {session.user && (
        <>
          <h1>{txb("x.familyProducts.library.title")}</h1>
          <p className={s.muted}>{tx("x.familyProducts.library.intro")}</p>
          <form className={`${s.card} ${s.form}`} onSubmit={upload}>
            <h2>{txb("x.familyProducts.library.addTitle")}</h2>
            <div className={s.grid}>
              <label className={s.field}>
                {txb("x.familyProducts.library.fieldFile")}
                <input
                  name="file"
                  type="file"
                  accept="image/jpeg,image/png"
                  required
                />
                <small>{tx("x.familyProducts.library.fileHint")}</small>
              </label>
              <label className={s.field}>
                {txb("x.familyProducts.library.fieldName")}
                <input name="name" required minLength={2} maxLength={120} />
              </label>
              <div className={s.field}>
                <label htmlFor="library-new-category">
                  {txb("x.familyProducts.library.fieldCategory")}
                </label>
                {categoryOptions("library-new-category")}
              </div>
            </div>
            <label className={s.field}>
              {txb("x.familyProducts.library.fieldDescription")}
              <textarea name="description" maxLength={2000} rows={2} />
            </label>
            <button className={s.button} disabled={busy}>
              {busy
                ? txb("x.familyProducts.common.adding")
                : txb("x.familyProducts.library.submit")}
            </button>
          </form>
          <Message error={error} success={success} />
          {photos === null ? (
            <p role="status">{tx("x.familyProducts.library.loading")}</p>
          ) : photos.length === 0 ? (
            <p className={s.notice}>{tx("x.familyProducts.library.empty")}</p>
          ) : (
            <ul
              className={s.library}
              aria-label={txb("x.familyProducts.library.listLabel")}
            >
              {photos.map((p) => (
                <li key={p.id} className={s.card}>
                  <img src={p.url} alt={p.name} loading="lazy" />
                  {editing === p.id ? (
                    <form
                      className={s.form}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        if (
                          await run(
                            () =>
                              api("/api/producer/library", {
                                method: "PATCH",
                                saved: "toast.librarySaved",
                                body: JSON.stringify({
                                  id: p.id,
                                  name: f.get("name"),
                                  description: f.get("description"),
                                  categoryId: f.get("categoryId") || null,
                                }),
                              }),
                            txb("x.familyProducts.library.savedEdit"),
                          )
                        )
                          setEditing("");
                      }}
                    >
                      <label className={s.field}>
                        {txb("x.familyProducts.library.fieldName")}
                        <input
                          name="name"
                          required
                          minLength={2}
                          maxLength={120}
                          defaultValue={p.name}
                        />
                      </label>
                      <div className={s.field}>
                        <label htmlFor={`library-category-${p.id}`}>
                          {txb("x.familyProducts.library.fieldCategory")}
                        </label>
                        {categoryOptions(
                          `library-category-${p.id}`,
                          p.categoryId,
                        )}
                      </div>
                      <label className={s.field}>
                        {txb("x.familyProducts.library.fieldDescription")}
                        <textarea
                          name="description"
                          maxLength={2000}
                          rows={2}
                          defaultValue={p.description}
                        />
                      </label>
                      <div className={s.actions}>
                        <button className={s.button} disabled={busy}>
                          {txb("x.familyProducts.library.save")}
                        </button>
                        <button
                          type="button"
                          className={s.buttonSecondary}
                          onClick={() => setEditing("")}
                        >
                          {txb("x.familyProducts.common.cancel")}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <h3>{p.name}</h3>
                      {p.categoryId && (
                        <span className={s.tag}>
                          {all.find((c) => c.id === p.categoryId)?.name}
                        </span>
                      )}
                      {p.description && <p>{p.description}</p>}
                      {p.usedBy > 0 && (
                        <small>
                          {tx("x.familyProducts.library.usedBy", {
                            count: p.usedBy,
                          })}
                        </small>
                      )}
                      <div className={s.actions}>
                        <button
                          type="button"
                          className={s.button}
                          onClick={() => setEditing(p.id)}
                        >
                          {txb("x.familyProducts.common.editNamed", {
                            name: p.name,
                          })}
                        </button>
                        <button
                          type="button"
                          className={s.danger}
                          disabled={busy || p.usedBy > 0}
                          onClick={async () =>
                            (await askConfirm(
                              txb("x.familyProducts.library.deleteConfirm"),
                              { danger: true },
                            )) &&
                            run(
                              () =>
                                api("/api/producer/library", {
                                  method: "DELETE",
                                  saved: "toast.libraryDeleted",
                                  body: JSON.stringify({ id: p.id }),
                                }),
                              txb("x.familyProducts.library.deleted"),
                            )
                          }
                        >
                          {txb("x.familyProducts.common.deleteNamed", {
                            name: p.name,
                          })}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </AccountShell>
  );
}

/** اختيار صورة المنتج من مكتبة الأسرة داخل نموذج المنتج. */
export function LibraryPicker({
  value,
  onPick,
}: {
  value: string;
  onPick: (photo: LibraryPhoto | null) => void;
}) {
  const { tx, txb } = useTx();
  const [photos, setPhotos] = useState<LibraryPhoto[] | null>(null);
  useEffect(() => {
    api<{ photos: LibraryPhoto[] }>("/api/producer/library")
      .then((d) => setPhotos(d.photos))
      .catch(() => setPhotos([]));
  }, []);
  return (
    <fieldset>
      <legend>{txb("x.familyProducts.library.pickerLegend")}</legend>
      {photos === null ? (
        <p role="status">{tx("x.familyProducts.library.loading")}</p>
      ) : photos.length === 0 ? (
        <p className={s.muted}>
          {tx("x.familyProducts.library.pickerEmpty")}{" "}
          <a href="/dashboard/library">
            {txb("x.familyProducts.library.pickerEmptyLink")}
          </a>
          .
        </p>
      ) : (
        <div className={s.picker}>
          <label>
            <input
              type="radio"
              name="libraryPhoto"
              checked={!value}
              onChange={() => onPick(null)}
            />
            <span>{txb("x.familyProducts.library.pickerNone")}</span>
          </label>
          {photos.map((p) => (
            <label key={p.id}>
              <input
                type="radio"
                name="libraryPhoto"
                value={p.id}
                checked={value === p.id}
                onChange={() => onPick(p)}
              />
              <img src={p.url} alt="" loading="lazy" />
              <span>{p.name}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
