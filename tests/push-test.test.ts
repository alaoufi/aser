import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/server/db";
import {
  pushDeviceCounts,
  sendTestPush,
  setPushTransport,
  subscribePush,
} from "../src/server/push";
import { registerApnsDevice, setApnsTransport } from "../src/server/apns";

test(
  "test notification: reaches every device of the account after the delay, and is not kept in the bell",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const user = {
      id: randomUUID(),
      name: "عضو التجربة",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "customer" as const,
    };
    const web: string[] = [];
    const apple: string[] = [];
    const env = { ...process.env };
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [user.id, user.name, user.phone, user.role],
      );
      const payload = {
        title: "إشعار تجريبي",
        body: "وصل",
        url: "/notifications",
        tag: "push-test",
      };
      // بلا أجهزة: لا يُرسل شيء.
      assert.deepEqual(await sendTestPush(user.id, payload, 10), {
        web: 0,
        iphone: 0,
      });
      setPushTransport(async (sub, data) => {
        web.push(`${sub.endpoint}|${data}`);
      });
      process.env.APNS_KEY_ID = "TEST";
      process.env.APNS_KEY_P8_BASE64 = "TEST";
      setApnsTransport(async (token, data) => {
        apple.push(`${token}|${data}`);
        return { status: 200 };
      });
      await subscribePush(user, {
        endpoint: `https://push.example.invalid/${user.id}/a`,
        keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) },
      });
      await registerApnsDevice(user, { token: "ab".repeat(32) });
      assert.deepEqual(await pushDeviceCounts(user.id), { web: 1, iphone: 1 });
      const before = (
        await pool.query(
          "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1",
          [user.id],
        )
      ).rows[0].n;
      assert.deepEqual(await sendTestPush(user.id, payload, 50), {
        web: 1,
        iphone: 1,
      });
      // يُرسل بعد المهلة، لا فورًا.
      assert.equal(web.length + apple.length, 0);
      await new Promise((r) => setTimeout(r, 400));
      assert.equal(web.length, 1);
      assert.equal(apple.length, 1);
      assert.match(web[0], /إشعار تجريبي/);
      assert.match(apple[0], /إشعار تجريبي/);
      // لا يُحفظ في جرس الإشعارات.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1",
            [user.id],
          )
        ).rows[0].n,
        before,
      );
    } finally {
      setPushTransport(null);
      setApnsTransport(null);
      for (const k of ["APNS_KEY_ID", "APNS_KEY_P8_BASE64"])
        if (k in env) process.env[k] = env[k];
        else delete process.env[k];
      await pool.query(
        "DELETE FROM jdatna.push_subscriptions WHERE user_id=$1",
        [user.id],
      );
      await pool.query("DELETE FROM jdatna.apns_devices WHERE user_id=$1", [
        user.id,
      ]);
      await pool.query("DELETE FROM jdatna.notifications WHERE user_id=$1", [
        user.id,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user.id]);
    }
  },
);
