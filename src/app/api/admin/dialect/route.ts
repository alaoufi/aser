import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { adminDialect, setDialectWord } from "@/server/dialect";
/** «كلمات اللهجة»: الكلمات ومعانيها، والأكلات والأقسام التي تُربط بها. */
export const GET = api(async (request) =>
  json(await adminDialect(await requireUser(request))),
);
/** {word, status, kind?, target?}: ربط كلمة أو جعلها عامة أو حظرها، ويضيفها إن لم تكن. */
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await setDialectWord(user, await jsonBody(request)));
}, true);
