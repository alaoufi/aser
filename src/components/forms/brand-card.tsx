"use client";
import { useEffect, useState } from "react";
import {
  arrangements,
  brandEffects,
  brandPalettes,
  brandScales,
  hueFamilies,
  identityCount,
  identityProps,
  motifs,
  parsePattern,
  patternId,
  patternUrl,
  rotations,
  weights,
} from "@/lib/brand";
import { api, Message, s } from "./shared";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";

type Brand = {
  producerId: string;
  palette: string;
  pattern: string;
  effect: string;
  scale: number;
  chosen: boolean;
  tier: "free" | "pro";
  taken: { palette: string; motif: string }[];
};
type Choice = Pick<Brand, "palette" | "pattern" | "effect" | "scale">;

const fmt = (n: number) => new Intl.NumberFormat("ar-SA-u-nu-latn").format(n);
const free = brandPalettes.filter((p) => !p.premium);
const premiumPalettes = brandPalettes.filter((p) => p.premium);
const familyOf = (palette: string) =>
  palette.startsWith("c") ? Number(palette.slice(1).split("-")[0]) : -1;
/** أسماء الهوية من «نصوص الموقع» بترتيب مكتبة الهويات (src/lib/brand.ts)؛ الاسم فيها هو الأصلي. */
const HUE_KEYS: SiteTextKey[] = [
  "x.misc.brand.huePomegranate",
  "x.misc.brand.hueHenna",
  "x.misc.brand.hueClay",
  "x.misc.brand.hueDates",
  "x.misc.brand.hueSaffron",
  "x.misc.brand.hueTurmeric",
  "x.misc.brand.hueLemon",
  "x.misc.brand.hueCardamom",
  "x.misc.brand.huePalms",
  "x.misc.brand.hueBasil",
  "x.misc.brand.hueMint",
  "x.misc.brand.hueEmerald",
  "x.misc.brand.hueTurquoise",
  "x.misc.brand.hueSea",
  "x.misc.brand.hueSky",
  "x.misc.brand.hueIndigo",
  "x.misc.brand.hueNight",
  "x.misc.brand.hueLavender",
  "x.misc.brand.hueViolet",
  "x.misc.brand.hueBerry",
  "x.misc.brand.hueTaifRose",
  "x.misc.brand.hueJujube",
  "x.misc.brand.hueCoffee",
  "x.misc.brand.hueSand",
];
const TONE_KEYS: SiteTextKey[] = [
  "x.misc.brand.toneDeep",
  "x.misc.brand.toneDark",
  "x.misc.brand.toneMedium",
  "x.misc.brand.toneBright",
];
const SAT_KEYS: SiteTextKey[] = [
  "x.misc.brand.satCalm",
  "x.misc.brand.satModerate",
  "x.misc.brand.satStrong",
];
const DUO_KEYS: SiteTextKey[] = [
  "x.misc.brand.duoSunset",
  "x.misc.brand.duoEmeraldGold",
  "x.misc.brand.duoSeaLavender",
  "x.misc.brand.duoRoseGold",
  "x.misc.brand.duoPomegranateViolet",
  "x.misc.brand.duoPalmsTurmeric",
  "x.misc.brand.duoNightTurquoise",
  "x.misc.brand.duoClayJujube",
  "x.misc.brand.duoHennaLemon",
  "x.misc.brand.duoMintSky",
  "x.misc.brand.duoBerryIndigo",
  "x.misc.brand.duoDatesBasil",
];
const MOTIF_KEYS: Record<string, SiteTextKey> = {
  najmah: "x.misc.brand.motifNajmah",
  dots: "x.misc.brand.motifDots",
  diamond: "x.misc.brand.motifDiamond",
  wave: "x.misc.brand.motifWave",
  hexagon: "x.misc.brand.motifHexagon",
  sadu: "x.misc.brand.motifSadu",
  najdi: "x.misc.brand.motifNajdi",
  palm: "x.misc.brand.motifPalm",
  crescent: "x.misc.brand.motifCrescent",
  scale: "x.misc.brand.motifScale",
  chevron: "x.misc.brand.motifChevron",
  cross: "x.misc.brand.motifCross",
  square: "x.misc.brand.motifSquare",
  triangle: "x.misc.brand.motifTriangle",
  drop: "x.misc.brand.motifDrop",
  leaf: "x.misc.brand.motifLeaf",
  flower: "x.misc.brand.motifFlower",
  rings: "x.misc.brand.motifRings",
  girih: "x.misc.brand.motifGirih",
  star12: "x.misc.brand.motifStar12",
  arabesque: "x.misc.brand.motifArabesque",
  mashrabiya: "x.misc.brand.motifMashrabiya",
  rosette: "x.misc.brand.motifRosette",
  interlace: "x.misc.brand.motifInterlace",
  lotus: "x.misc.brand.motifLotus",
  kufic: "x.misc.brand.motifKufic",
};
const ARR_KEYS: Record<string, SiteTextKey> = {
  g: "x.misc.brand.arrRegular",
  s: "x.misc.brand.arrOverlap",
};
const WEIGHT_KEYS: Record<string, SiteTextKey> = {
  "1": "x.misc.brand.weightThin",
  "2": "x.misc.brand.weightMedium",
  "3": "x.misc.brand.weightWide",
};
const ROT_KEYS: Record<string, SiteTextKey> = {
  "0": "x.misc.brand.rotStraight",
  "45": "x.misc.brand.rotTilted",
};
const EFFECT_KEYS: Record<string, SiteTextKey> = {
  soft: "x.misc.brand.effectSoft",
  raised: "x.misc.brand.effectRaised",
  glow: "x.misc.brand.effectGlow",
  glass: "x.misc.brand.effectGlass",
  gold: "x.misc.brand.effectGold",
  carved: "x.misc.brand.effectCarved",
};
const SCALE_KEYS: Record<string, SiteTextKey> = {
  "1": "x.misc.brand.scaleSmall",
  "2": "x.misc.brand.scaleMedium",
  "3": "x.misc.brand.scaleLarge",
};

