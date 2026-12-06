// روابط بطاقة Google Play إلى العنوان المعتمد jdtna.sa (طلب المالك 2026-12-06).
// MODE=inspect (افتراضي): يعرض موقع التواصل وأي ذكر لـ jdatna.com في نصوص البطاقة، ولا يغيّر شيئًا.
// MODE=apply: يغيّر موقع التواصل وما في النصوص من jdatna.com إلى jdtna.sa ثم يحفظ (commit) إن تغيّر شيء.
// رابط سياسة الخصوصية في «محتوى التطبيق» لا تتيحه الواجهة البرمجية؛ يبقى يعمل بالتحويل من jdatna.com.
// Usage: PLAY_PACKAGE=com.jdatna.app MODE=inspect node android/play/links.cjs
const { accessToken, withEdit } = require('./play-api.cjs');

const OLD = /(https?:\/\/)?(www\.)?jdatna\.com/gi;
const fix = (s) => (s || '').replace(OLD, (m, scheme) => `${scheme || ''}jdtna.sa`);

(async () => {
  const packageName = process.env.PLAY_PACKAGE || 'com.jdatna.app';
  const apply = process.env.MODE === 'apply';
  const { token } = await accessToken();
  let changes = 0;
  await withEdit(token, packageName, async (edit) => {
    const d = await edit.call('GET', '/details');
    console.log(`details: website=${d.contactWebsite || 'missing'} email=${d.contactEmail ? 'set' : 'missing'}`);
    // موقع التواصل رابط: يُفحص نطاقه نفسه (ملاحظة CodeQL)، لا نصًّا يحتويه.
    let oldSite = !d.contactWebsite;
    try {
      oldSite ||= /^(www\.)?jdatna\.com$/i.test(new URL(d.contactWebsite).hostname);
    } catch {}
    if (apply && oldSite) {
      await edit.call('PATCH', '/details', { contactWebsite: 'https://jdtna.sa' });
      console.log('details: website -> https://jdtna.sa');
      changes++;
    }
    OLD.lastIndex = 0;
    const { listings = [] } = await edit.call('GET', '/listings');
    for (const l of listings) {
      const patch = {};
      for (const field of ['title', 'shortDescription', 'fullDescription']) {
        const found = (l[field] || '').match(OLD)?.length || 0;
        if (found) {
          console.log(`listing ${l.language} ${field}: ${found} mention(s) of jdatna.com`);
          patch[field] = fix(l[field]);
        }
      }
      if (!Object.keys(patch).length) console.log(`listing ${l.language}: no jdatna.com`);
      else if (apply) {
        await edit.call('PATCH', `/listings/${l.language}`, patch);
        console.log(`listing ${l.language}: updated ${Object.keys(patch).join(', ')}`);
        changes++;
      }
    }
    return apply && changes > 0;
  });
  console.log(apply ? (changes ? `OK: ${changes} change(s) committed` : 'OK: nothing to change') : 'OK: read only, nothing was changed');
})().catch((err) => {
  console.error(`NOT OK: ${err.message}`);
  process.exit(1);
});
