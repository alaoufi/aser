"use client";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTx } from "@/components/site-texts";
import { api } from "@/components/forms/session";

/**
 * «حفظ PDF» للطبخة (طلب المالك 2026-12-20: «PDF فارغ … أريده منسقًا وجميلًا، وإذا ضغط يظهر له حفظ / إرسال
 * على الواتساب»): ملف PDF حقيقي بمقاس A4 يُبنى في المتصفح من نسخة مخفية منسقة للطبخة (خط النسخ، رأس
 * المكتبة، الصورة، المكونات، الطريقة خطوة بخطوة، وسطر المصدر)، ثم «حفظ على الجهاز» أو «إرسال» بقائمة الجوال
 * (واتساب وغيره). كل تنزيل أو إرسال يُحسب في «تنزيلات PDF».
 */
export type RecipeForPdf = {
  id: string;
  title: string;
  byline: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  image: string | null;
};
const lines = (t: string) =>
  t
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

export function RecipePdfButton({
  recipe,
  onCounted,
}: {
  recipe: RecipeForPdf;
  onCounted: (pdfDownloads: number) => void;
}) {
  const { txb } = useTx();
  const stage = useRef<HTMLDivElement>(null);
  const [render, setRender] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const url = `jdtna.sa/recipes/${recipe.id}`;
  const shareText = txb("recipes.pdf.shareText", { title: recipe.title });

  async function count() {
    try {
      const r = await api<{ pdfDownloads: number }>(
        `/api/recipes/${recipe.id}/count`,
        {
          method: "POST",
          body: JSON.stringify({ kind: "pdf" }),
          saved: false,
        },
      );
      onCounted(r.pdfDownloads);
    } catch {
      // العدّاد لا يمنع الملف.
    }
  }

  async function make() {
    setBusy(true);
    setError("");
    flushSync(() => setRender(true));
    try {
      const el = stage.current;
      if (!el) throw new Error("no stage");
      await Promise.all(
        [...el.querySelectorAll("img")].map((img) =>
          img.decode().catch(() => {}),
        ),
      );
      await document.fonts?.ready;
      const [{ toCanvas }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const pageW = 210,
        pageH = 297,
        margin = 12,
        top = 14,
        bottom = 18;
      const room = pageH - top - bottom;
      const width = pageW - margin * 2;
      // خلفية كريمية وإطار ذهبي رفيع لكل صفحة.
      const paint = () => {
        pdf.setFillColor(251, 246, 236);
        pdf.rect(0, 0, pageW, pageH, "F");
        pdf.setDrawColor(184, 137, 58);
        pdf.setLineWidth(0.4);
        pdf.rect(6, 6, pageW - 12, pageH - 12);
      };
      paint();
      let y = top;
      // كل الأجزاء أولًا، ثم التوزيع على الصفحات: الأسطر صغيرة فتملأ ما بقي من الصفحة ولا تترك فراغًا كبيرًا،
      // والعنوان (data-keep) لا يبقى وحده أسفل الصفحة بل ينزل مع أول سطر بعده (ملاحظة المالك 2026-12-20).
      const parts: { data: string; w: number; h: number; keep: boolean }[] = [];
      for (const block of el.querySelectorAll<HTMLElement>("[data-pdf]")) {
        // لكل جزء خلفيته من التنسيق (الرأس داكن)، فلا يُفرض لون واحد يغطيها.
        const canvas = await toCanvas(block, { pixelRatio: 2 });
        if (!canvas.width || !canvas.height) continue;
        let h = (canvas.height / canvas.width) * width;
        let w = width;
        if (h > room) {
          w = (width * room) / h;
          h = room;
        }
        parts.push({
          data: canvas.toDataURL("image/jpeg", 0.92),
          w,
          h,
          keep: block.hasAttribute("data-keep"),
        });
      }
      parts.forEach((part, i) => {
        const next = part.keep ? parts[i + 1] : undefined;
        const need = part.h + (next ? next.h + 1 : 0);
        if (y + need > pageH - bottom && y > top) {
          pdf.addPage();
          paint();
          y = top;
        }
        pdf.addImage(
          part.data,
          "JPEG",
          (pageW - part.w) / 2,
          y,
          part.w,
          part.h,
        );
        y += part.h + 1;
      });
      const pages = pdf.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        pdf.setPage(i);
        pdf.setFontSize(9);
        pdf.setTextColor(122, 101, 82);
        pdf.text(`${i} / ${pages}`, pageW / 2, pageH - 9, { align: "center" });
        pdf.text("jdtna.sa", margin + 2, pageH - 9);
      }
      const name = `${recipe.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "recipe"}.pdf`;
      setFile(
        new File([pdf.output("blob")], name, { type: "application/pdf" }),
      );
    } catch {
      setError(txb("recipes.pdf.failed"));
    } finally {
      setRender(false);
      setBusy(false);
    }
  }

  function save() {
    if (!file) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    // يُضاف للصفحة حتى يحفظ المتصفح الملف باسم الطبخة لا «download».
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    window.dispatchEvent(
      new CustomEvent("jdatna:saved", { detail: "recipes.pdf.saved" }),
    );
    void count();
  }

  async function send() {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: recipe.title,
          text: `${shareText}\nhttps://${url}`,
        });
        void count();
        return;
      } catch (e) {
        // ألغى الإرسال بنفسه: لا شيء. غير ذلك (الجوال رفض الملف): الحفظ ثم واتساب برابط الطبخة.
        if ((e as Error).name === "AbortError") return;
      }
    }
    // متصفح لا يرسل الملفات: واتساب برابط الطبخة، والملف يُحفظ للإرفاق يدويًا.
    save();
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`${shareText}\nhttps://${url}`)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <>
      <button
        type="button"
        className="button secondary recipe-pdf"
        disabled={busy}
        aria-expanded={Boolean(file)}
        // الضغط مرة ثانية لا يُخفي اللوحة؛ تبقى حتى «إغلاق» (ملاحظة المالك 2026-12-20: «تظهر وتختفي»).
        onClick={() => (file ? undefined : void make())}
      >
        {busy ? txb("recipes.pdf.making") : txb("recipes.pdf")}
      </button>
      {file && (
        <section
          className="recipe-pdf-panel"
          role="group"
          aria-label={txb("recipes.pdf")}
        >
          <p className="recipe-pdf-ready">{txb("recipes.pdf.ready")}</p>
          <div className="recipe-pdf-actions">
            <button type="button" className="button" onClick={save}>
              {txb("recipes.pdf.save")}
            </button>
            <button type="button" className="button secondary" onClick={send}>
              {txb("recipes.pdf.send")}
            </button>
          </div>
          <button
            type="button"
            className="recipe-pdf-close"
            aria-label={txb("recipes.pdf.close")}
            onClick={() => setFile(null)}
          >
            ✕
          </button>
        </section>
      )}
      {error && (
        <p role="alert" className="recipe-like-note">
          {error}
        </p>
      )}
      {render && (
        <div
          ref={stage}
          className="recipe-pdf-stage"
          dir="rtl"
          aria-hidden="true"
        >
          <section data-pdf className="rp-head">
            <p className="rp-brand">✦ {txb("recipes.pdf.brand")} ✦</p>
            <h1>{recipe.title}</h1>
            {recipe.byline && (
              <p className="rp-by">
                {txb("recipes.by", { name: recipe.byline })}
              </p>
            )}
          </section>
          {recipe.image && (
            <section data-pdf className="rp-image">
              {/* biome-ignore lint/performance/noImgElement: صورة تُرسم في ملف الـ PDF */}
              <img src={recipe.image} alt="" />
            </section>
          )}
          {lines(recipe.ingredients).length > 0 && (
            <>
              <h2 data-pdf data-keep>
                {txb("recipes.ingredients")}
              </h2>
              {lines(recipe.ingredients).map((x) => (
                <p data-pdf key={x} className="rp-ing">
                  <span aria-hidden="true">•</span>
                  {x}
                </p>
              ))}
            </>
          )}
          {lines(recipe.method).length > 0 && (
            <>
              <h2 data-pdf data-keep>
                {txb("recipes.method")}
              </h2>
              {lines(recipe.method).map((x, i) => (
                <p data-pdf key={x} className="rp-step">
                  <span>{i + 1}</span>
                  {x}
                </p>
              ))}
            </>
          )}
          {recipe.benefits.trim() && (
            <section data-pdf className="rp-box">
              <h2>{txb("recipes.benefits")}</h2>
              <p>{recipe.benefits}</p>
            </section>
          )}
          {recipe.notes.trim() && (
            <section data-pdf className="rp-box">
              <h2>{txb("recipes.notes")}</h2>
              <p>{recipe.notes}</p>
            </section>
          )}
          <p data-pdf className="rp-source">
            {txb("recipes.pdf.source", { url })}
          </p>
        </div>
      )}
    </>
  );
}
