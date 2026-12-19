import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * «طباعة كتاب» (طلب المالك 2026-12-19): الكتاب الجديد بنصوص مقترحة جاهزة وحقول الطبعة فارغة، والحفظ يحتفظ
 * بالفصول ونسخة الطبخات، ولمن أُعطي قسم مكتبة الطبخات وحده.
 */
test(
  "a new book comes with suggested texts, saves chapters and edited recipes, and needs the recipes permission",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const books = await import("../src/server/recipe-books");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const editor = {
      id: randomUUID(),
      name: "x",
      role: "customer",
      permissions: ["recipes"],
    } as unknown as SessionUser;
    const stranger = {
      id: randomUUID(),
      name: "y",
      role: "customer",
      permissions: [],
    } as unknown as SessionUser;
    const made: string[] = [];
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'محرر الكتاب',$2,'customer',now())",
      [
        editor.id,
        "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      ],
    );
    try {
      const book = await books.createBook(editor);
      made.push(book.id);
      // كل شيء جاهز عدا ما يتغير مع كل طبعة.
      assert.equal(book.title, "من مطبخ جدتنا");
      assert.equal(book.publisher, "أكلات جدتنا");
      assert.ok(book.intro.length > 100);
      assert.ok(
        book.dedication && book.closing && book.rights && book.backCover,
      );
      assert.equal(book.chapters.length, 5);
      assert.equal(book.isbn, "");
      assert.equal(book.depositNo, "");
      assert.equal(book.author, "");
      const { id, createdAt, updatedAt, ...content } = book;
      const saved = await books.saveBook(editor, id, {
        ...content,
        isbn: "978-603-00-0000-0",
        chapters: [
          {
            id: "c1",
            title: "الأطباق الرئيسية",
            intro: "",
            recipes: [
              {
                sourceId: null,
                title: "مرقوق",
                byline: "أم سالم",
                ingredients: "طحين\nلحم",
                method: "يُطبخ بتصرف",
                benefits: "",
                notes: "",
                image: null,
              },
            ],
          },
        ],
      });
      assert.equal(saved.isbn, "978-603-00-0000-0");
      assert.equal(saved.chapters[0].recipes[0].method, "يُطبخ بتصرف");
      assert.deepEqual(
        (await books.listBooks(editor)).find((b) => b.id === id),
        {
          id,
          title: "من مطبخ جدتنا",
          updatedAt: saved.updatedAt,
          chapters: 1,
          recipes: 1,
        },
      );
      // بلا عنوان يُرفض، وصورة من خارج المكتبة تُرفض.
      await assert.rejects(
        books.saveBook(editor, id, { ...content, title: "" }),
      );
      await assert.rejects(
        books.saveBook(editor, id, {
          ...content,
          chapters: [
            {
              id: "c1",
              title: "ف",
              intro: "",
              recipes: [
                {
                  sourceId: null,
                  title: "س",
                  image: "https://evil.example/x.png",
                },
              ],
            },
          ],
        }),
      );
      for (const call of [
        () => books.listBooks(stranger),
        () => books.createBook(stranger),
        () => books.getBook(stranger, id),
        () => books.deleteBook(stranger, id),
      ])
        await assert.rejects(
          call(),
          (e: { status?: number }) => e.status === 403,
        );
      await books.deleteBook(editor, id);
      await assert.rejects(
        books.getBook(editor, id),
        (e: { status?: number }) => e.status === 404,
      );
    } finally {
      await pool.query("DELETE FROM jdatna.recipe_books WHERE id=ANY($1)", [
        made,
      ]);
    }
  },
);
