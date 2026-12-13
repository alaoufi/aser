import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/server/db";
import {
  clearMyLocation,
  myLocation,
  saveMyLocation,
} from "../src/server/member-location";

/** موقع العميل المحفوظ للتوصيل (2026-12-13): حفظ وتعديل وحذف، ورفض المدن والنقاط الخاطئة. */
test(
  "isolated member location: save, update and clear one row; reject unknown cities and points outside the kingdom",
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
      name: "عميل الموقع",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "customer" as const,
    };
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [user.id, user.name, user.phone, user.role],
      );
      const city = (
        await pool.query(
          "SELECT c.id,c.name,c.region_id AS \"regionId\" FROM jdatna.cities c WHERE c.id !~ '^[0-9a-f]{8}-' ORDER BY c.id LIMIT 1",
        )
      ).rows[0];
      assert.equal(await myLocation(user), null);
      await assert.rejects(
        saveMyLocation(user, { city: "no-such-city", lat: 24.7, lng: 46.7 }),
        { status: 400 },
      );
      await assert.rejects(
        saveMyLocation(user, { city: city.id, lat: 51.5, lng: -0.1 }),
        { status: 400 },
      );
      const saved = await saveMyLocation(user, {
        city: city.id,
        district: "  الملقا  ",
        lat: 24.8,
        lng: 46.6,
      });
      assert.equal(saved?.cityId, city.id);
      assert.equal(saved?.regionId, city.regionId);
      assert.equal(saved?.district, "الملقا");
      // التعديل يحدّث الصف نفسه.
      await saveMyLocation(user, { city: city.id, lat: 24.81, lng: 46.61 });
      const rows = (
        await pool.query(
          "SELECT lat,district FROM jdatna.member_locations WHERE user_id=$1",
          [user.id],
        )
      ).rows;
      assert.deepEqual(rows, [{ lat: 24.81, district: "" }]);
      await clearMyLocation(user);
      assert.equal(await myLocation(user), null);
    } finally {
      await pool.query("DELETE FROM jdatna.member_locations WHERE user_id=$1", [
        user.id,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user.id]);
    }
  },
);