/**
 * هوية الأسرة من مكتبة الهويات: لون من مئات التدرجات، وزخرفة من مئات الأشكال،
 * وتأثير خفيف وحجم. تظهر في خلفية بطاقة الأسرة وشكلها، وتأخذها كل منتجاتها داخل برواز قسمها.
 * لا تتطابق هويتان (نفس اللون ونفس الزخرفة) في نفس المدينة. المميز مقفل للهوية الاحترافية.
 */
export function BrandCard({ name }: { name: string }) {
  const { tx, txb } = useTx();
  /** اسم العنصر من «نصوص الموقع»، والأصلي إن لم يكن له مفتاح. */
  const nameOf = (
    keys: Record<string, SiteTextKey>,
    x: { id: string | number; name: string },
  ) => {
    const k = keys[String(x.id)];
    return k ? txb(k) : x.name;
  };
  /** اسم الدرجة «اللون الإضاءة التشبع» أو اسم الخلفية المتدرجة. */
  const paletteName = (p: { id: string; name: string }) => {
    const c = /^c(\d+)-(\d+)$/.exec(p.id);
    if (c) {
      const ti = Number(c[2]);
      const h = HUE_KEYS[Number(c[1])];
      const t = TONE_KEYS[Math.floor(ti / 3)];
      const st = SAT_KEYS[ti % 3];
      if (h && t && st) return `${txb(h)} ${txb(t)} ${txb(st)}`;
    }
    const d = /^duo(\d+)$/.exec(p.id);
    const dk = d ? DUO_KEYS[Number(d[1])] : undefined;
    return dk ? txb(dk) : p.name;
  };
  const [brand, setBrand] = useState<Brand | null>(null),
    [draft, setDraft] = useState<Choice | null>(null),
    [hue, setHue] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    api<Brand>("/api/producer/brand")
      .then((b) => {
        setBrand(b);
        setDraft(b);
        setHue(Math.max(0, familyOf(b.palette)));
      })
      .catch(() => setFailed(true));
  }, []);
  if (failed) return null;
  const pro = brand?.tier === "pro";
  const set = (patch: Partial<Choice>) => {
    setSuccess("");
    setError("");
    setDraft((d) => d && { ...d, ...patch });
  };
  const parts = draft
    ? draft.pattern === "plain"
      ? { motif: "plain", arr: "g", weight: "2", rot: "0" }
      : parsePattern(draft.pattern)
    : null;
  const setPattern = (p: Partial<NonNullable<typeof parts>>) =>
    parts &&
    set({
      pattern: patternId(
        p.motif ?? parts.motif,
        p.arr ?? parts.arr,
        p.weight ?? parts.weight,
        p.rot ?? parts.rot,
      ),
    });
  const isTaken = (palette: string, motif: string) =>
    motif !== "plain" &&
    Boolean(
      brand?.taken.some((t) => t.palette === palette && t.motif === motif),
    );
  function surprise() {
    if (!brand) return;
    const any = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
    for (let i = 0; i < 50; i++) {
      const palette = any(pro ? brandPalettes : free).id;
      const motif = any(motifs.filter((m) => pro || !m.premium)).id;
      if (isTaken(palette, motif)) continue;
      const fam = familyOf(palette);
      if (fam >= 0) setHue(fam);
      set({
        palette,
        pattern: patternId(
          motif,
          any(arrangements).id,
          any(weights).id,
          any(rotations).id,
        ),
        effect: any(brandEffects.filter((e) => pro || !e.premium)).id,
        scale: any(brandScales).id,
      });
      return;
    }
  }
  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const b = await api<Brand>("/api/producer/brand", {
        method: "PUT",
        saved: "toast.brandSaved",
        body: JSON.stringify({
          palette: draft.palette,
          pattern: draft.pattern,
          effect: draft.effect,
          scale: draft.scale,
        }),
      });
      setBrand(b);
      setDraft(b);
      setSuccess(txb("x.familyProfile.brand.saved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const preview = draft && brand && identityProps(brand.producerId, draft);
  const productPreview =
    draft &&
    brand &&
    identityProps(brand.producerId, draft, { chosen: "scallop-2" });
  const accent =
    brandPalettes.find((p) => p.id === draft?.palette)?.accent ?? "#4f5d36";
  const tones = free.filter((p) => familyOf(p.id) === hue);
  return (
    <section className={s.card} aria-label={txb("x.familyProfile.brand.title")}>
      <h2>{txb("x.familyProfile.brand.title")}</h2>
      <p className={s.muted}>
        {tx("x.familyProfile.brand.intro", {
          palettes: fmt(identityCount.palettes),
          patterns: fmt(identityCount.patterns),
          family: fmt(identityCount.family),
        })}
      </p>
      <Message error={error} success={success} />
      {draft && brand && parts && preview && productPreview && (
        <>
          <div className={s.brandPreviewRow}>
            <div
              className={`${s.brandPreview} ${preview.className}`}
              style={preview.style}
              aria-label={txb("x.familyProfile.brand.previewFamily")}
              role="img"
            >
              <span className={s.brandPreviewMark} aria-hidden="true">
                {name.trim().slice(0, 1)}
              </span>
              <strong>{name}</strong>
            </div>
            <div
              className={`${s.brandPreview} ${s.brandPreviewProduct} ${productPreview.className}`}
              style={productPreview.style}
              aria-label={txb("x.familyProfile.brand.previewProduct")}
              role="img"
            >
              <strong>{tx("x.familyProfile.brand.previewDish")}</strong>
              <small>{tx("x.familyProfile.brand.previewFrame")}</small>
            </div>
          </div>

          <fieldset className={s.brandChoices} disabled={busy}>
            <legend>{txb("x.familyProfile.brand.colorLegend")}</legend>
            <div
              className={s.hueRow}
              role="radiogroup"
              aria-label={txb("x.familyProfile.brand.hues")}
            >
              {hueFamilies.map((f, i) => (
                <button
                  key={f.name}
                  type="button"
                  role="radio"
                  aria-checked={hue === i}
                  title={HUE_KEYS[i] ? txb(HUE_KEYS[i]) : f.name}
                  aria-label={HUE_KEYS[i] ? txb(HUE_KEYS[i]) : f.name}
                  className={s.hueDot}
                  style={{ background: free[i * 12 + 7].accent }}
                  onClick={() => setHue(i)}
                />
              ))}
            </div>
            {tones.map((p) => (
              <label
                key={p.id}
                className={s.brandSwatch}
                style={
                  identityProps("", { palette: p.id, pattern: "plain" }).style
                }
              >
                <input
                  type="radio"
                  name="palette"
                  checked={draft.palette === p.id}
                  onChange={() => set({ palette: p.id })}
                />
                <span className={s.brandDot} aria-hidden="true" />
                {paletteName(p)}
              </label>
            ))}
          </fieldset>
          <fieldset className={s.brandChoices} disabled={busy}>
            <legend>{txb("x.familyProfile.brand.premiumLegend")}</legend>
            {premiumPalettes.map((p) => (
              <label
                key={p.id}
                className={s.brandSwatch}
                style={
                  identityProps("", { palette: p.id, pattern: "plain" }).style
                }
              >
                <input
                  type="radio"
                  name="palette"
                  checked={draft.palette === p.id}
                  disabled={!pro}
                  onChange={() => set({ palette: p.id })}
                />
                <span className={s.brandDot} aria-hidden="true" />
                {paletteName(p)}
                <Premium />
              </label>
            ))}
          </fieldset>

          <fieldset className={s.brandChoices} disabled={busy}>
            <legend>{txb("x.familyProfile.brand.motifLegend")}</legend>
            <label className={s.patternSwatch}>
              <input
                type="radio"
                name="motif"
                checked={parts.motif === "plain"}
                onChange={() => setPattern({ motif: "plain" })}
              />
              <span className={s.patternTile} aria-hidden="true" />
              {txb("x.familyProfile.brand.plain")}
            </label>
            {motifs.map((m) => {
              const taken = isTaken(draft.palette, m.id);
              return (
                <label key={m.id} className={s.patternSwatch}>
                  <input
                    type="radio"
                    name="motif"
                    checked={parts.motif === m.id}
                    disabled={(m.premium && !pro) || taken}
                    onChange={() => setPattern({ motif: m.id })}
                  />
                  <span
                    className={s.patternTile}
                    aria-hidden="true"
                    style={{
                      backgroundImage: patternUrl(
                        patternId(m.id, parts.arr, parts.weight, parts.rot),
                        accent,
                        0.6,
                      ),
                    }}
                  />
                  {nameOf(MOTIF_KEYS, m)}
                  {m.premium && <Premium />}
                  {taken && (
                    <span className={s.takenTag}>
                      {txb("x.familyProfile.brand.taken")}
                    </span>
                  )}
                </label>
              );
            })}
          </fieldset>
          {parts.motif !== "plain" && (
            <div className={s.brandOptions}>
              <Options
                legend={txb("x.familyProfile.brand.arrangement")}
                name="arr"
                items={arrangements.map((x) => ({
                  id: x.id,
                  name: nameOf(ARR_KEYS, x),
                }))}
                value={parts.arr}
                onChange={(arr) => setPattern({ arr })}
              />
              <Options
                legend={txb("x.familyProfile.brand.weight")}
                name="weight"
                items={weights.map((x) => ({
                  id: x.id,
                  name: nameOf(WEIGHT_KEYS, x),
                }))}
                value={parts.weight}
                onChange={(weight) => setPattern({ weight })}
              />
              <Options
                legend={txb("x.familyProfile.brand.rotation")}
                name="rot"
                items={rotations.map((x) => ({
                  id: x.id,
                  name: nameOf(ROT_KEYS, x),
                }))}
                value={parts.rot}
                onChange={(rot) => setPattern({ rot })}
              />
            </div>
          )}

          <fieldset className={s.brandChoices} disabled={busy}>
            <legend>{txb("x.familyProfile.brand.effectLegend")}</legend>
            {brandEffects.map((p) => (
              <label key={p.id} className={s.optionChip}>
                <input
                  type="radio"
                  name="effect"
                  checked={draft.effect === p.id}
                  disabled={p.premium && !pro}
                  onChange={() => set({ effect: p.id })}
                />{" "}
                {nameOf(EFFECT_KEYS, p)}
                {p.premium && <Premium />}
              </label>
            ))}
          </fieldset>
          <Options
            legend={txb("x.familyProfile.brand.scale")}
            name="scale"
            items={brandScales.map((x) => ({
              id: String(x.id),
              name: nameOf(SCALE_KEYS, x),
            }))}
            value={String(draft.scale)}
            onChange={(v) => set({ scale: Number(v) })}
          />

          <div className={s.actions}>
            <button
              type="button"
              className={s.button}
              disabled={busy}
              onClick={save}
            >
              {busy
                ? txb("x.familyProfile.common.saving")
                : txb("x.familyProfile.brand.save")}
            </button>
            <button
              type="button"
              className={s.buttonSecondary}
              onClick={surprise}
            >
              {txb("x.familyProfile.brand.surprise")}
            </button>
          </div>
          {!pro && (
            <p className={s.muted}>{tx("x.familyProfile.brand.premiumNote")}</p>
          )}
        </>
      )}
    </section>
  );
}
function Options({
  legend,
  name,
  items,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  items: { id: string; name: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className={s.brandChoices}>
      <legend>{legend}</legend>
      {items.map((x) => (
        <label key={x.id} className={s.optionChip}>
          <input
            type="radio"
            name={name}
            checked={value === x.id}
            onChange={() => onChange(x.id)}
          />{" "}
          {x.name}
        </label>
      ))}
    </fieldset>
  );
}
function Premium() {
  const { txb } = useTx();
  return (
    <span className={s.premiumTag}>
      {txb("x.familyProfile.brand.premiumTag")}
    </span>
  );
}
