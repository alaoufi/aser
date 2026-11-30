import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { normalizeArabic, stem } from "../lib/arabic-intent";
import { DISHES } from "../lib/dishes";
import type { DialectWords } from "../lib/food-intent";
import { db, databaseConfigured } from "./db";
import { HttpError } from "./security";
import { getCategories } from "./catalog";

/**
 * «كلمات اللهجة» لـ«التفاهم» (قائمة المالك 2026-11-22، المرحلة 1، بدأت 2026-11-30):
 * - ما يكتبه العملاء في بحث «تصفح» ولا يفهمه الموقع (ليس أكلة من الدليل ولا قسمًا ولا مكانًا) يُحفظ
 *   جذرًا وعددًا فقط، بلا النص ولا صاحبه، فيظهر للإدارة الأكثر تكرارًا أولًا.
 * - الإدارة تربط الكلمة بأكلة أو بقسم («مطازيز» ← مرقوق)، أو تجعلها «كلمة عامة» تُتجاهل في البحث،
 *   أو تحظرها فتختفي من القائمة ولا تُعدّ. ويمكنها إضافة كلمة بنفسها.
 * - المرجع «كلمات اللهجة» في «أي خدمة» (AYK-420)، مكتوبة لجدتنا: هناك يتعلم من الطلبات المنشورة تحت
 *   مهنتها، وهنا لا يُعرف قصد الباحث، فالربط للإدارة.
 */
export type DialectStatus = "learning" | "approved" | "ignored" | "blocked";
export type DialectRow = {
  word: string;
  status: DialectStatus;
  kind: "dish" | "category" | null;
  target: string | null;
  hits: number;
  lastSeenAt: string | null;
};

/** مفتاح الكلمة: الجذر بعد توحيد الإملاء، كما يقارن «التفاهم». */
export const dialectKey = (word: string) =>
  stem(normalizeArabic(word).split(" ")[0] ?? "");

const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; value: DialectWords } | null = null;
const forget = () => {
  cache = null;
};

/** ما يستعمله «التفاهم»: الكلمات المعتمدة ومعناها، والكلمات العامة. محفوظ دقائق. */
export async function dialectWords(): Promise<DialectWords> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const value: DialectWords = { meaning: new Map(), ignored: new Set() };
  if (databaseConfigured()) {
    try {
      const rows = (
        await db().query(
          `SELECT word,status,target_kind AS kind,target FROM jdatna.dialect_words WHERE status IN ('approved','ignored')`,
        )
      ).rows as Pick<DialectRow, "word" | "status" | "kind" | "target">[];
      for (const r of rows)
        if (r.status === "ignored") value.ignored.add(r.word);
        else if (r.kind && r.target)
          value.meaning.set(r.word, { kind: r.kind, target: r.target });
    } catch {
      // قبل الترحيل أو تعذر القاعدة: «التفاهم» يعمل بلا كلمات اللهجة.
    }
  }
  cache = { at: Date.now(), value };
  return value;
}

/** كلمات لم يفهمها «التفاهم» تُعدّ (جذورًا فقط). لا يرمي أبدًا: لا يعطّل البحث. */
export async function learnUnknownWords(words: string[]) {
  try {
    if (!databaseConfigured()) return 0;
    const keys = [
      ...new Set(
        words
          .map(dialectKey)
          .filter((w) => w.length >= 3 && w.length <= 20 && !/\d/.test(w)),
      ),
    ].slice(0, 6);
    if (!keys.length) return 0;
    await db().query(
      `INSERT INTO jdatna.dialect_words(word,hits,last_seen_at)
       SELECT w,1,now() FROM unnest($1::text[]) AS w
       ON CONFLICT (word) DO UPDATE SET hits=jdatna.dialect_words.hits+1,last_seen_at=now()
         WHERE jdatna.dialect_words.status<>'blocked'`,
      [keys],
    );
    return keys.length;
  } catch {
    return 0;
  }
}

function guard(user: SessionUser) {
  if (!can(user, "dialect")) throw new HttpError(403, "لا تملك صلاحية الوصول");
}

/** للإدارة: الكلمات (الأكثر تكرارًا أولًا)، ومعها الأكلات والأقسام التي تُربط بها. */
export async function adminDialect(user: SessionUser) {
  guard(user);
  const rows = (
    await db().query(
      `SELECT word,status,target_kind AS kind,target,hits,last_seen_at AS "lastSeenAt"
         FROM jdatna.dialect_words
        ORDER BY (status='learning') DESC,hits DESC,word LIMIT 1000`,
    )
  ).rows as DialectRow[];
  const categories = (await getCategories(true)).map((c) => ({
    id: c.id,
    name: c.name,
  }));
  return {
    rows,
    dishes: DISHES.map((d) => ({ id: d.slug, name: d.name })),
    categories,
  };
}

const change = z
  .object({
    word: z.string().trim().min(2).max(40),
    status: z.enum(["learning", "approved", "ignored", "blocked"]),
    kind: z.enum(["dish", "category"]).nullish(),
    target: z.string().trim().max(200).nullish(),
  })
  .strict();

/** ربط كلمة بأكلة أو قسم، أو جعلها عامة، أو حظرها، أو إرجاعها لـ«لم تُحدَّد». ويضيف الكلمة إن لم تكن. */
export async function setDialectWord(user: SessionUser, input: unknown) {
  guard(user);
  const v = change.parse(input);
  const word = dialectKey(v.word);
  if (word.length < 2 || word.length > 40)
    throw new HttpError(400, "اكتب كلمة واحدة صحيحة");
  let kind: DialectRow["kind"] = null;
  let target: string | null = null;
  if (v.status === "approved") {
    if (!v.kind || !v.target) throw new HttpError(400, "اختر معنى الكلمة");
    kind = v.kind;
    target = v.target;
    const known =
      kind === "dish"
        ? DISHES.some((d) => d.slug === target)
        : (await getCategories(true)).some((c) => c.id === target);
    if (!known) throw new HttpError(400, "الأكلة أو القسم غير موجود");
  }
  const row = (
    await db().query(
      `INSERT INTO jdatna.dialect_words(word,status,target_kind,target,updated_by,updated_at)
       VALUES($1,$2,$3,$4,$5,now())
       ON CONFLICT (word) DO UPDATE SET status=EXCLUDED.status,target_kind=EXCLUDED.target_kind,
         target=EXCLUDED.target,updated_by=EXCLUDED.updated_by,updated_at=now()
       RETURNING word,status,target_kind AS kind,target,hits,last_seen_at AS "lastSeenAt"`,
      [word, v.status, kind, target, user.id],
    )
  ).rows[0] as DialectRow;
  await db()
    .query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES($1,$2,'dialect.word',NULL,$3)",
      [
        randomUUID(),
        user.id,
        JSON.stringify({ word, status: v.status, kind, target }),
      ],
    )
    .catch(() => {});
  forget();
  return row;
}

/** للاختبارات: تعديل الكلمات يظهر فورًا. */
export const forgetDialectCache = forget;
