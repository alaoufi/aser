// روابط App Store Connect إلى العنوان المعتمد jdtna.sa (طلب المالك 2026-12-06).
// MODE=inspect (افتراضي): يعرض رابط الخصوصية والدعم والتسويق لكل لغة، ولا يغيّر شيئًا.
// MODE=apply: يغيّر ما فيه jdatna.com إلى jdtna.sa حيث تسمح آبل بالتعديل (معلومات التطبيق أو الإصدار القابلان
// للتعديل). ما لا تسمح به آبل الآن يُطبع ويتغيّر مع الإصدار القادم، والقديم يعمل بالتحويل من jdatna.com.
// المفاتيح من أسرار GitHub ولا تُطبع: ASC_KEY_ID و ASC_ISSUER_ID و ASC_KEY_P8.
const crypto = require("crypto");

const API = "https://api.appstoreconnect.apple.com/v1";
const BUNDLE = "com.jdatna.app";
// يُفحص نطاق الرابط نفسه بعد قراءته رابطًا، لا نصًّا يحتويه (ملاحظة CodeQL).
const oldUrl = (v) => {
  try {
    return /^(www\.)?jdatna\.com$/i.test(new URL(v).hostname);
  } catch {
    return false;
  }
};
const fix = (v) => {
  const u = new URL(v);
  u.hostname = "jdtna.sa";
  return u.toString();
};

const b64url = (v) => Buffer.from(v).toString("base64url");
function token() {
  const { ASC_KEY_ID: kid, ASC_ISSUER_ID: iss, ASC_KEY_P8: key } = process.env;
  if (!kid || !iss || !key) throw new Error("ASC_KEY_ID / ASC_ISSUER_ID / ASC_KEY_P8 missing");
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }))}.${b64url(
    JSON.stringify({ iss, iat: now, exp: now + 1100, aud: "appstoreconnect-v1" }),
  )}`;
  const sig = crypto.sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" });
  return `${body}.${sig.toString("base64url")}`;
}
async function call(method, path, body) {
  const res = await fetch(path.startsWith("http") ? path : API + path, {
    method,
    headers: { authorization: `Bearer ${token()}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const detail = (data?.errors || []).map((e) => `${e.title}: ${e.detail}`).join(" | ");
    throw new Error(`${method} ${path.split("?")[0]}: ${res.status} ${detail}`);
  }
  return data;
}

(async () => {
  const apply = process.env.MODE === "apply";
  const app = (await call("GET", `/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  if (!app) throw new Error("app not found");
  let changed = 0,
    blocked = 0;
  const update = async (type, id, attrs, label) => {
    const patch = {};
    for (const [k, v] of Object.entries(attrs)) {
      console.log(`${label} ${k}: ${v || "—"}`);
      if (v && oldUrl(v)) patch[k] = fix(v);
    }
    if (!apply || !Object.keys(patch).length) return;
    try {
      await call("PATCH", `/${type}/${id}`, { data: { type, id, attributes: patch } });
      console.log(`  -> updated ${Object.keys(patch).join(", ")}`);
      changed++;
    } catch (e) {
      console.log(`  -> not editable now (${String(e.message).slice(0, 160)})`);
      blocked++;
    }
  };
  for (const info of (await call("GET", `/apps/${app.id}/appInfos`)).data) {
    const state = info.attributes.appStoreState || info.attributes.state;
    for (const loc of (await call("GET", `/appInfos/${info.id}/appInfoLocalizations`)).data)
      await update("appInfoLocalizations", loc.id, { privacyPolicyUrl: loc.attributes.privacyPolicyUrl, privacyChoicesUrl: loc.attributes.privacyChoicesUrl }, `appInfo[${state}] ${loc.attributes.locale}`);
  }
  for (const ver of (await call("GET", `/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=5`)).data) {
    const label = `version ${ver.attributes.versionString} [${ver.attributes.appStoreState}]`;
    for (const loc of (await call("GET", `/appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data)
      await update("appStoreVersionLocalizations", loc.id, { supportUrl: loc.attributes.supportUrl, marketingUrl: loc.attributes.marketingUrl }, `${label} ${loc.attributes.locale}`);
  }
  console.log(apply ? `OK: ${changed} updated, ${blocked} not editable now` : "OK: read only, nothing was changed");
})().catch((err) => {
  console.error(`NOT OK: ${err.message}`);
  process.exit(1);
});
