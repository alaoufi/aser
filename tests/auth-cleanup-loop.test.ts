import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cleanupAllAuthRows } from "../src/server/auth-maintenance";
import { db } from "../src/server/db";

/** الصيانة تكرر الدفعة حتى تفرغ (مراجعة الأداء 2026-12-18)، ولا تمس ما لم ينته. */
test(
  "maintenance repeats the batch until expired rows are gone",
  { skip: process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL },
  async () => {
    const name = (await db().query("SELECT current_database() AS n")).rows[0]
      .n as string;
    assert.ok(name.startsWith("jdatna_test_"));
    const tag = "loop-" + randomUUID();
    const expired = [1, 2, 3].map((i) => `${tag}-${i}`);
    const live = `${tag}-live`;
    try {
      for (const key of expired)
        await db().query(
          "INSERT INTO jdatna.rate_limits(key,count,reset_at) VALUES($1,1,'2000-01-01')",
          [key],
        );
      await db().query(
        "INSERT INTO jdatna.rate_limits(key,count,reset_at) VALUES($1,1,now()+interval '1 hour')",
        [live],
      );
      const removed = await cleanupAllAuthRows(1, 50);
      assert.ok(removed.rateLimits >= 3);
      const left = (
        await db().query(
          "SELECT key FROM jdatna.rate_limits WHERE key LIKE $1",
          [tag + "%"],
        )
      ).rows.map((r) => r.key);
      assert.deepEqual(left, [live]);
    } finally {
      await db().query("DELETE FROM jdatna.rate_limits WHERE key LIKE $1", [
        tag + "%",
      ]);
    }
  },
);
