"use client";

/** آخر نغمة: تنبيهان لنفس الحدث (رسالة وإشعارها) لا يتكرر صوتهما خلال ٤ ثوانٍ. */
let lastAt = 0;
/** مشغّل صوت واحد للصفحة. المتصفح يمنع الصوت حتى أول لمسة، فيُفتح بها ويبقى مفتوحًا. */
let ctx: AudioContext | null = null;

function audio() {
  if (ctx) return ctx;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = new AudioCtx();
  return ctx;
}

/**
 * يفتح الصوت بأول لمسة أو ضغطة زر في الصفحة (طلب المالك 2026-12-09: «ضروري تنبيه صوتي ولو نغمة
 * واحدة»). كان كل تنبيه يُنشئ مشغّلًا جديدًا خارج لمسة المستخدم، فيُسكته متصفح الجوال.
 */
export function unlockAudio() {
  const events = ["pointerdown", "keydown", "touchstart"] as const;
  const unlock = () => {
    const c = audio();
    if (!c) return;
    const done = () => {
      for (const e of events) window.removeEventListener(e, unlock, true);
    };
    if (c.state === "running" || typeof c.resume !== "function") return done();
    c.resume()
      .then(() => {
        // صوت صامت قصير: بعض المتصفحات لا تعدّ المشغّل مفتوحًا حتى يشغّل شيئًا.
        const buffer = c.createBuffer(1, 1, 22050);
        const source = c.createBufferSource();
        source.buffer = buffer;
        source.connect(c.destination);
        source.start(0);
        done();
      })
      .catch(() => {});
  };
  for (const e of events)
    window.addEventListener(e, unlock, { capture: true, passive: true });
  return () => {
    for (const e of events) window.removeEventListener(e, unlock, true);
  };
}

/**
 * نغمة جرس (طلب المالك 2026-12-09: «الاهم الرقم والصوت يطلع جرس تنبيه»): لكل ضربة نغمة أساسية
 * ونغمتان أعلى منها كرنين الجرس المعدني، تخفت تدريجيًا في ثانية تقريبًا.
 */
function play(c: AudioContext, notes: number[]) {
  const partials = [
    [1, 0.32],
    [2.76, 0.12],
    [5.4, 0.05],
  ] as const;
  notes.forEach((freq, i) => {
    const at = c.currentTime + i * 0.28;
    for (const [ratio, level] of partials) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = freq * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1 / ratio ** 0.3);
      osc.connect(gain).connect(c.destination);
      osc.start(at);
      osc.stop(at + 1.2);
    }
  });
}

/**
 * نغمة تنبيه قصيرة واهتزاز (قرار المالك 2026-11-27: «مع الإشعار تنبيه صوتي بوصول إشعار»).
 * مشتركة بين تنبيه الطلب الجديد والرسالة الجديدة والإشعار الواصل والموقع مفتوح.
 * إن لم يُفتح الصوت بعد (لم يلمس الزائر الصفحة) يبقى الاهتزاز وصوت إشعار الجهاز.
 */
export function chime(notes: number[] = [988, 784]) {
  const now = Date.now();
  if (now - lastAt < 4000) return;
  lastAt = now;
  try {
    const c = audio();
    if (c) {
      // مشغّل موقوف (لم يُفتح بلمسة بعد): يُستأنف ثم تُشغَّل النغمة، وغيره يُشغَّل مباشرة.
      if (c.state === "running" || typeof c.resume !== "function")
        play(c, notes);
      else
        c.resume()
          .then(() => play(c, notes))
          .catch(() => {});
    }
  } catch {
    // الصوت اختياري.
  }
  try {
    navigator.vibrate?.([180, 80, 180]);
  } catch {
    // الاهتزاز غير مدعوم في كل الأجهزة.
  }
}
