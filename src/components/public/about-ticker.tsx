"use client";

import { useState } from "react";
import { useTx } from "@/components/site-texts";

export function AboutTicker({ text: introduction }: { text: string }) {
  const [paused, setPaused] = useState(false);
  const { txb } = useTx();
  return (
    <aside
      className="about-ticker"
      aria-label={txb("x.widgets.aboutTicker.aria")}
    >
      <p className="sr-only">{introduction}</p>
      <div className="about-ticker-window" aria-hidden="true">
        <div className="about-ticker-track" data-paused={paused}>
          {[0, 1].map((copy) => (
            <div className="about-ticker-copy" key={copy}>
              <span>{introduction}</span>
              <span className="ticker-star">✦</span>
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="about-ticker-toggle"
        aria-label={
          paused
            ? txb("x.widgets.aboutTicker.play")
            : txb("x.widgets.aboutTicker.pause")
        }
        onClick={() => setPaused(!paused)}
      >
        <span aria-hidden="true">{paused ? "▶" : "Ⅱ"}</span>
      </button>
    </aside>
  );
}
