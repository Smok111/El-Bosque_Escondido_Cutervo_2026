"use client";

import { ArrowRight, ArrowUpRight, Check, Clock, Copy, MapPin } from "lucide-react";
import { useState } from "react";
import { RESTAURANT_ADDRESS, RESTAURANT_HOURS, RESTAURANT_MAP_CODE, RESTAURANT_MAP_URL } from "@/lib/branding";

export default function VisitDetails() {
  const [copyResult, setCopyResult] = useState<"idle" | "copied" | "unavailable">("idle");

  async function copyMapCode() {
    try {
      await navigator.clipboard.writeText(RESTAURANT_MAP_CODE);
      setCopyResult("copied");
    } catch {
      setCopyResult("unavailable");
    }
  }

  return (
    <section id="como-llegar" className="scroll-mt-24 px-4 pb-16 sm:px-8 lg:pb-24">
      <div className="mx-auto grid max-w-7xl items-stretch overflow-hidden rounded-[2rem] border border-brand-500/20 bg-[#17251c] md:grid-cols-[1.25fr_1fr]">
        <div className="p-6 sm:p-9 lg:p-12">
          <MapPin aria-hidden="true" className="mb-4 h-6 w-6 text-brand-300" />
          <h2 className="mb-4 font-display text-5xl leading-none text-brand-100 sm:text-6xl">Cómo llegar</h2>
          <address className="max-w-sm not-italic leading-relaxed text-brand-100">{RESTAURANT_ADDRESS}</address>
          <p className="my-5 font-mono text-sm font-medium text-brand-300">{RESTAURANT_MAP_CODE}</p>
          <div className="flex flex-wrap gap-3">
            <a href={RESTAURANT_MAP_URL} target="_blank" rel="noopener noreferrer" className="visit-action visit-action-primary">
              Abrir Google Maps <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
            <button type="button" onClick={copyMapCode} className="visit-action visit-action-secondary">
              {copyResult === "copied" ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              {copyResult === "copied" ? "Código copiado" : "Copiar código"}
            </button>
          </div>
          <p role="status" className={copyResult === "unavailable" ? "mt-3 text-sm text-brand-200" : "sr-only"}>
            {copyResult === "copied" && "Código de ubicación copiado."}
            {copyResult === "unavailable" && "Selecciona el código de arriba para copiarlo manualmente."}
          </p>
        </div>

        <div className="flex flex-col justify-center border-t border-brand-500/20 bg-[#202e1e] p-6 sm:p-9 md:border-l md:border-t-0 lg:p-12">
          <Clock aria-hidden="true" className="mb-4 h-6 w-6 text-brand-300" />
          <h3 className="mb-4 font-display text-4xl leading-none text-brand-100 sm:text-5xl">Cuándo venir</h3>
          <p className="max-w-64 text-base leading-relaxed text-brand-100">{RESTAURANT_HOURS}</p>
          <a href="#reservas" className="visit-action visit-action-secondary mt-6 self-start">
            Reservar mesa <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
