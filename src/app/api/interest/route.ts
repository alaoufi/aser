import { api, json, jsonBody } from "@/server/http";
import { requireUser, sessionUser } from "@/server/auth";
import { interestState, setInterest } from "@/server/interest";
/** «قائمة المهتمين مع أسرة …»: حال العضو مع قائمة الأسرة (GET)، والانضمام أو الخروج أو رفض الدعوة (POST). */
export const GET = api(async (request) =>
  json(
    await interestState(
      new URL(request.url).searchParams.get("producer") ?? "",
      await sessionUser(request),
    ),
  ),
);
export const POST = api(async (request) => {
  const user = await requireUser(request);
  return json(await setInterest(user, await jsonBody(request)));
}, true);
