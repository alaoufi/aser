import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import {
  familyInterest,
  inviteContact,
  sendInterestMessage,
} from "@/server/interest";
/** لوحة الأسرة ← «قائمة المهتمين»: القائمة (GET)، ودعوة عميل (POST)، وإرسال رسالة للقائمة (PUT). */
export const GET = api(async (request) =>
  json(await familyInterest(await requireUser(request))),
);
export const POST = api(async (request) => {
  const user = await requireUser(request);
  return json(await inviteContact(user, await jsonBody(request)));
}, true);
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  return json(await sendInterestMessage(user, await jsonBody(request)));
}, true);
