import * as flags from "country-flag-icons/string/3x2";

/** علم الدولة SVG (country-flag-icons، رخصة MIT) لرأس الموقع: /flags/AE. يُحفظ في المتصفح سنة. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ cc: string }> },
) {
  const cc = (await context.params).cc.replace(/\.svg$/i, "").toUpperCase();
  const svg = /^[A-Z]{2}$/.test(cc)
    ? (flags as Record<string, string>)[cc]
    : undefined;
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
