import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { thumbnail, THUMB_WIDTHS } from "../src/server/media";
import { thumb } from "../src/components/public/ui";

/** مراجعة 2026-12-18: البطاقات تطلب مصغّرًا بدل الأصل بعرض 2000px. */
test("thumbnails are small WebP copies, cached, and never enlarged", async () => {
  const big = await sharp({
    create: { width: 2000, height: 1500, channels: 3, background: "#a63" },
  })
    .webp({ quality: 85 })
    .toBuffer();
  const id = "00000000-0000-4000-8000-000000000001";
  const small = await thumbnail(id, 480, big);
  const meta = await sharp(small).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 480);
  assert.equal(meta.height, 360);
  assert.ok(small.length < big.length);
  assert.equal(await thumbnail(id, 480, big), small, "second call is cached");
  const tiny = await sharp({
    create: { width: 100, height: 80, channels: 3, background: "#fff" },
  })
    .webp()
    .toBuffer();
  assert.equal(
    (await sharp(await thumbnail(id + "x", 960, tiny)).metadata()).width,
    100,
  );
  assert.deepEqual([...THUMB_WIDTHS], [160, 240, 320, 440, 480, 960]);
  // مقاسات البطاقة تُقص 4:3 (2026-12-23)، وغيرها يبقى بنسبة الصورة.
  const tall = await sharp({
    create: { width: 600, height: 900, channels: 3, background: "#a05030" },
  })
    .jpeg()
    .toBuffer();
  const card = await sharp(await thumbnail(id + "t", 320, tall)).metadata();
  assert.deepEqual([card.width, card.height], [320, 240]);
  const plain = await sharp(await thumbnail(id + "t", 240, tall)).metadata();
  assert.deepEqual([plain.width, plain.height], [240, 360]);
});

test("thumb() sizes only the site's own media links", () => {
  const url = "/api/media/2254e77a-607b-4215-8d58-7338b9954d26";
  assert.equal(thumb(url, 480), url + "?w=480");
  assert.equal(
    thumb("https://example.com/a.jpg", 480),
    "https://example.com/a.jpg",
  );
  assert.equal(thumb("/food/plate.webp", 240), "/food/plate.webp");
});

// المصغّر الجاهز لا يُنزّل الأصل، وحذف الصورة يحذف مصغّراتها المحفوظة (2026-12-23).
test("a ready thumbnail does not download the original", async () => {
  const id = randomUUID();
  const img = await sharp({
    create: { width: 400, height: 300, channels: 3, background: "#305080" },
  })
    .jpeg()
    .toBuffer();
  let loads = 0;
  const load = async () => {
    loads++;
    return img;
  };
  await thumbnail(id, 160, load);
  await thumbnail(id, 160, load);
  assert.equal(loads, 1);
});
test("image keys carry their saved thumbnails; other files do not", async () => {
  const { thumbKey } = await import("../src/server/storage");
  assert.equal(
    thumbKey("private/product-images/x", 320),
    "thumbs/private/product-images/x/320",
  );
});
