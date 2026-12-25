import { cleanupAllAuthRows } from "../src/server/auth-maintenance";
import { db } from "../src/server/db";
async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const arg = process.argv[2];
  const batch = arg === undefined ? 1000 : Number(arg);
  const removed = await cleanupAllAuthRows(batch);
  // تنبيه الإدارة بالأسر التي تأخرت في المستندات (لا يُفشل الصيانة إن تعذر).
  let lateDocuments = 0;
  try {
    const { notifyLateDocuments } = await import("../src/server/management");
    lateDocuments = await notifyLateDocuments();
  } catch {}
  // تنبيه قبل انتهاء المهلة بعشرة أيام، للأسرة والإدارة (طلب المالك 2026-12-20).
  let docsDueSoon = 0;
  try {
    const { notifyDocsDueSoon } = await import("../src/server/management");
    docsDueSoon = await notifyDocsDueSoon();
  } catch {}
  // تذكير أسبوعي للأسر ذات المهلة والمستثناة، وللإدارة عنها (قرار المالك 2026-11-28).
  let docsReminders = 0;
  try {
    const { remindPendingDocuments } = await import("../src/server/management");
    docsReminders = await remindPendingDocuments();
  } catch {}
  // تذكير يومي بتأكيد الاستلام والتقييم بعد اتفاق الطلب (قرار المالك 2026-11-30).
  let receiptReminders = 0;
  try {
    const { remindReceipts } = await import("../src/server/order-receipts");
    receiptReminders = await remindReceipts();
  } catch {}
  // فحص الربط مع مقدّم الرسائل النصية ورصد الانقطاع (قرار المالك 2026-12-01).
  let smsCheck = "skipped";
  try {
    const { checkSmsHealth } = await import("../src/server/sms-account");
    const r = await checkSmsHealth();
    smsCheck = r.checked ? (r.ok ? "ok" : "failed") : "skipped";
  } catch {}
  // التحقق من وصول آخر نسخة يومية إلى R2 بحجمها، وإنذار الإدارة إن لم تصل (طلب المالك 2026-12-25).
  let backupOffsite = "skipped";
  try {
    const { checkBackupOffsite } = await import("../src/server/backup-offsite");
    const r = await checkBackupOffsite();
    backupOffsite = r.checked ? (r.ok ? "ok" : "failed") : "skipped";
  } catch {
    backupOffsite = "error";
  }
  // بصمات فتح روابط الدعوة تُحذف بعد يوم (قرار المالك 2026-11-27).
  let inviteClicks = 0;
  try {
    const { cleanupInviteClicks } = await import("../src/server/referrals");
    inviteClicks = (await cleanupInviteClicks()) ?? 0;
  } catch {}
  console.log(
    JSON.stringify({
      removed,
      batchPerTable: batch,
      lateDocuments,
      docsDueSoon,
      docsReminders,
      receiptReminders,
      smsCheck,
      backupOffsite,
      inviteClicks,
    }),
  );
}
main()
  .catch((error) => {
    console.error("Authentication maintenance failed", {
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : "configuration_or_runtime_error",
    });
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.env.DATABASE_URL) await db().end();
  });
