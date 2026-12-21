// Lógica de negocio para Menú Diario Configurable en Sabor Chugurano
// Persistido en el backend (tabla daily_menus) y sincronizado con menu_items
// para meseros, cocina y vista pública.

import { apiFetch } from "./api";

export type EntradaDetalle = {
  nombre: string;
  disponible: boolean;
};

export type Plato = {
  id: number;
  menu_item_id?: number;
  nombre: string;
  descripcion?: string;
  precio: number;
  categoria: "Segundo" | "Entrada" | "Sopa" | "Postre" | "Bebida";
  imagen_url?: string;
  disponible: boolean;
};

export type MenuDia = {
  id: number;
  fecha: string; // YYYY-MM-DD
  activo: boolean;
  precio_menu: number; // Por defecto S/ 10.00
  entradas: string[];
  entradas_detalle?: EntradaDetalle[];
  platos: Plato[];
  notas?: string;
  created_at?: string;
};

const ENDPOINT = "/daily-menus";

export function hoyLimaISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function sumarDiasISO(fechaISO: string, deltaDias: number): string {
  const [y, m, d] = fechaISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDias);
  return dt.toISOString().slice(0, 10);
}

export function normalizarEntradas(menu: MenuDia | null | undefined): EntradaDetalle[] {
  if (!menu) return [];
  if (Array.isArray(menu.entradas_detalle) && menu.entradas_detalle.length > 0) {
    return menu.entradas_detalle.map((e) => ({
      nombre: e.nombre,
      disponible: e.disponible !== false,
    }));
  }
  if (Array.isArray(menu.entradas)) {
    return menu.entradas.map((nombre) => ({ nombre, disponible: true }));
  }
  return [];
}

export type CartaItemBase = {
  id: number;
  name: string;
  description: string;
  price: number;
  category_id: number;
  image_url?: string;
  is_available: boolean;
  includes_entrada?: boolean;
};

function limpiarNombreMenu(nombre: string): string {
  return nombre
    .toLowerCase()
    .replace(/\(men[uú]\)/gi, "")
    .trim();
}

export function normalizarTextoBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/-/g, " ")
    .toLowerCase()
    .replace(/\binka\b/g, "inca")
    .trim();
}

export function coincideBusqueda(textoObjetivo: string, query: string): boolean {
  const qNorm = normalizarTextoBusqueda(query);
  if (!qNorm) return true;
  const targetNorm = normalizarTextoBusqueda(textoObjetivo);
  const tokens = qNorm.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => targetNorm.includes(tok));
}

export function etiquetaMesa(tableNumber: number, customerName?: string): string {
  if (!tableNumber || tableNumber <= 0) {
    const cli = (customerName || "").trim();
    return cli ? `Para Llevar (${cli})` : "Para Llevar";
  }
  return `Mesa ${tableNumber}`;
}

// Combina los platos del día configurados en daily_menus con la carta (menu_items)
// para que meseros y web pública muestren exactamente el menú de hoy ordenado.
export function ordenarPlatosCarta<T extends { id: number; name: string; category_id?: number }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const catA = a.category_id ?? 999;
    const catB = b.category_id ?? 999;
    if (catA !== catB) return catA - catB;
    const nameCmp = normalizarTextoBusqueda(a.name).localeCompare(
      normalizarTextoBusqueda(b.name),
      "es"
    );
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });
}

export function categoriaIncluyeEntradaPorDefecto(categoryId?: number): boolean {
  return categoryId !== 2 && categoryId !== 7 && categoryId !== 8 && categoryId !== 9;
}

export function resolveDishImageUrl(url?: string): string {
  const clean = (url || "").trim();
  if (!clean) return "";
  if (clean.startsWith("/uploads/")) {
    const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api")
      .replace(/\/api\/?$/, "")
      .replace(/\/$/, "");
    return `${base}${clean}`;
  }
  return clean;
}

export const GALERIA_PLATOS_CASA: { label: string; url: string }[] = [
  { label: "Costilla Dorada", url: "/images/costilla_dorada.jpg" },
  { label: "Pavita Dorada", url: "/images/pavita_dorada.jpg" },
  { label: "Seco de Pollo", url: "/images/seco_pollo.jpg" },
  { label: "Pescado Frito", url: "/images/pescado_frito.jpg" },
  { label: "Sopa del Día", url: "/images/sopa_del_dia.jpg" },
  { label: "Papa a la Huancaína", url: "/images/papa_huancaina.jpg" },
  { label: "Ceviche Clásico", url: "/images/ceviche_hero.png" },
  { label: "Ceviche Mixto", url: "/images/ceviche_mixto.jpg" },
  { label: "Chicharrón Pescado", url: "/images/chicharron_pescado.jpg" },
  { label: "Chicharrón Pota", url: "/images/chicharron_pota.jpg" },
  { label: "Trucha Frita", url: "/images/trucha_frita.jpg" },
  { label: "Trío Marino", url: "/images/trio_marino.jpg" },
  { label: "Arroz c/ Mariscos", url: "/images/arroz_mariscos.png" },
  { label: "Lomo Saltado", url: "/images/lomo_saltado.png" },
  { label: "Causa Rellena", url: "/images/causa_rellena.png" },
  { label: "Parihuela", url: "/images/parihuela.png" },
  { label: "Chicha Morada", url: "/images/chicha_morada.png" },
  { label: "Gaseosa / Refresco", url: "/images/gaseosa_refresco.jpg" },
  { label: "Agua Sin Gas", url: "/images/agua_sin_gas.svg" },
  { label: "Agua Con Gas", url: "/images/agua_con_gas.svg" },
  { label: "Jugos Naturales", url: "/images/jugos_naturales.svg" },
  { label: "Alitas de Noche", url: "/images/alitas_noche.svg" },
  { label: "Sándwiches / Desayuno", url: "/images/sandwich_desayuno.svg" },
];

