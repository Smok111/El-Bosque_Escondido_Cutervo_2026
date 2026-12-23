"use client";

import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/api";
import { mostrarPrecioCarta, ordenarPlatosCarta, resolvePublicDishImageUrl, type CartaItemBase } from "@/lib/menuDiario";

type MenuCategory = { id: number; name: string; dishes: CartaItemBase[] };

type MenuPhoto = { src: string; name: string };
type SodaPresentation = { label: string; dish: CartaItemBase };
type SodaGroup = { brand: string; presentations: SodaPresentation[] };
type MenuCard = { dish: CartaItemBase; soda?: SodaGroup };

const sodaSizes = ["Gordita", "600 ml", "1 litro", "1.5 litros", "2 litros", "3 litros"];

function groupMenuCards(dishes: CartaItemBase[]): MenuCard[] {
  const sorted = [...dishes].sort((a, b) =>
    Number(b.price === 0) - Number(a.price === 0)
    || Number(Boolean(resolvePublicDishImageUrl(b.image_url))) - Number(Boolean(resolvePublicDishImageUrl(a.image_url))),
  );
  const cards: MenuCard[] = [];
  const drinks = new Map<string, SodaGroup>();
  for (const dish of sorted) {
    const match = /^(Coca-Cola|Inca Kola) · (.+)$/.exec(dish.name);
    if (!match || !sodaSizes.includes(match[2])) {
      cards.push({ dish });
      continue;
    }
    const [, brand, label] = match;
    let soda = drinks.get(brand);
    if (!soda) {
      soda = { brand, presentations: [] };
      drinks.set(brand, soda);
      cards.push({ dish, soda });
    }
    soda.presentations.push({ label, dish });
  }
  for (const soda of drinks.values()) {
    soda.presentations.sort((a, b) => sodaSizes.indexOf(a.label) - sodaSizes.indexOf(b.label));
  }
  return cards;
}

