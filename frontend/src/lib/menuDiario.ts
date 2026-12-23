import { apiFetch } from "./api";

export function hoyLimaISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export type CartaItemBase = {
  id: number;
  name: string;
  description: string;
  price: number | null;
  category_id: number;
  image_url?: string;
  is_available: boolean;
  includes_entrada?: boolean;
};

export function tienePrecioCarta<T extends { price: number | null }>(plato: T): plato is T & { price: number } {
  return plato.price !== null && plato.price > 0;
}

export function mostrarPrecioCarta(precio: number | null): string {
  if (precio === null) return "Consultar precio";
  return precio === 0 ? "Cortesía de la casa" : `S/ ${precio.toFixed(2)}`;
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

const fotosIniciales = new Set([
  "agua_con_gas.svg", "agua_sin_gas.svg", "alitas_noche.svg", "arroz_mariscos.png",
  "causa_rellena.png", "ceviche_hero.png", "ceviche_mixto.jpg", "chicha_morada.png",
  "chicharron_pescado.jpg", "chicharron_pota.jpg", "costilla_dorada.jpg", "gaseosa_refresco.jpg",
  "jugos_naturales.svg", "logo.png", "lomo_saltado.png",
  "papa_huancaina.jpg", "parihuela.png", "pavita_dorada.jpg", "pescado_frito.jpg",
  "sandwich_desayuno.svg", "seco_pollo.jpg", "sopa_del_dia.jpg", "trio_marino.jpg", "trucha_frita.jpg",
].map((file) => `/images/${file}`));

export function resolvePublicDishImageUrl(url?: string): string {
  const src = resolveDishImageUrl(url);
  const pathname = src.split(/[?#]/, 1)[0];
  if (fotosIniciales.has(pathname) || pathname === "/logo.png" || pathname.startsWith("/images/carta/")) return "";
  return /^(?:\/(?!\/)|https?:\/\/|data:image\/(?:jpeg|png|webp|gif|avif);base64,)/i.test(src) ? src : "";
}

export const GALERIA_PLATOS_CASA = [
  { label: "Caldo con pollo y fideos", url: "/images/cocina-real/caldos-en-la-terraza.webp" },
  { label: "Pescado con arroz", url: "/images/cocina-real/pescado-con-arroz.webp" },
  { label: "Cuy dorado con arroz", url: "/images/cocina-real/cuy-dorado-con-arroz.webp" },
  { label: "Cuy entero con tamales", url: "/images/cocina-real/cuy-entero-con-envueltos.webp" },
  { label: "Cerdo dorado", url: "/images/cocina-real/cerdo-dorado.webp" },
  { label: "Chicharrón con guarnición", url: "/images/cocina-real/chicharron-con-guarnicion.webp" },
  { label: "Surtido de carnes", url: "/images/cocina-real/surtido-de-carnes.webp" },
  { label: "Platos para compartir", url: "/images/cocina-real/platos-para-compartir.webp" },
  { label: "Tamales", url: "/images/cocina-real/envueltos-en-panca.webp" },
  { label: "Frituras de la casa", url: "/images/cocina-real/frituras-de-la-casa.webp" },
  { label: "Bocaditos dorados", url: "/images/cocina-real/bocaditos-dorados.webp" },
  { label: "Buñuelos con miel y quesillo", url: "/images/cocina-real/guarnicion-con-queso.webp" },
  { label: "Chicha morada", url: "/images/bebidas/chicha-morada.webp" },
  { label: "Coca-Cola", url: "/images/bebidas/coca-cola.webp" },
  { label: "Inca Kola", url: "/images/bebidas/inca-kola.webp" },
  { label: "Pilsen", url: "/images/bebidas/pilsen.webp" },
  { label: "Fanta", url: "/images/bebidas/fanta.webp" },
  { label: "Cusqueña Negra", url: "/images/bebidas/cusquena-negra.webp" },
  { label: "Cusqueña Trigo", url: "/images/bebidas/cusquena-trigo.webp" },
  { label: "Cachadita de cogollo", url: "/images/bebidas/cachadita-de-cogollo.webp" },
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

async function errorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data.error || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function togglePlatoCarta(
  id: number
): Promise<{ id: number; is_available: boolean }> {
  const res = await apiFetch(`/menu/${id}/toggle`, { method: "PATCH" });
  if (!res.ok) throw new Error(await errorMessage(res));
  return await res.json();
}
