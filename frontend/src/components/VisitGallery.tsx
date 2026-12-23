"use client";

import { ChevronLeft, ChevronRight, Maximize2, Play, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

const gallery: { image: string; title: string; alt: string; video?: string }[] = [
  { image: "fachada-bosque", title: "El Bosque Escondido", alt: "Fachada del restaurante con balcón amarillo y banderines de colores" },
  { image: "comedor-mirador", title: "El comedor del mirador", alt: "Pasarela de madera que lleva al comedor con vista al valle" },
  { image: "comedores-entre-arboles", title: "Comedores entre los árboles", alt: "Techos de paja entre los árboles, vistos desde arriba" },
  { image: "recorrido-mirador", title: "Recorrido por el mirador", alt: "Vista del valle y las colinas desde el mirador", video: "/images/visita/recorrido-mirador.mp4" },
  { image: "loros-del-bosque", title: "Loros del bosque", alt: "Tres loros verdes con la frente roja posados en una rama" },
  { image: "alpacas-en-el-campo", title: "Alpacas en el campo", alt: "Alpacas de lana clara entre el pasto y los árboles" },
  { image: "tortuga-en-el-jardin", title: "Tortuga en el jardín", alt: "Una tortuga entre hojas y ramas junto a una cerca de madera" },
  { image: "flores-y-helechos", title: "Flores y helechos", alt: "Flores blancas entre las hojas de un helecho" },
  { image: "puesta-de-sol-cutervo", title: "Atardecer en Cutervo", alt: "Cielo morado y anaranjado sobre las colinas de Cutervo" },
];

export default function VisitGallery() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const currentMedia = selected === null ? null : gallery[selected];

  function openMedia(index: number) {
    setSelected(index);
    dialog.current?.showModal();
  }

  function changeMedia(step: number) {
    setSelected((index) => index === null ? null : (index + step + gallery.length) % gallery.length);
  }

  return (
    <section id="fotos" className="scroll-mt-20 px-4 pb-20 pt-12 sm:px-8 lg:pb-28">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 grid gap-4 md:mb-10 md:grid-cols-[1fr_0.65fr] md:items-end">
          <h2 className="max-w-[14ch] font-display text-5xl leading-[0.92] text-brand-100 sm:text-6xl lg:text-7xl">
            El lugar, <em className="text-brand-300">en fotos</em>
          </h2>
          <p className="max-w-sm text-pretty leading-relaxed text-muted-foreground md:justify-self-end">
            Abre una foto para verla en grande o reproduce el recorrido por el mirador.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:auto-rows-[clamp(9rem,15vw,12rem)] lg:grid-cols-4">
          {gallery.map((item, index) => (
            <button
              key={item.image}
              type="button"
              onClick={() => openMedia(index)}
              className={`visit-photo relative isolate flex items-end overflow-hidden rounded-2xl border border-white/10 text-left hover:border-brand-300/65 ${item.video ? "cursor-pointer" : "cursor-zoom-in"} ${index === 0 ? "col-span-2 aspect-[4/3] sm:aspect-[16/10] lg:row-span-2" : "aspect-[4/3]"} lg:aspect-auto`}
              aria-label={`${item.video ? "Ver video" : "Ampliar foto"}: ${item.title}`}
              aria-haspopup="dialog"
            >
              <Image
                src={`/images/visita/${item.image}.webp`}
                alt=""
                fill
                sizes={index === 0 ? "(min-width: 1280px) 40rem, (min-width: 1024px) 50vw, 100vw" : "(min-width: 1280px) 20rem, (min-width: 1024px) 25vw, 50vw"}
                className="object-cover"
              />
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
              <span className="relative flex w-full items-center justify-between gap-2 px-3 pb-3 pt-8 text-xs font-semibold text-white sm:px-5 sm:pb-5 sm:text-sm">
                {item.title}
                {item.video ? (
                  <Play aria-hidden="true" className="h-4 w-4 shrink-0 fill-current text-brand-200" />
                ) : (
                  <Maximize2 aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-200" />
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-label="Galería de El Bosque Escondido Cutervo"
        onClose={() => setSelected(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.target instanceof HTMLVideoElement) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          changeMedia(event.key === "ArrowLeft" ? -1 : 1);
        }}
        className="visit-gallery-dialog m-auto max-h-dvh w-[min(94vw,64rem)] max-w-none overflow-auto rounded-2xl border border-white/15 bg-background p-3 text-foreground sm:p-5"
      >
        {currentMedia && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="font-semibold" aria-live="polite">{currentMedia.title}</p>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                className="visit-action visit-action-secondary p-3"
                aria-label="Cerrar galería"
                autoFocus
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="relative h-[min(62dvh,40rem)] overflow-hidden rounded-lg bg-black">
              {currentMedia.video ? (
                <video
                  key={currentMedia.video}
                  src={currentMedia.video}
                  poster={`/images/visita/${currentMedia.image}.webp`}
                  aria-label={currentMedia.title}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-contain"
                />
              ) : (
                <Image src={`/images/visita/${currentMedia.image}.webp`} alt={currentMedia.alt} fill sizes="(max-width: 1024px) 94vw, 1024px" className="object-contain" />
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <button type="button" onClick={() => changeMedia(-1)} className="visit-action visit-action-secondary">
                <ChevronLeft aria-hidden="true" className="h-5 w-5" /> Anterior
              </button>
              <button type="button" onClick={() => changeMedia(1)} className="visit-action visit-action-secondary">
                Siguiente <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
