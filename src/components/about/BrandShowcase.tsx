"use client";

import Image from "next/image";
import { useState } from "react";
import { BrandFilm } from "@/components/about/BrandFilm";

const views = ["Motion", "Layers"] as const;

/** The brand film and the exploded view share one stage, so the section stays short. */
export function BrandShowcase() {
  const [view, setView] = useState<(typeof views)[number]>("Motion");

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex justify-center">
        <div role="group" aria-label="Choose how to view the mark" className="inline-flex gap-1 rounded-full border border-[var(--color-line)] bg-white p-1">
          {views.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={view === name}
              onClick={() => setView(name)}
              className={`rounded-full px-5 py-2 text-[13px] font-semibold transition-colors ${view === name ? "bg-[var(--color-blue)] text-white" : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"}`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Both stay mounted: hiding the film takes it out of view, which pauses it. */}
      <div className={view === "Motion" ? "origin-panel-enter" : "hidden"}>
        <BrandFilm />
      </div>

      <div className={view === "Layers" ? "origin-panel-enter" : "hidden"}>
        <a
          href="/explodedview.png"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open the detailed HTTPier mark illustration"
          className="group relative block aspect-[3/2] overflow-hidden rounded-2xl border border-[var(--color-line)] bg-white shadow-[var(--shadow-soft)] focus-visible:outline-offset-4 sm:aspect-video"
        >
          <Image
            src="/explodedview.png"
            alt="Expanded HTTPier mark connecting clean code, modern UI and UX, design systems, performance, global reach, cloud infrastructure, a robust backend, and launch."
            fill
            sizes="(max-width: 640px) calc(100vw - 40px), (max-width: 1024px) calc(100vw - 64px), 1024px"
            quality={82}
            className="object-contain transition-transform duration-700 ease-out group-hover:scale-[1.01]"
          />
        </a>
        <div className="mt-3 flex items-center justify-between gap-4 px-1">
          <p className="font-mono-tight text-[11px] uppercase tracking-[0.16em] text-[var(--color-ink-soft)]/70">
            The mark, layer by layer
          </p>
          <p className="text-right text-[12px] text-[var(--color-ink-soft)]/60">
            Select the picture to view every detail
          </p>
        </div>
      </div>
    </div>
  );
}