export async function compressImageFile(
  file: File,
  maxDim: number = 720,
  quality: number = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar el lienzo de imagen"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function combinarMenuHoyConCarta<T extends CartaItemBase>(
  menuItems: T[],
  todayDailyMenu: MenuDia | null | undefined
): T[] {
  if (!todayDailyMenu) return ordenarPlatosCarta(menuItems);
  const otros = menuItems.filter((i) => i.category_id !== 1);
  if (todayDailyMenu.activo === false) return ordenarPlatosCarta(otros);

  const hoyPlatos: T[] = [];
  for (const p of todayDailyMenu.platos || []) {
    if (p.categoria && p.categoria !== "Segundo") continue;
    const match =
      menuItems.find((m) => m.id === p.menu_item_id) ||
      menuItems.find(
        (m) => m.category_id === 1 && limpiarNombreMenu(m.name) === limpiarNombreMenu(p.nombre)
      );
    if (!match) continue;
    hoyPlatos.push({
      ...match,
      name: p.nombre || match.name,
      description: p.descripcion || match.description,
      price: p.precio || match.price,
      is_available: p.disponible && match.is_available,
      includes_entrada: true,
    });
  }
  return ordenarPlatosCarta([...hoyPlatos, ...otros]);
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data.error || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function obtenerMenus(): Promise<MenuDia[]> {
  const res = await apiFetch(ENDPOINT, { cache: "no-store" });
  if (!res.ok) throw new Error(await errorMessage(res));
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function obtenerMenuHoy(): Promise<MenuDia | null> {
  const res = await apiFetch(`${ENDPOINT}/today`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}

export async function obtenerMenuPorFecha(fecha: string): Promise<MenuDia | null> {
  const res = await apiFetch(`${ENDPOINT}/${fecha}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}

// Crea o actualiza el menú de una fecha (el backend hace upsert por fecha y sincroniza menu_items).
export async function guardarMenu(menu: MenuDia): Promise<MenuDia> {
  const entradasDetalle = normalizarEntradas(menu);
  const payload: MenuDia = {
    ...menu,
    entradas: entradasDetalle.map((e) => e.nombre),
    entradas_detalle: entradasDetalle,
  };
  const res = await apiFetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}

export async function actualizarStockDiario(payload: {
  fecha?: string;
  entrada_nombre?: string;
  plato_id?: number;
  disponible: boolean;
}): Promise<MenuDia> {
  const res = await apiFetch(`${ENDPOINT}/today/stock`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}

export async function togglePlatoCarta(
  id: number
): Promise<{ id: number; is_available: boolean }> {
  const res = await apiFetch(`/menu/${id}/toggle`, { method: "PATCH" });
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}

export async function eliminarMenu(id: number): Promise<void> {
  const res = await apiFetch(`${ENDPOINT}/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await errorMessage(res));
}

export function crearMenuBorrador(fecha: string): MenuDia {
  const entradasDefault: EntradaDetalle[] = [
    { nombre: "Sopa del Día", disponible: true },
    { nombre: "Papa a la Huancaína", disponible: true },
  ];
  return {
    id: 0,
    fecha,
    activo: true,
    precio_menu: 10.0,
    entradas: entradasDefault.map((e) => e.nombre),
    entradas_detalle: entradasDefault,
    platos: [
      { id: 101, menu_item_id: 1, nombre: "Costilla Dorada (Menú)", precio: 10.0, categoria: "Segundo", disponible: true },
      { id: 102, menu_item_id: 2, nombre: "Pavita (Menú)", precio: 10.0, categoria: "Segundo", disponible: true },
      { id: 103, menu_item_id: 3, nombre: "Seco a la Norteña de Pollo (Menú)", precio: 10.0, categoria: "Segundo", disponible: true },
      { id: 104, menu_item_id: 4, nombre: "Pescado Frito (Menú)", precio: 10.0, categoria: "Segundo", disponible: true },
    ],
    notas: "Incluye entrada a elección",
  };
}

export async function copiarMenu(fechaOrigen: string, fechaDestino: string): Promise<MenuDia | null> {
  const origen = await obtenerMenuPorFecha(fechaOrigen);
  if (!origen) return null;

  const entradasDetalle = normalizarEntradas(origen).map((e) => ({
    ...e,
    disponible: true,
  }));
  const nuevo: MenuDia = {
    ...origen,
    id: 0,
    fecha: fechaDestino,
    activo: true,
    entradas: entradasDetalle.map((e) => e.nombre),
    entradas_detalle: entradasDetalle,
    platos: origen.platos.map((p) => ({ ...p, disponible: true })),
  };
  return await guardarMenu(nuevo);
}
