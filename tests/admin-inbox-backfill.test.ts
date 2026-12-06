import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const skip = process.env.JDATNA_TEST_DB !== "true";

/** كل صفحات صندوق الإدارة (الاختبارات تشارك القاعدة، فقد تزيد الصفوف على صفحة). */
async function allInbox<
  T extends { updatedAt: string; handledAt: string | null },
>(
  inbox: typeof import("../src/server/admin-inbox"),
  user: unknown,
  input: Record<string, string>,
) {
  const rows: T[] = [];
  for (;;) {
    const last = rows.at(-1);
    const page = (await inbox.adminInbox(user as never, {
      ...input,
      ...(last
        ? {
            before: new Date(last.updatedAt).toISOString(),
            beforeOpen: String(!last.handledAt),
          }
        : {}),
    })) as unknown as { rows: T[]; more: boolean };
    rows.push(...page.rows);
    if (!page.more) return rows;
  }
}

test(
  "isolated admin inbox backfill (093): إشعارات الإدارة السابقة تُنقل مرة واحدة بحالتها الفعلية",
  { skip },
  async () => {
    const { db } = await import("../src/server/db");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const sql = readFileSync("migrations/093_admin_inbox_backfill.sql", "utf8");
    const mark = randomUUID().slice(0, 8);
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const admin = randomUUID(),
      staff = randomUUID(),
      member = randomUUID(),
      owner1 = randomUUID(),
      owner2 = randomUUID();
    const client = await pool.connect();
    // كل شيء في معاملة تُلغى في النهاية: لا يبقى أثر في القاعدة المشتركة.
    await client.query("BEGIN");
    try {
      const city = (await client.query("SELECT id FROM jdatna.cities LIMIT 1"))
        .rows[0].id;
      const users: [string, string, string, string[]][] = [
        [admin, "المدير", "admin", []],
        [staff, "مشرفة الرسائل", "staff", ["support"]],
        [member, "عضو", "customer", []],
        [owner1, "صاحبة أسرة 1", "producer", []],
        [owner2, "صاحبة أسرة 2", "producer", []],
      ];
      for (const [id, name, role, perms] of users)
        await client.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
          [id, name, phone(), role, perms],
        );
      const pending = randomUUID(),
        approved = randomUUID();
      await client.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status)
         VALUES($1,$2,$3,$4,$5,$6,'pending'),($7,$8,$9,$10,$5,$11,'approved')`,
        [
          pending,
          owner1,
          `p-${mark}-1`,
          `أسرة معلقة ${mark}`,
          city,
          phone(),
          approved,
          owner2,
          `p-${mark}-2`,
          `أسرة معتمدة ${mark}`,
          phone(),
        ],
      );
      const openTicket = randomUUID(),
        answered = randomUUID();
      await client.query(
        `INSERT INTO jdatna.support_tickets(id,user_id,topic,subject,status)
         VALUES($1,$3,'support','سؤال مفتوح','open'),($2,$3,'support','سؤال مجاب','answered')`,
        [openTicket, answered, member],
      );
      await client.query(
        `INSERT INTO jdatna.support_messages(id,ticket_id,from_admin,sender_id,body,created_at)
         VALUES(gen_random_uuid(),$1,true,$2,'تم الرد عليك','2020-01-02T10:00:00Z')`,
        [answered, staff],
      );
      // بلاغان سابقان: جديد، ومحلول بمن راجعه.
      const newReport = randomUUID(),
        doneReport = randomUUID();
      await client.query(
        `INSERT INTO jdatna.reports(id,reporter_id,producer_id,reason,status,resolution_reason,resolved_by)
         VALUES($1,$3,$4,$5,'new',NULL,NULL),($2,$3,$4,$6,'resolved','تم التواصل مع الأسرة',$7)`,
        [
          newReport,
          doneReport,
          member,
          approved,
          `بلاغ جديد ${mark}`,
          `بلاغ محلول ${mark}`,
          admin,
        ],
      );
      // إشعارات قديمة في أجراس الأعضاء (قبل الصندوق).
      const notes: [
        string,
        string,
        string,
        string | null,
        string,
        string | null,
      ][] = [
        // الإشعار نفسه لعضوين؛ المشرفة قرأته أولًا.
        [
          admin,
          `رسالة مفتوحة ${mark}`,
          `/admin/support?t=${openTicket}`,
          `support-${openTicket}`,
          "2020-01-01T09:00:00Z",
          null,
        ],
        [
          staff,
          `رسالة مفتوحة ${mark}`,
          `/admin/support?t=${openTicket}`,
          `support-${openTicket}`,
          "2020-01-01T09:00:01Z",
          "2020-01-01T09:30:00Z",
        ],
        [
          admin,
          `رسالة مجابة ${mark}`,
          `/admin/support?t=${answered}`,
          `support-${answered}`,
          "2020-01-01T08:00:00Z",
          "2020-01-01T08:10:00Z",
        ],
        [
          admin,
          `أسرة تنتظر ${mark}`,
          `/admin/producers?family=${pending}`,
          "family-approval",
          "2020-01-01T07:00:00Z",
          null,
        ],
        [
          admin,
          `أسرة اعتُمدت ${mark}`,
          `/admin/producers?family=${approved}`,
          "family-approval",
          "2020-01-01T06:00:00Z",
          "2020-01-01T06:05:00Z",
        ],
        [
          admin,
          `اقتراح ${mark}`,
          "/admin?tab=suggestions",
          null,
          "2020-01-01T05:00:00Z",
          null,
        ],
        // ليست إشعارات إدارية: لا تُنقل.
        [admin, `طلبي ${mark}`, "/orders", null, "2020-01-01T04:00:00Z", null],
        [
          member,
          `عضو برابط إدارة ${mark}`,
          "/admin?tab=suggestions",
          null,
          "2020-01-01T04:00:00Z",
          null,
        ],
      ];
      for (const [user, title, url, tag, at, read] of notes)
        await client.query(
          "INSERT INTO jdatna.notifications(id,user_id,title,body,url,tag,created_at,read_at) VALUES(gen_random_uuid(),$1,$2,'',$3,$4,$5,$6)",
          [user, title, url, tag, at, read],
        );

      await client.query(sql);

      const rows = (
        await client.query(
          `SELECT i.source,i.perm,i.title,i.tag,i.seen_by,i.handled_at,i.handled_by,i.handled_note,i.archived_at,i.party_id
           FROM jdatna.admin_inbox i WHERE i.title LIKE $1 ORDER BY i.created_at`,
          [`%${mark}%`],
        )
      ).rows;
      const by = (t: string) => rows.find((r) => r.title.startsWith(t));
      assert.equal(
        rows.length,
        5,
        "خمسة إشعارات إدارية، والإشعار المكرر صف واحد",
      );
      assert.equal(by("طلبي"), undefined);
      assert.equal(by("عضو برابط"), undefined);

      const open = by("رسالة مفتوحة");
      assert.equal(open.source, "support");
      assert.equal(open.perm, "support");
      assert.equal(open.handled_at, null);
      assert.equal(open.seen_by, staff, "أول من قرأه هو من اطّلع");
      assert.equal(
        open.tag,
        `support-${openTicket}`,
        "المفتوح يحتفظ بوسمه ليُعالَج عند الرد",
      );

      const done = by("رسالة مجابة");
      assert.ok(done.handled_at);
      assert.equal(done.handled_by, staff, "من ردّ هو من عالج");
      assert.equal(done.tag, null);
      assert.equal(done.handled_note, "إشعار سابق نُقل إلى الصندوق");

      assert.equal(by("أسرة تنتظر").handled_at, null);
      assert.equal(by("أسرة تنتظر").perm, "approvals");
      assert.ok(by("أسرة اعتُمدت").handled_at);
      assert.equal(by("اقتراح").perm, null, "الاقتراحات للمدير الكامل");
      assert.ok(by("اقتراح").handled_at);
      assert.ok(rows.every((r) => r.archived_at === null));
      assert.equal(open.party_id, member, "الوارد من العضو صاحب الرسالة");

      // ردود الإدارة السابقة «صادرة»: من أرسلها ولمن.
      const replies = (
        await client.query(
          `SELECT direction,title,body,actor_id,party_id,handled_at FROM jdatna.admin_inbox
           WHERE url=$1 AND direction='out'`,
          [`/admin/support?t=${answered}`],
        )
      ).rows;
      assert.equal(replies.length, 1);
      assert.equal(replies[0].title, "ردّ على: سؤال مجاب");
      assert.equal(replies[0].body, "تم الرد عليك");
      assert.equal(replies[0].actor_id, staff);
      assert.equal(replies[0].party_id, member);
      assert.ok(replies[0].handled_at, "الصادرة لا تُحسب بانتظار المعالجة");

      // البلاغات السابقة «واردة»: الجديد مفتوح بوسمه، والمحلول بمن راجعه وسببه.
      const reports = (
        await client.query(
          `SELECT body,tag,party_id,handled_by,handled_note,perm FROM jdatna.admin_inbox
           WHERE source='reports' AND body LIKE $1 ORDER BY body`,
          [`%${mark}%`],
        )
      ).rows;
      assert.equal(reports.length, 2);
      const [fresh, solved] = [
        reports.find((x) => x.body.startsWith("بلاغ جديد")),
        reports.find((x) => x.body.startsWith("بلاغ محلول")),
      ];
      assert.equal(fresh.tag, `report-${newReport}`);
      assert.equal(fresh.handled_by, null);
      assert.equal(fresh.party_id, member);
      assert.equal(fresh.perm, "reports");
      assert.equal(solved.tag, null);
      assert.equal(solved.handled_by, admin);
      assert.equal(solved.handled_note, "تم التواصل مع الأسرة");

      // الإشعارات تبقى في أجراس الأعضاء كما هي.
      assert.equal(
        (
          await client.query(
            "SELECT count(*)::int AS n FROM jdatna.notifications WHERE title LIKE $1",
            [`%${mark}%`],
          )
        ).rows[0].n,
        notes.length,
      );
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  },
);

test(
  "isolated admin inbox paging: «الأقدم» لا يُسقط المعالَج الأحدث إذا زاد غير المعالَج على صفحة",
  { skip },
  async () => {
    const { db } = await import("../src/server/db");
    const inbox = await import("../src/server/admin-inbox");
    const pool = db();
    const mark = randomUUID().slice(0, 8);
    const admin = {
      id: randomUUID(),
      name: "مدير الصفحات",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "admin" as const,
      permissions: [] as string[],
    };
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
        [admin.id, admin.name, admin.phone, admin.role, admin.permissions],
      );
      // 60 غير معالَج أقدم، وواحد معالَج أحدث منها كلها.
      await pool.query(
        `INSERT INTO jdatna.admin_inbox(id,source,perm,title,url,created_at,updated_at)
         SELECT gen_random_uuid(),'suggestions',NULL,$1||' '||g,'/admin',now()-make_interval(days=>g),now()-make_interval(days=>g)
         FROM generate_series(1,60) g`,
        [`مفتوح ${mark}`],
      );
      await pool.query(
        `INSERT INTO jdatna.admin_inbox(id,source,perm,title,url,handled_at,handled_by)
         VALUES(gen_random_uuid(),'suggestions',NULL,$1,'/admin',now(),$2)`,
        [`معالَج ${mark}`, admin.id],
      );
      const rows = (
        await allInbox<{
          id: string;
          title: string;
          updatedAt: string;
          handledAt: string | null;
        }>(inbox, admin, {})
      ).filter((r) => r.title.includes(mark));
      assert.equal(rows.length, 61, "كل الصفوف تظهر عبر الصفحات");
      assert.equal(new Set(rows.map((r) => r.id)).size, 61, "بلا تكرار");
      assert.ok(rows.some((r) => r.title === `معالَج ${mark}`));
      assert.ok(
        rows.findIndex((r) => r.handledAt) === 60,
        "المعالَج بعد كل غير المعالَج",
      );
    } finally {
      await pool.query("DELETE FROM jdatna.admin_inbox WHERE title LIKE $1", [
        `%${mark}%`,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [admin.id]);
    }
  },
);

test(
  "isolated admin inbox archive: الأرشفة تُخفي الإشعار من القائمة والعدد، وتكراره يعيده، ويُسجَّل في السجل",
  { skip },
  async () => {
    const { db } = await import("../src/server/db");
    const inbox = await import("../src/server/admin-inbox");
    const pool = db();
    const mark = randomUUID().slice(0, 8);
    const admin = {
      id: randomUUID(),
      name: "مدير الأرشفة",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "admin" as const,
      permissions: [] as string[],
    };
    const tag = `support-${randomUUID()}`;
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
        [admin.id, admin.name, admin.phone, admin.role, admin.permissions],
      );
      await inbox.recordAdminAlert("support", {
        title: `أرشفة ${mark}`,
        body: "الأولى",
        url: "/admin/support?t=1",
        tag,
      });
      const mine = async (status: string) =>
        (
          await allInbox<{
            id: string;
            title: string;
            updatedAt: string;
            handledAt: string | null;
            archivedAt: string | null;
            archivedBy: string | null;
          }>(inbox, admin, { status })
        ).filter((r) => r.title.includes(mark));
      const [row] = await mine("all");

      await inbox.actOnInbox(admin as never, row.id, { action: "archive" });
      assert.equal((await mine("all")).length, 0, "المؤرشف لا يظهر في «الكل»");
      assert.equal((await mine("open")).length, 0);
      const [archived] = await mine("archived");
      assert.ok(archived.archivedAt);
      assert.equal(archived.archivedBy, admin.name);
      // العدد يستثني المؤرشف: يطابق عدّ غير المعالَج غير المؤرشف مباشرة (ملفات أخرى تكتب معًا، فيُعاد حتى يستقر).
      let same = false;
      for (let i = 0; i < 5 && !same; i++) {
        const counted = (await inbox.inboxCount(admin as never)).open;
        const direct = (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.admin_inbox WHERE handled_at IS NULL AND archived_at IS NULL",
          )
        ).rows[0].n;
        same = counted === direct;
      }
      assert.ok(same, "عدد «بانتظار المعالجة» لا يحسب المؤرشف");

      // تكرر الإشعار نفسه قبل معالجته: يرجع للقائمة.
      await inbox.recordAdminAlert("support", {
        title: `أرشفة ${mark}`,
        body: "الثانية",
        url: "/admin/support?t=1",
        tag,
      });
      assert.equal((await mine("archived")).length, 0);
      assert.equal((await mine("open")).length, 1);

      await inbox.actOnInbox(admin as never, row.id, { action: "archive" });
      await inbox.actOnInbox(admin as never, row.id, { action: "unarchive" });
      assert.equal((await mine("open")).length, 1, "إلغاء الأرشفة يعيده");

      const actions = (
        await pool.query(
          "SELECT action FROM jdatna.admin_audit_logs WHERE actor_id=$1 ORDER BY created_at",
          [admin.id],
        )
      ).rows.map((r) => r.action);
      assert.deepEqual(actions, [
        "inbox.archive",
        "inbox.archive",
        "inbox.unarchive",
      ]);
    } finally {
      await pool.query("DELETE FROM jdatna.admin_inbox WHERE title LIKE $1", [
        `%${mark}%`,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=$1",
        [admin.id],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [admin.id]);
    }
  },
);

test(
  "isolated admin messages both ways: رسالة العضو «واردة» منه، ورد المشرف «صادرة» منه إليه، والبلاغ واردًا حتى يُحل",
  { skip },
  async () => {
    const { db } = await import("../src/server/db");
    const support = await import("../src/server/support");
    const reports = await import("../src/server/reports");
    const admin = await import("../src/server/admin");
    const inbox = await import("../src/server/admin-inbox");
    const pool = db();
    const mark = randomUUID().slice(0, 8);
    const mk = (role: string, name: string) => ({
      id: randomUUID(),
      name: `${name} ${mark}`,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role,
      permissions: [] as string[],
    });
    const manager = mk("admin", "المشرف"),
      member = mk("customer", "العضوة"),
      family = mk("producer", "الأسرة");
    const users = [manager, member, family];
    const producer = randomUUID();
    let ticket = "";
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
          [u.id, u.name, u.phone, u.role, u.permissions],
        );
      const city = (await pool.query("SELECT id FROM jdatna.cities LIMIT 1"))
        .rows[0].id;
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
        [producer, family.id, `p-${mark}`, `مطبخ ${mark}`, city, family.phone],
      );
      const mine = async (direction: string) =>
        (
          await allInbox<{
            title: string;
            body: string;
            direction: string;
            actorName: string | null;
            partyName: string | null;
            updatedAt: string;
            handledAt: string | null;
            handledBy: string | null;
            source: string;
          }>(inbox, manager, { direction })
        ).filter((r) =>
          [r.title, r.body, r.partyName ?? ""].some((x) => x.includes(mark)),
        );

      const t = (await support.createTicket(member as never, {
        topic: "support",
        subject: "تأخر الطلب",
        body: `لم يصل طلبي ${mark}`,
      })) as { id: string };
      ticket = t.id;
      let incoming = await mine("in");
      assert.equal(incoming.length, 1);
      assert.equal(incoming[0].partyName, member.name);
      assert.equal(incoming[0].handledAt, null);

      await support.adminAnswer(manager as never, ticket, {
        body: `تواصلنا مع الأسرة ${mark}`,
      });
      const out = await mine("out");
      assert.equal(out.length, 1);
      assert.equal(out[0].direction, "out");
      assert.equal(out[0].title, "ردّ على: تأخر الطلب");
      assert.equal(out[0].actorName, manager.name);
      assert.equal(out[0].partyName, member.name);
      assert.ok(out[0].handledAt);
      incoming = await mine("in");
      assert.equal(incoming[0].handledBy, manager.name, "الرد يعالج الوارد");
      assert.equal((await mine("all")).length, 2);
      // الرد يبقى في جرس العضو كما هو.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1",
            [member.id],
          )
        ).rows[0].n,
        1,
      );

      const report = await reports.submitReport(member as never, {
        producerId: producer,
        reason: `الأسرة لم ترد ${mark}`,
      });
      let rep = (await mine("in")).find((r) => r.source === "reports");
      assert.ok(rep);
      assert.equal(rep.title, `بلاغ من ${member.name}`);
      assert.equal(rep.handledAt, null);
      await admin.resolveReport(manager as never, {
        id: report.id,
        status: "resolved",
        reason: "تم التواصل",
      });
      rep = (await mine("in")).find((r) => r.source === "reports");
      assert.equal(rep?.handledBy, manager.name);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.admin_inbox WHERE party_id=ANY($1::uuid[]) OR actor_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.reports WHERE reporter_id=$1", [
        member.id,
      ]);
      if (ticket)
        await pool.query("DELETE FROM jdatna.support_tickets WHERE id=$1", [
          ticket,
        ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        producer,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users.map((u) => u.id),
      ]);
      await pool.end();
    }
  },
);
