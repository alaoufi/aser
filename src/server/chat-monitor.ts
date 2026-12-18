import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { db } from "./db";
import { HttpError } from "./security";

/**
 * الإدارة ← «كل المحادثات» (قرار المالك 2026-12-08: «الادارة تستطيع سماع مقاطع الصوت ومشاهدة الصور»).
 * بصلاحية مستقلة `chats`، للاطلاع فقط. كل فتح لمحادثة أو لصوت أو صورة يُسجَّل في «سجل النشاطات».
 */
function allowed(user: SessionUser) {
  if (!can(user, "chats")) throw new HttpError(403, "لا تملك صلاحية الوصول");
}

export async function logChatAccess(
  user: SessionUser,
  action: "chat.view" | "chat.media",
  targetId: string,
) {
  await db().query(
    "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)",
    [randomUUID(), user.id, action, targetId],
  );
}

export type MonitoredChat = {
  id: string;
  customerName: string;
  otherName: string;
  courier: boolean;
  lastAt: string | null;
  messages: number;
  voices: number;
  images: number;
  deleted: boolean;
};

/** أحدث المحادثات (200)، ويُبحث باسم أحد الطرفين. */
export async function adminChats(user: SessionUser, query: unknown) {
  allowed(user);
  const q = z.string().trim().max(80).catch("").parse(query);
  return (
    await db().query(
      `SELECT c.id,u.name AS "customerName",
         COALESCE(p.trade_name,p.name,kp.name,ku.name,'—') AS "otherName",
         c.courier_id IS NOT NULL AS courier,c.last_message_at AS "lastAt",
         (SELECT count(*)::int FROM jdatna.messages m WHERE m.conversation_id=c.id) AS messages,
         (SELECT count(*)::int FROM jdatna.messages m JOIN jdatna.message_voice v ON v.message_id=m.id
           WHERE m.conversation_id=c.id) AS voices,
         (SELECT count(*)::int FROM jdatna.messages m JOIN jdatna.message_image i ON i.message_id=m.id
           WHERE m.conversation_id=c.id) AS images,
         c.deleted_at IS NOT NULL AS deleted
       FROM jdatna.conversations c
       JOIN jdatna.users u ON u.id=c.customer_id
       LEFT JOIN jdatna.producer_profiles p ON p.id=c.producer_id
       LEFT JOIN jdatna.courier_profiles kp ON kp.user_id=c.courier_id
       LEFT JOIN jdatna.users ku ON ku.id=c.courier_id
       WHERE $1='' OR u.name ILIKE '%'||$1||'%' OR p.name ILIKE '%'||$1||'%' OR p.trade_name ILIKE '%'||$1||'%'
         OR p.trade_name ILIKE '%'||$1||'%' OR kp.name ILIKE '%'||$1||'%'
       ORDER BY c.last_message_at DESC NULLS LAST LIMIT 200`,
      [q.replace(/[\\%_]/g, (x) => `\\${x}`)],
    )
  ).rows as MonitoredChat[];
}

/** كل رسائل المحادثة منذ بدايتها (حتى ما حذفه الطرفان)، ويُسجَّل الاطلاع. */
export async function adminChatTranscript(user: SessionUser, id: string) {
  allowed(user);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, "المحادثة غير موجودة");
  const c = (
    await db().query(
      "SELECT customer_id FROM jdatna.conversations WHERE id=$1",
      [id],
    )
  ).rows[0];
  if (!c) throw new HttpError(404, "المحادثة غير موجودة");
  await logChatAccess(user, "chat.view", id);
  return (
    await db().query(
      `SELECT m.id,m.body,m.created_at AS "createdAt",u.name AS sender,
         m.sender_id=$2 AS customer,v.duration_ms AS "voiceMs",(i.message_id IS NOT NULL) AS image,
         CASE WHEN rc.message_id IS NULL THEN NULL ELSE json_build_object('mime',rc.mime,'name',rc.file_name,'size',rc.size,'width',rc.width,'height',rc.height) END AS receipt
       FROM jdatna.messages m JOIN jdatna.users u ON u.id=m.sender_id
       LEFT JOIN jdatna.message_voice v ON v.message_id=m.id
       LEFT JOIN jdatna.message_image i ON i.message_id=m.id
       LEFT JOIN jdatna.message_receipt rc ON rc.message_id=m.id
       WHERE m.conversation_id=$1 ORDER BY m.created_at DESC LIMIT 2000`,
      [id, c.customer_id],
    )
  ).rows.reverse() as {
    id: string;
    body: string;
    createdAt: string;
    sender: string;
    customer: boolean;
    voiceMs: number | null;
    image: boolean;
    receipt: {
      mime: string;
      name: string;
      size: number;
      width: number | null;
      height: number | null;
    } | null;
  }[];
}
