"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Calendar,
  UtensilsCrossed,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Copy,
  ArrowLeft,
  Sparkles,
  Soup,
  Pencil,
  Check,
  X,
  Zap,
  RotateCcw,
} from "lucide-react";
import Logo from "@/components/Logo";
import { apiFetch } from "@/lib/api";
import {
  MenuDia,
  Plato,
  EntradaDetalle,
  obtenerMenus,
  obtenerMenuPorFecha,
  guardarMenu,
  eliminarMenu,
  crearMenuBorrador,
  copiarMenu,
  hoyLimaISO,
  sumarDiasISO,
  normalizarEntradas,
  ordenarPlatosCarta,
} from "@/lib/menuDiario";

type CatalogoPlato = {
  id: number;
  name: string;
  description: string;
  price: number;
  category_id: number;
  image_url?: string;
  is_available: boolean;
};

const ENTRADAS_SUGERIDAS = [
  "Sopa del Día",
  "Papa a la Huancaína",
  "Causa Rellena",
  "Ensalada Fresca",
  "Ocopa Arequipeña",
];

function limpiarNombreBase(nombre: string): string {
  return nombre
    .toLowerCase()
    .replace(/\(men[uú]\)/gi, "")
    .trim();
}

export default function MenuDiarioPage() {
  const hoy = useMemo(() => hoyLimaISO(), []);
  const [menus, setMenus] = useState<MenuDia[]>([]);
  const [catalogoMenu, setCatalogoMenu] = useState<CatalogoPlato[]>([]);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(hoy);
  const [menuActivo, setMenuActivo] = useState<MenuDia | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Precio global del menú
  const [precioGlobal, setPrecioGlobal] = useState<number>(10.0);

  // Formulario nuevo plato
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoPrecio, setNuevoPrecio] = useState(10.0);
  const [nuevaCat, setNuevaCat] = useState<Plato["categoria"]>("Segundo");
  const [nuevaDesc, setNuevaDesc] = useState("");

  // Edición inline de plato
  const [editandoPlatoId, setEditandoPlatoId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ nombre: "", precio: 10.0, descripcion: "" });
  const [quickPriceId, setQuickPriceId] = useState<number | null>(null);
  const [quickPriceVal, setQuickPriceVal] = useState<string>("");

  // Nueva entrada
  const [nuevaEntrada, setNuevaEntrada] = useState("");

  // Copiar a otra fecha
  const [fechaDestino, setFechaDestino] = useState(() => sumarDiasISO(hoyLimaISO(), 1));

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? "" : prev)), 2600);
  };

  const aplicarMenu = (guardado: MenuDia) => {
    setMenuActivo(guardado);
    setPrecioGlobal(guardado.precio_menu || 10.0);
    setNuevoPrecio(guardado.precio_menu || 10.0);
    setMenus((prev) => {
      const idx = prev.findIndex((m) => m.id === guardado.id || m.fecha === guardado.fecha);
      if (idx === -1) return [guardado, ...prev];
      const copia = [...prev];
      copia[idx] = guardado;
      return copia;
    });
  };

  const cargarCatalogo = async () => {
    try {
      const res = await apiFetch("/menu", { cache: "no-store" });
      if (res.ok) {
        const items: CatalogoPlato[] = (await res.json()) || [];
        setCatalogoMenu(ordenarPlatosCarta(items.filter((i) => i.category_id === 1)));
      }
    } catch {
      /* noop */
    }
  };

  useEffect(() => {
    let cancelado = false;
    Promise.all([obtenerMenus(), apiFetch("/menu", { cache: "no-store" }).then((r) => (r.ok ? r.json() : []))])
      .then(([list, allMenu]) => {
        if (cancelado) return;
        setMenus(list);
        if (Array.isArray(allMenu)) {
          setCatalogoMenu(ordenarPlatosCarta(allMenu.filter((i: CatalogoPlato) => i.category_id === 1)));
        }
        const actual = list.find((m) => m.fecha === hoy) || null;
        setMenuActivo(actual);
        if (actual) {
          setPrecioGlobal(actual.precio_menu || 10.0);
          setNuevoPrecio(actual.precio_menu || 10.0);
        }
      })
      .catch(() => {
        if (!cancelado) setError("No se pudo cargar el menú diario. Verifica que el backend esté encendido.");
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [hoy]);

  const handleSeleccionarFecha = async (f: string) => {
    setFechaSeleccionada(f);
    setError("");
    const encontrado = menus.find((m) => m.fecha === f);
    if (encontrado) {
      setMenuActivo(encontrado);
      setPrecioGlobal(encontrado.precio_menu || 10.0);
      return;
    }
    try {
      const existente = await obtenerMenuPorFecha(f);
      if (existente) {
        setMenus((prev) => [existente, ...prev]);
        setMenuActivo(existente);
        setPrecioGlobal(existente.precio_menu || 10.0);
      } else {
        setMenuActivo(null);
      }
    } catch {
      setError("No se pudo consultar el menú para esa fecha.");
    }
  };

  const persistir = async (cambios: Partial<MenuDia>, mensajeOk?: string) => {
    if (!menuActivo) return;
    setGuardando(true);
    try {
      const combinado: MenuDia = { ...menuActivo, ...cambios };
      const guardado = await guardarMenu(combinado);
      aplicarMenu(guardado);
      await cargarCatalogo();
      if (mensajeOk) mostrarToast(mensajeOk);
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo guardar el cambio en el menú.");
    } finally {
      setGuardando(false);
    }
  };

  const handleCrearDesdePlantilla = async () => {
    setGuardando(true);
    try {
      const borrador = crearMenuBorrador(fechaSeleccionada);
      const guardado = await guardarMenu(borrador);
      aplicarMenu(guardado);
      await cargarCatalogo();
      mostrarToast("Menú creado y sincronizado");
    } catch {
      alert("No se pudo crear el menú.");
    } finally {
      setGuardando(false);
    }
  };

  const handleClonarUltimoMenu = async () => {
    const origen = menus.find((m) => m.fecha !== fechaSeleccionada) || menus[0];
    if (!origen) {
      await handleCrearDesdePlantilla();
      return;
    }
    setGuardando(true);
    try {
      const nuevo = await copiarMenu(origen.fecha, fechaSeleccionada);
      if (nuevo) {
        aplicarMenu(nuevo);
        await cargarCatalogo();
        mostrarToast(`Menú copiado desde ${origen.fecha}`);
      }
    } catch {
      alert("No se pudo clonar el menú anterior.");
    } finally {
      setGuardando(false);
    }
  };

  const handleToggleEstadoMenu = async () => {
    if (!menuActivo) return;
    await persistir(
      { activo: !menuActivo.activo },
      !menuActivo.activo ? "Menú activado en carta y comandas" : "Menú desactivado"
    );
  };

  const handleAplicarPrecioGlobal = async (valorOverride?: number) => {
    const targetPrecio = valorOverride ?? precioGlobal;
    if (!menuActivo || targetPrecio <= 0) return;
    if (valorOverride !== undefined) setPrecioGlobal(valorOverride);
    const platos = menuActivo.platos.map((p) =>
      p.categoria === "Segundo" || !p.categoria ? { ...p, precio: targetPrecio } : p
    );
    await persistir({ precio_menu: targetPrecio, platos }, `Precio S/ ${targetPrecio.toFixed(2)} aplicado`);
  };

  const handleGuardarPrecioRapido = async (platoId: number) => {
    if (!menuActivo) return;
    const parsed = parseFloat(quickPriceVal);
    if (Number.isNaN(parsed) || parsed <= 0) {
      setQuickPriceId(null);
      return;
    }
    const newPrice = Number(parsed.toFixed(2));
    const platos = menuActivo.platos.map((p) =>
      p.id === platoId ? { ...p, precio: newPrice } : p
    );
    setQuickPriceId(null);
    await persistir({ platos }, `Precio actualizado: S/ ${newPrice.toFixed(2)}`);
  };

  const handleToggleCatalogoPlato = async (catItem: CatalogoPlato) => {
    if (!menuActivo) return;
    const baseTarget = limpiarNombreBase(catItem.name);
    const yaEsta = menuActivo.platos.some(
      (p) => p.menu_item_id === catItem.id || limpiarNombreBase(p.nombre) === baseTarget
    );

    if (yaEsta) {
      const platos = menuActivo.platos.filter(
        (p) => p.menu_item_id !== catItem.id && limpiarNombreBase(p.nombre) !== baseTarget
      );
      await persistir({ platos }, `Quitado: ${catItem.name}`);
    } else {
      const nuevoPlato: Plato = {
        id: Date.now(),
        menu_item_id: catItem.id,
        nombre: catItem.name,
        descripcion: catItem.description || "Plato del menú del día",
        precio: menuActivo.precio_menu || catItem.price || 10.0,
        categoria: "Segundo",
        imagen_url: catItem.image_url,
        disponible: true,
      };
      await persistir({ platos: [...menuActivo.platos, nuevoPlato] }, `Agregado: ${catItem.name}`);
    }
  };

  const handleAgregarPlato = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuActivo || !nuevoNombre.trim()) return;

    const nuevoPlato: Plato = {
      id: Date.now(),
      nombre: nuevoNombre.trim(),
      descripcion: nuevaDesc.trim() || undefined,
      precio: nuevoPrecio,
      categoria: nuevaCat,
      disponible: true,
    };

    await persistir({ platos: [...menuActivo.platos, nuevoPlato] }, `Agregado: ${nuevoPlato.nombre}`);
    setNuevoNombre("");
    setNuevaDesc("");
  };

  const handleGuardarEdicionPlato = async (platoId: number) => {
    if (!menuActivo || !editForm.nombre.trim()) return;
    const platos = menuActivo.platos.map((p) =>
      p.id === platoId
        ? {
            ...p,
            nombre: editForm.nombre.trim(),
            precio: Number(editForm.precio) > 0 ? Number(editForm.precio) : p.precio,
            descripcion: editForm.descripcion.trim() || undefined,
          }
        : p
    );
    setEditandoPlatoId(null);
    await persistir({ platos }, "Plato actualizado");
  };

  const handleEliminarPlato = async (platoId: number) => {
    if (!menuActivo) return;
    await persistir({ platos: menuActivo.platos.filter((p) => p.id !== platoId) });
  };

  const handleTogglePlato = async (platoId: number) => {
    if (!menuActivo) return;
    const platos = menuActivo.platos.map((p) =>
      p.id === platoId ? { ...p, disponible: !p.disponible } : p
    );
    await persistir({ platos });
  };

  const entradasDetalle: EntradaDetalle[] = normalizarEntradas(menuActivo);

  const handleAgregarEntradaNombre = async (nombreRaw: string) => {
    if (!menuActivo || !nombreRaw.trim()) return;
    const nombre = nombreRaw.trim();
    if (entradasDetalle.some((e) => e.nombre.toLowerCase() === nombre.toLowerCase())) {
      mostrarToast("Esa entrada ya está en la lista");
      return;
    }
    const nuevas = [...entradasDetalle, { nombre, disponible: true }];
    await persistir(
      { entradas: nuevas.map((e) => e.nombre), entradas_detalle: nuevas },
      `Entrada agregada: ${nombre}`
    );
  };

  const handleAgregarEntrada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaEntrada.trim()) return;
    const val = nuevaEntrada;
    setNuevaEntrada("");
    await handleAgregarEntradaNombre(val);
  };

  const handleToggleEntrada = async (index: number) => {
    if (!menuActivo) return;
    const nuevas = entradasDetalle.map((ent, i) =>
      i === index ? { ...ent, disponible: !ent.disponible } : ent
    );
    await persistir(
      { entradas: nuevas.map((e) => e.nombre), entradas_detalle: nuevas },
      nuevas[index].disponible ? `${nuevas[index].nombre} disponible` : `${nuevas[index].nombre} marcada como agotada`
    );
  };

  const handleEliminarEntrada = async (index: number) => {
    if (!menuActivo) return;
    const nuevas = entradasDetalle.filter((_, i) => i !== index);
    await persistir({ entradas: nuevas.map((e) => e.nombre), entradas_detalle: nuevas });
  };

  const handleCopiar = async () => {
    if (!menuActivo) return;
    try {
      const nuevo = await copiarMenu(menuActivo.fecha, fechaDestino);
      if (nuevo) {
        setMenus(await obtenerMenus());
        setFechaSeleccionada(fechaDestino);
        aplicarMenu(nuevo);
        mostrarToast(`Menú copiado a ${fechaDestino}`);
      }
    } catch {
      alert("No se pudo copiar el menú.");
    }
  };

  const handleEliminarMenu = async () => {
    if (!menuActivo) return;
    if (!confirm(`¿Eliminar el menú del ${menuActivo.fecha}?`)) return;
    try {
      if (menuActivo.id) await eliminarMenu(menuActivo.id);
      const lista = await obtenerMenus();
      setMenus(lista);
      setMenuActivo(lista.find((m) => m.fecha === fechaSeleccionada) || null);
      mostrarToast("Menú eliminado");
    } catch {
      alert("No se pudo eliminar el menú.");
    }
  };

  const ultimoMenuDisponible = menus.find((m) => m.fecha !== fechaSeleccionada);

  return (
    <div className="min-h-screen bg-zinc-950 text-foreground flex flex-col">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {toast}
        </div>
      )}

      {/* Encabezado */}
      <header className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-40 px-4 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard" className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="hidden sm:block shrink-0"><Logo size="sm" /></div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-500 shrink-0" />
                <span className="min-w-0 truncate">Menú del Día Rápido</span>
                {guardando && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                    Sincronizando...
                  </span>
                )}
              </h1>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                Activa platos en 1 clic • Sincronizado en vivo con Meseros, Cocina y Carta Web
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fechaSeleccionada !== hoy && (
              <button
                onClick={() => handleSeleccionarFecha(hoy)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 text-xs font-bold transition"
              >
                Ir a Hoy ({hoy})
              </button>
            )}
            <Link
              href="/pedidos"
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 font-semibold"
            >
              Comandas de Meseros
            </Link>
            <Link
              href="/cocina"
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 font-semibold"
            >
              Pantalla Cocina
            </Link>
            <Link
              href="/"
              target="_blank"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-bold transition"
            >
              Ver Carta en Vivo
            </Link>
          </div>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 lg:p-8 space-y-6">
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-2xl p-4 text-sm">
            {error}
          </div>
        )}

        {/* Barra de Fechas y Acciones */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
            <label className="text-sm font-bold text-zinc-300">Fecha:</label>
            <input
              type="date"
              value={fechaSeleccionada}
              onChange={(e) => handleSeleccionarFecha(e.target.value)}
              className="px-3.5 py-2 bg-zinc-950 border border-zinc-700 rounded-xl text-white font-medium text-sm focus:outline-none focus:border-amber-500"
            />
            {fechaSeleccionada === hoy && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                HOY
              </span>
            )}
            {menuActivo && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  menuActivo.activo
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                }`}
              >
                {menuActivo.activo ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {menuActivo.activo ? "Menú Activo" : "Menú Inactivo"}
              </span>
            )}
          </div>

          {menuActivo && (
            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              {/* Precio global rápido */}
              <div className="flex items-center gap-1.5 bg-zinc-950 px-2.5 py-1.5 rounded-xl border border-zinc-800">
                <span className="text-xs text-zinc-400">Precio Menú S/</span>
                <input
                  type="number"
                  step="0.50"
                  min="1"
                  value={precioGlobal}
                  onChange={(e) => setPrecioGlobal(parseFloat(e.target.value) || 10)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAplicarPrecioGlobal();
                    }
                  }}
                  className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-xs px-2 py-1 text-center font-bold"
                />
                <div className="flex items-center gap-1">
                  {[10, 12, 15].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleAplicarPrecioGlobal(preset)}
                      className={`px-1.5 py-1 rounded-md text-[10px] font-black transition cursor-pointer ${
                        Math.abs(precioGlobal - preset) < 0.01
                          ? "bg-amber-500 text-zinc-950"
                          : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
                      }`}
                      title={`Aplicar S/ ${preset} a todo el menú`}
                    >
                      S/{preset}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleAplicarPrecioGlobal()}
                  className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  Aplicar
                </button>
              </div>

              <button
                onClick={handleToggleEstadoMenu}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  menuActivo.activo
                    ? "bg-rose-950/80 text-rose-300 border border-rose-800 hover:bg-rose-900"
                    : "bg-emerald-600 text-white hover:bg-emerald-500"
                }`}
              >
                {menuActivo.activo ? "Desactivar Hoy" : "Activar Hoy"}
              </button>

              <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 px-2.5 py-1.5 rounded-xl border border-zinc-800">
                <span className="text-xs text-zinc-400">Copiar a:</span>
                <input
                  type="date"
                  value={fechaDestino}
                  onChange={(e) => setFechaDestino(e.target.value)}
                  className="bg-zinc-900 border border-zinc-700 rounded-lg text-white text-xs px-2 py-1"
                />
                <button
                  onClick={handleCopiar}
                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-xs rounded-lg flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar
                </button>
              </div>

              <button
                onClick={handleEliminarMenu}
                className="px-3 py-2 rounded-xl text-xs font-bold transition bg-zinc-800 text-rose-300 border border-rose-900/60 hover:bg-rose-950 flex items-center gap-1.5"
                title="Eliminar el menú de esta fecha"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {cargando ? (
          <div className="flex justify-center py-12">
            <div className="w-10 h-10 rounded-full border-4 border-amber-500/20 border-t-amber-500 animate-spin" />
          </div>
        ) : !menuActivo ? (
          <div className="bg-zinc-900 border border-amber-500/30 rounded-3xl p-8 text-center max-w-2xl mx-auto space-y-5 shadow-xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">
                Aún no hay menú configurado para el {fechaSeleccionada}
              </h2>
              <p className="text-xs text-zinc-400 mt-1.5">
                Puedes repetir tu último menú en 1 clic o empezar con la plantilla base de Sabor Chugurano.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {ultimoMenuDisponible && (
                <button
                  type="button"
                  onClick={handleClonarUltimoMenu}
                  disabled={guardando}
                  className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-xs flex items-center gap-2 transition shadow-lg shadow-amber-500/20"
                >
                  <RotateCcw className="w-4 h-4" />
                  Copiar último menú ({ultimoMenuDisponible.fecha})
                </button>
              )}
              <button
                type="button"
                onClick={handleCrearDesdePlantilla}
                disabled={guardando}
                className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-bold text-xs flex items-center gap-2 transition"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                Crear menú desde plantilla base
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna Izquierda: Entradas Incluidas */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Soup className="w-5 h-5 text-amber-500" />
                    <h2 className="text-base font-bold text-white">Entradas de Hoy</h2>
                  </div>
                  <span className="text-[11px] font-bold text-zinc-400">
                    {entradasDetalle.filter((e) => e.disponible).length}/{entradasDetalle.length} disp.
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Aplica para Menú del Día y Platos a la Carta. Toca el estado para marcar si una entrada se agotó.
                </p>

                <form onSubmit={handleAgregarEntrada} className="flex gap-2">
                  <input
                    type="text"
                    value={nuevaEntrada}
                    onChange={(e) => setNuevaEntrada(e.target.value)}
                    placeholder="Ej. Sopa de Casa / Causa"
                    className="flex-1 px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-xs rounded-xl"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </form>

                {/* Sugerencias rápidas en 1 clic */}
                <div className="flex flex-wrap gap-1.5">
                  {ENTRADAS_SUGERIDAS.filter(
                    (sug) => !entradasDetalle.some((e) => e.nombre.toLowerCase() === sug.toLowerCase())
                  ).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => handleAgregarEntradaNombre(sug)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-1 transition"
                    >
                      <Plus className="w-3 h-3 text-amber-400" />
                      {sug}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {entradasDetalle.map((ent, idx) => (
                    <div
                      key={`${ent.nombre}-${idx}`}
                      className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs transition ${
                        ent.disponible
                          ? "bg-zinc-950/80 border-zinc-800"
                          : "bg-rose-950/20 border-rose-500/30 opacity-80"
                      }`}
                    >
                      <span className={`font-semibold truncate ${ent.disponible ? "text-zinc-200" : "text-rose-300 line-through"}`}>
                        🥗 {ent.nombre}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleEntrada(idx)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            ent.disponible
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25"
                              : "bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30"
                          }`}
                        >
                          {ent.disponible ? "Disponible" : "Agotada"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEliminarEntrada(idx)}
                          className="text-zinc-500 hover:text-rose-400 p-1"
                          title="Quitar entrada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tarjeta Informativa */}
              <div className="bg-gradient-to-br from-amber-500/10 via-zinc-900 to-zinc-900 border border-amber-500/20 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-sm mb-2">
                  <Sparkles className="w-4 h-4" />
                  Sincronización Automática
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Al guardar cambios en la fecha de <strong>hoy ({hoy})</strong>, los segundos y entradas se actualizan al instante en las comandas de los meseros, la pantalla de cocina y la carta web.
                </p>
              </div>
            </div>

            {/* Columna Derecha: Catálogo Rápido + Platos del Día */}
            <div className="lg:col-span-8 space-y-6">
              {/* Catálogo Rápido de 1 Clic */}
              {catalogoMenu.length > 0 && (
                <div className="bg-zinc-900 border border-amber-500/25 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <h2 className="text-sm font-bold text-white">
                        Platos Habituales de Menú (Activar / Quitar en 1 clic)
                      </h2>
                    </div>
                    <span className="text-[11px] text-zinc-400">{catalogoMenu.length} en catálogo</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {catalogoMenu.map((catItem) => {
                      const baseTarget = limpiarNombreBase(catItem.name);
                      const activoHoy = menuActivo.platos.some(
                        (p) => p.menu_item_id === catItem.id || limpiarNombreBase(p.nombre) === baseTarget
                      );
                      return (
                        <button
                          key={catItem.id}
                          type="button"
                          onClick={() => handleToggleCatalogoPlato(catItem)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                            activoHoy
                              ? "bg-amber-500 text-zinc-950 border-amber-400 shadow-sm shadow-amber-500/30"
                              : "bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/40 hover:text-white"
                          }`}
                        >
                          {activoHoy ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-amber-400" />}
                          <span>{catItem.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-amber-500" />
                    <h2 className="text-lg font-bold text-white">Platos del Menú ({menuActivo.platos.length})</h2>
                  </div>
                  <div className="text-xs text-zinc-400">
                    Disponibles:{" "}
                    <strong className="text-emerald-400">
                      {menuActivo.platos.filter((p) => p.disponible).length}
                    </strong>
                  </div>
                </div>

                {/* Agregar nuevo segundo */}
                <form onSubmit={handleAgregarPlato} className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 mb-6 space-y-3">
                  <span className="text-xs font-bold text-amber-400 uppercase">Añadir Plato Nuevo del Día</span>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        required
                        value={nuevoNombre}
                        onChange={(e) => setNuevoNombre(e.target.value)}
                        placeholder="Nombre del plato (ej. Ají de Gallina)"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <select
                        value={nuevaCat}
                        onChange={(e) => setNuevaCat(e.target.value as Plato["categoria"])}
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-xs focus:outline-none focus:border-amber-500"
                      >
                        <option value="Segundo">Segundo</option>
                        <option value="Entrada">Entrada</option>
                        <option value="Sopa">Sopa</option>
                        <option value="Postre">Postre</option>
                        <option value="Bebida">Bebida</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="relative">
                        <span className="absolute left-2.5 top-2 text-xs text-zinc-400">S/</span>
                        <input
                          type="number"
                          step="0.50"
                          value={nuevoPrecio}
                          onChange={(e) => setNuevoPrecio(parseFloat(e.target.value) || 10.0)}
                          className="w-full pl-7 pr-2 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-xs"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-xs rounded-lg flex items-center justify-center gap-1 transition"
                      >
                        <Plus className="w-4 h-4" /> Agregar
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={nuevaDesc}
                    onChange={(e) => setNuevaDesc(e.target.value)}
                    placeholder="Descripción breve (opcional)"
                    className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-300 text-xs focus:outline-none focus:border-amber-500"
                  />
                </form>

                {/* Listado de Platos */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {menuActivo.platos.map((plato) => {
                    const estaEditando = editandoPlatoId === plato.id;
                    return (
                      <div
                        key={plato.id}
                        className={`p-4 rounded-xl border transition flex flex-col justify-between gap-3 ${
                          plato.disponible
                            ? "bg-zinc-950/70 border-zinc-800"
                            : "bg-rose-950/20 border-rose-500/30 opacity-75"
                        }`}
                      >
                        {estaEditando ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleGuardarEdicionPlato(plato.id);
                            }}
                            className="space-y-2"
                          >
                            <input
                              type="text"
                              value={editForm.nombre}
                              onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white font-bold"
                            />
                            <div className="flex gap-2">
                              <input
                                type="number"
                                step="0.50"
                                value={editForm.precio}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, precio: parseFloat(e.target.value) || 10 })
                                }
                                className="w-24 px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white"
                              />
                              <input
                                type="text"
                                value={editForm.descripcion}
                                onChange={(e) => setEditForm({ ...editForm, descripcion: e.target.value })}
                                placeholder="Descripción"
                                className="flex-1 px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-zinc-300"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditandoPlatoId(null)}
                                className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-xs flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" /> Cancelar
                              </button>
                              <button
                                type="submit"
                                className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-bold text-xs flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> Guardar
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="flex justify-between items-start gap-2">
                              <div className="min-w-0">
                                <div className={`font-bold text-sm ${plato.disponible ? "text-white" : "text-rose-200 line-through"}`}>
                                  {plato.nombre}
                                </div>
                                {plato.descripcion && (
                                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-2">{plato.descripcion}</p>
                                )}
                              </div>
                              {quickPriceId === plato.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <input
                                    type="number"
                                    step="0.50"
                                    min="0.50"
                                    autoFocus
                                    value={quickPriceVal}
                                    onChange={(e) => setQuickPriceVal(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void handleGuardarPrecioRapido(plato.id);
                                      } else if (e.key === "Escape") {
                                        setQuickPriceId(null);
                                      }
                                    }}
                                    className="w-20 px-2 py-1 bg-zinc-900 border border-amber-400 rounded-lg text-xs font-black text-amber-300 text-center focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleGuardarPrecioRapido(plato.id)}
                                    className="p-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-black cursor-pointer"
                                    title="Guardar precio (Enter)"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickPriceId(plato.id);
                                    setQuickPriceVal(Number(plato.precio).toFixed(2));
                                  }}
                                  title="Clic para cambiar precio rápido"
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 font-bold text-amber-400 text-xs shrink-0 transition cursor-pointer"
                                >
                                  S/ {Number(plato.precio).toFixed(2)}
                                </button>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                              <button
                                type="button"
                                onClick={() => handleTogglePlato(plato.id)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                  plato.disponible
                                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30"
                                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30"
                                }`}
                              >
                                {plato.disponible ? "Disponible" : "Agotado"}
                              </button>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditandoPlatoId(plato.id);
                                    setEditForm({
                                      nombre: plato.nombre,
                                      precio: plato.precio,
                                      descripcion: plato.descripcion || "",
                                    });
                                  }}
                                  className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-lg transition"
                                  title="Editar plato"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEliminarPlato(plato.id)}
                                  className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg transition"
                                  title="Quitar del menú"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