function DishCard({ dish, soda, onOpen }: MenuCard & { onOpen: (photo: MenuPhoto) => void }) {
  const name = soda?.brand ?? dish.name;
  const photo = resolvePublicDishImageUrl(dish.image_url);
  const [failedPhoto, setFailedPhoto] = useState("");
  const showPhoto = photo && photo !== failedPhoto;

  return (
    <li className="snap-start flex shrink-0 basis-[86%] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101c15] sm:basis-[calc((100%-1rem)/2)] lg:basis-[calc((100%-2rem)/3)]">
      {showPhoto && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Ampliar foto de ${name}`}
          onClick={() => onOpen({ src: photo, name })}
          className="group relative block aspect-[4/3] w-full shrink-0 cursor-zoom-in overflow-hidden bg-[#29372c] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand-300"
        >
          <Image
            src={photo}
            alt=""
            fill
            unoptimized={!photo.startsWith("/")}
            sizes="(min-width: 1280px) 380px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 86vw"
            className="object-cover object-[center_68%] motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.04]"
            onError={() => setFailedPhoto(photo)}
          />
          <span aria-hidden="true" className="absolute bottom-3 right-3 grid size-9 place-items-center rounded-full bg-black/65 text-white">
            <Maximize2 className="size-4" />
          </span>
        </button>
      )}
      <div className={`flex flex-1 flex-col p-5 sm:p-6 ${showPhoto ? "" : "justify-center"}`}>
        <h4 className="text-pretty font-display text-[1.7rem] leading-tight text-brand-100">{name}</h4>
        {soda ? <SodaSizes presentations={soda.presentations} /> : (
          <>
            {dish.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{dish.description}</p>}
            <div className="mt-auto pt-4">
              <span className={`text-sm font-semibold tabular-nums ${dish.price === 0 ? "inline-flex rounded-full bg-brand-300/15 px-3 py-1 text-brand-100" : "text-brand-300"}`}>{mostrarPrecioCarta(dish.price)}</span>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function SodaSizes({ presentations }: { presentations: SodaPresentation[] }) {
  const showPrices = presentations.some(({ dish }) => dish.price !== null);

  return (
    <div className="mt-3">
      <ul aria-label="Presentaciones" className="divide-y divide-white/10 text-sm">
        {presentations.map(({ dish, label }) => (
          <li key={dish.id} className="flex flex-wrap items-baseline justify-between gap-x-2 py-1.5">
            <div>
              <span className="text-brand-100">{label}</span>
              {dish.description && dish.description !== "Gaseosa" && <p className="mt-1 text-xs text-muted-foreground">{dish.description}</p>}
            </div>
            {showPrices && <span className="font-semibold tabular-nums text-brand-300">{mostrarPrecioCarta(dish.price)}</span>}
          </li>
        ))}
      </ul>
      {!showPrices && <p className="mt-2 text-sm font-semibold text-brand-300">Consultar precios</p>}
    </div>
  );
}

function DishStrip({ category, onOpen }: { category: MenuCategory; onOpen: (photo: MenuPhoto) => void }) {
  const strip = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const cards = groupMenuCards(category.dishes);

  useEffect(() => {
    const list = strip.current;
    if (!list) return;
    const measure = () => {
      const start = list.scrollLeft < 2;
      const end = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
      setEdges((current) => current.start === start && current.end === end ? current : { start, end });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [cards.length]);

  function scroll(step: number) {
    const list = strip.current;
    const firstCard = list?.firstElementChild;
    if (!list || !firstCard) return;
    const first = firstCard.getBoundingClientRect();
    const next = firstCard.nextElementSibling?.getBoundingClientRect();
    const distance = next ? next.left - first.left : first.width;
    list.scrollBy({
      left: step * distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <div>
      <div className="mb-4 flex min-h-10 items-center justify-between gap-4">
        <h3 id="menu-category-title" className="font-display text-3xl text-brand-200 sm:text-4xl">{category.name}</h3>
        {(!edges.start || !edges.end) && (
          <div className="flex shrink-0 gap-2">
            <button type="button" aria-label="Ver anteriores" aria-controls="menu-dishes" aria-disabled={edges.start} onClick={() => scroll(-1)} className="grid size-10 place-items-center rounded-full border border-brand-300/35 text-brand-100 hover:bg-brand-300/15 aria-disabled:cursor-default aria-disabled:opacity-35">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <button type="button" aria-label="Ver siguientes" aria-controls="menu-dishes" aria-disabled={edges.end} onClick={() => scroll(1)} className="grid size-10 place-items-center rounded-full border border-brand-300/35 text-brand-100 hover:bg-brand-300/15 aria-disabled:cursor-default aria-disabled:opacity-35">
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        )}
      </div>
      <ul id="menu-dishes" ref={strip} tabIndex={0} aria-labelledby="menu-category-title" className="custom-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3 focus-visible:outline-2 focus-visible:outline-brand-300">
        {cards.map(({ dish, soda }) => <DishCard key={soda?.brand ?? dish.id} dish={dish} soda={soda} onOpen={onOpen} />)}
      </ul>
    </div>
  );
}

export default function PublicMenu() {
  const [categories, setCategories] = useState<MenuCategory[] | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [openPhoto, setOpenPhoto] = useState<MenuPhoto | null>(null);
  const photoDialog = useRef<HTMLDialogElement>(null);
  const current = categories?.find((category) => category.id === categoryId)
    ?? categories?.find((category) => category.dishes.some((dish) => resolvePublicDishImageUrl(dish.image_url)))
    ?? categories?.[0];

  function showPhoto(photo: MenuPhoto) {
    setOpenPhoto(photo);
    photoDialog.current?.showModal();
  }

  useEffect(() => {
    let controller: AbortController | undefined;

    async function loadMenu() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const [menu, categoryList] = await Promise.all(
          ["/menu", "/categories"].map((route) =>
            fetch(`${API_BASE}${route}`, { signal, cache: "no-store" }),
          ),
        );
        if (!menu.ok || !categoryList.ok) throw new Error("Carta no disponible");
        const items: CartaItemBase[] = await menu.json();
        const names: { id: number; name: string }[] = await categoryList.json();
        const grouped = new Map(names.map(({ id, name }) => [id, { id, name, dishes: [] as CartaItemBase[] }]));
        const other: MenuCategory = { id: 0, name: "Otros", dishes: [] };
        for (const dish of ordenarPlatosCarta(items)) {
          if (dish.is_available) (grouped.get(dish.category_id) ?? other).dishes.push(dish);
        }
        if (signal.aborted) return;
        setCategories([...grouped.values(), other].filter((category) => category.dishes.length > 0));
        setError(false);
      } catch {
        if (!signal.aborted) setError(true);
      }
    }

    void loadMenu();
    window.addEventListener("focus", loadMenu);
    return () => {
      window.removeEventListener("focus", loadMenu);
      controller?.abort();
    };
  }, [retry]);

  return (
    <section id="carta" aria-labelledby="menu-title" className="scroll-mt-24 px-4 pb-16 sm:px-8 lg:pb-24">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-brand-500/20 bg-[#17251c] p-4 sm:p-7 lg:p-9">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-brand-500/25 pb-5 sm:mb-6">
          <h2 id="menu-title" className="font-display text-5xl leading-none text-brand-100 sm:text-6xl">Carta</h2>
          {categories && categories.length > 1 && (
            <div role="group" aria-label="Categorías de la carta" className="flex flex-wrap gap-2">
              {categories.map(({ id, name }) => (
                <button key={id} type="button" aria-pressed={id === current?.id} onClick={() => setCategoryId(id)} className={`visit-action ${id === current?.id ? "visit-action-primary" : "visit-action-secondary"}`}>{name}</button>
              ))}
            </div>
          )}
        </div>
        {error && (
          <div className="mb-5">
            <p role="status" className="text-sm text-muted-foreground">No pudimos actualizar la carta.</p>
            <button type="button" className="visit-action visit-action-secondary mt-3" onClick={() => {
              setError(false);
              setRetry((value) => value + 1);
            }}>Volver a intentar</button>
          </div>
        )}
        {!error && !categories && <p role="status" className="text-sm text-muted-foreground">Cargando la carta…</p>}
        {!error && categories?.length === 0 && <p className="text-sm text-muted-foreground">La carta estará disponible pronto.</p>}
        {current && <DishStrip key={current.id} category={current} onOpen={showPhoto} />}
      </div>
      <dialog
        ref={photoDialog}
        aria-label={openPhoto?.name || "Foto de la carta"}
        onClose={() => setOpenPhoto(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) photoDialog.current?.close();
        }}
        className="visit-gallery-dialog m-auto w-[min(94vw,60rem)] max-w-none rounded-2xl border border-white/15 bg-background p-3 text-foreground sm:p-5"
      >
        {openPhoto && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="font-display text-2xl text-brand-100">{openPhoto.name}</p>
              <button type="button" autoFocus onClick={() => photoDialog.current?.close()} aria-label="Cerrar foto" className="visit-action visit-action-secondary p-3">
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <div className="relative h-[min(69dvh,42rem)] overflow-hidden rounded-lg bg-black">
              <Image src={openPhoto.src} alt={openPhoto.name} fill sizes="(min-width: 1024px) 960px, 94vw" unoptimized={!openPhoto.src.startsWith("/")} className="object-contain" />
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
