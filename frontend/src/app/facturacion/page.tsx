"use client";

import { RESTAURANT_ADDRESS, RESTAURANT_NAME } from "@/lib/branding";
import { apiFetch } from "@/lib/api";
import { useCashShifts } from "@/lib/cashShifts";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  ReceiptText,
  FileText,
  Search,
  Printer,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowLeft,
  Building2,
  User,
  AlertCircle,
  Eye,
  Pencil,
  X,
  RefreshCw
} from "lucide-react";
import Logo from "@/components/Logo";
import {
  Cliente,
  COMPROBANTES,
  type TipoComprobante,
  Venta,
  DetalleVenta,
  obtenerClientes,
  crearCliente,
  eliminarCliente,
  obtenerVentas,
  registrarVenta,
  actualizarVenta,
  anularVenta
} from "@/lib/facturacion";
import { consultarDNI, consultarRUC } from "@/lib/reniecRuc";

type TabType = "emitir" | "historial" | "clientes";

type PagoSplit = {
  method: "Efectivo" | "Yape" | "Plin" | "Tarjeta" | "Transferencia";
  amount: string;
};

type TicketData = {
  tipoComprobante: TipoComprobante;
  serie: string;
  numero: string;
  fecha: string;
  clienteNombre: string;
  clienteDocumento: string;
  clienteDireccion?: string;
  metodoPago: string;
  items: DetalleVenta[];
  subtotal: number;
  igv: number;
  total: number;
  pagos?: { method: string; amount: number }[];
  cashGiven?: number;
  change?: number;
};

function TicketComprobante({ data }: { data: TicketData }) {
  return (
    <div className="bg-white text-zinc-900 rounded-2xl p-6 shadow-2xl font-mono text-xs border border-zinc-300 print:rounded-none print:border-0 print:p-0 print:shadow-none print:w-[72mm]">
      <div className="text-center pb-4 border-b border-dashed border-zinc-400">
        <div className="w-20 h-20 mx-auto mb-2 print:w-16 print:h-16">
          <img
            src="/images/logo.png"
            alt=""
            className="w-full h-full object-contain"
          />
        </div>
        <h2 className="font-bold text-base">{RESTAURANT_NAME}</h2>
        <p className="text-[10px] text-zinc-600">{RESTAURANT_ADDRESS}</p>
      </div>

      <div className="py-3 border-b border-dashed border-zinc-400 space-y-1">
        <div className="font-bold text-center text-sm uppercase">
          {COMPROBANTES[data.tipoComprobante].nombre}
        </div>
        <div className="text-center font-bold">
          {data.numero ? `${data.serie} - ${data.numero}` : "Vista previa"}
        </div>
        <div className="pt-2 text-[10px] space-y-0.5 text-zinc-700">
          <div>FECHA: {data.fecha}</div>
          <div>CLIENTE: {data.clienteNombre}</div>
          {data.tipoComprobante !== "simple" && data.clienteDocumento && (
            <div>{data.tipoComprobante === "factura" ? "RUC" : "DNI"}: {data.clienteDocumento}</div>
          )}
          {data.clienteDireccion && <div>DIR: {data.clienteDireccion}</div>}
          <div>FORMA PAGO: {data.metodoPago}</div>
          {data.pagos && data.pagos.length > 1 && (
            <div className="pl-2 text-[9px] text-zinc-600 space-y-0.5">
              {data.pagos.map((p, i) => (
                <div key={i} className="flex justify-between">
                  <span>- {p.method}:</span>
                  <span>S/ {p.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
          {data.cashGiven !== undefined && (
            <>
              <div>EFECTIVO RECIBIDO: S/ {data.cashGiven.toFixed(2)}</div>
              <div>VUELTO: S/ {(data.change || 0).toFixed(2)}</div>
            </>
          )}
        </div>
      </div>

      <div className="py-3 border-b border-dashed border-zinc-400">
        <table className="w-full text-[10px]">
          <thead>
            <tr className="border-b border-zinc-300 text-left font-bold">
              <th className="pb-1">CANT</th>
              <th className="pb-1">DESCRIPCIÓN</th>
              <th className="pb-1 text-right">P.U.</th>
              <th className="pb-1 text-right">TOTAL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {data.items.map((it, idx) => (
              <tr key={idx}>
                <td className="py-1 align-top">{it.cantidad}</td>
                <td className="py-1 pr-1">{it.nombre}</td>
                <td className="py-1 text-right">S/ {it.precio_unitario.toFixed(2)}</td>
                <td className="py-1 text-right font-semibold">S/ {it.subtotal.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="py-3 border-b border-dashed border-zinc-400 text-[11px] space-y-1">
        {data.tipoComprobante !== "simple" && (
          <>
            <div className="flex justify-between">
              <span>OP. GRAVADA:</span>
              <span>S/ {data.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>I.G.V. (18%):</span>
              <span>S/ {data.igv.toFixed(2)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between font-bold text-sm pt-1 border-t border-zinc-300">
          <span>IMPORTE TOTAL:</span>
          <span>S/ {data.total.toFixed(2)}</span>
        </div>
      </div>

      <div className="pt-4 text-center space-y-1 text-[9px] text-zinc-500">
        <p>Registro interno de venta</p>
        <p className="font-bold text-zinc-800">¡Gracias por su preferencia!</p>
      </div>
    </div>
  );
}

export default function FacturacionPage() {
  const cashShifts = useCashShifts();
  const activeShift = cashShifts.data?.active;
  const [savingSale, setSavingSale] = useState(false);
  const saleRequest = useRef("");
  const [tab, setTab] = useState<TabType>("emitir");
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [menuItems, setMenuItems] = useState<{ id: number; name: string; price: number }[]>([]);

  // Estados para nuevo comprobante
  const [tipoComprobante, setTipoComprobante] = useState<TipoComprobante>("simple");
  const comprobante = COMPROBANTES[tipoComprobante];
  const esSimple = tipoComprobante === "simple";
  const serie = comprobante.serie;
  const [documentoNumero, setDocumentoNumero] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [clienteDireccion, setClienteDireccion] = useState("");
  const [clienteTelefono, setClienteTelefono] = useState("");
  const [consultandoDoc, setConsultandoDoc] = useState(false);
  const [errorDoc, setErrorDoc] = useState<string | null>(null);

  // Items del comprobante en emisión
  const [items, setItems] = useState<DetalleVenta[]>([]);

  // Pago simple o híbrido (varios métodos con montos)
  const [pagos, setPagos] = useState<PagoSplit[]>([{ method: "Efectivo", amount: "" }]);
  const [cashGiven, setCashGiven] = useState<string>("");

  // Estado para visualización / impresión
  const [comprobanteSeleccionado, setComprobanteSeleccionado] = useState<Venta | null>(null);

  // Estado para edición de los datos del comprobante
  const [editando, setEditando] = useState<Venta | null>(null);
  const [editForm, setEditForm] = useState({
    cliente_nombre: "",
    cliente_documento: "",
    direccion: "",
    metodo_pago: "Efectivo" as Venta["metodo_pago"],
  });

  // Estado para nuevo cliente manual
  const [nuevoCliente, setNuevoCliente] = useState<{
    nombre: string;
    dni: string;
    ruc: string;
    direccion: string;
    telefono: string;
  }>({ nombre: "", dni: "", ruc: "", direccion: "", telefono: "" });

  useEffect(() => {
    let cancelado = false;

    obtenerClientes()
      .then((lista) => {
        if (!cancelado) setClientes(lista);
      })
      .catch(() => { });

    obtenerVentas()
      .then((lista) => {
        if (!cancelado) setVentas(lista);
      })
      .catch(() => { });

    // Cargar platos desde backend
    apiFetch("/menu")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (cancelado) return;
        if (Array.isArray(data)) {
          setMenuItems(data.filter((dish) => dish.is_available && dish.price > 0).map(({ id, name, price }) => ({ id, name, price })));
        }
      })
      .catch(() => { if (!cancelado) setMenuItems([]); });

    return () => {
      cancelado = true;
    };
  }, []);

  // Consulta automática DNI o RUC
  const handleConsultarDocumento = async () => {
    if (esSimple) return;
    setErrorDoc(null);
    const doc = documentoNumero.trim();
    if (!doc) {
      setErrorDoc("Ingrese un número de documento");
      return;
    }

    setConsultandoDoc(true);
    try {
      if (tipoComprobante === "boleta") {
        if (doc.length !== 8) {
          throw new Error("El DNI debe tener 8 dígitos");
        }
        const data = await consultarDNI(doc);
        setClienteNombre(data.nombreCompleto);
      } else {
        if (doc.length !== 11) {
          throw new Error("El RUC debe tener 11 dígitos");
        }
        const data = await consultarRUC(doc);
        setClienteNombre(data.razonSocial);
        if (data.direccion) {
          setClienteDireccion(data.direccion);
        }
      }
    } catch (err) {
      setErrorDoc(err instanceof Error && err.message ? err.message : "Error al consultar documento");
    } finally {
      setConsultandoDoc(false);
    }
  };

  // Cálculos de items
  const handleItemChange = <Field extends keyof DetalleVenta>(index: number, field: Field, val: DetalleVenta[Field]) => {
    const next = [...items];
    const it = { ...next[index], [field]: val };
    if (field === "cantidad" || field === "precio_unitario") {
      it.subtotal = Number((it.cantidad * it.precio_unitario).toFixed(2));
    }
    next[index] = it;
    setItems(next);
  };

  const handleAddItem = (platoId?: number) => {
    let plato = menuItems.find((p) => p.id === platoId);
    if (!plato && menuItems.length > 0) {
      plato = menuItems[0];
    }
    const nombre = plato?.name ?? "";
    const precio = plato?.price ?? 0;

    setItems([
      ...items,
      {
        producto_id: plato ? plato.id : Date.now(),
        nombre,
        cantidad: 1,
        precio_unitario: precio,
        subtotal: precio,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const totalCalculado = items.reduce((acc, it) => acc + (it.subtotal || 0), 0);
  const subtotalCalculado = Number((totalCalculado / 1.18).toFixed(2));
  const igvCalculado = Number((totalCalculado - subtotalCalculado).toFixed(2));

  // Totales del pago (simple o híbrido)
  const pagosIngresados = pagos
    .map((p) => ({ method: p.method, amount: Math.max(0, Number(p.amount) || 0) }))
    .filter((p) => p.amount > 0);
  const otrosPagos = pagosIngresados
    .filter((p) => p.method !== "Efectivo")
    .reduce((acc, p) => acc + p.amount, 0);
  let efectivoPendiente = Math.max(0, totalCalculado - otrosPagos);
  const pagosValidos = pagosIngresados.map((p) => {
    if (p.method !== "Efectivo") return p;
    const amount = Math.min(p.amount, efectivoPendiente);
    efectivoPendiente = Math.max(0, efectivoPendiente - amount);
    return { ...p, amount };
  }).filter((p) => p.amount > 0);
  const totalPagado = pagosValidos.reduce((acc, p) => acc + p.amount, 0);
  const falta = Math.max(0, totalCalculado - totalPagado);
  const excede = Math.max(0, totalPagado - totalCalculado);
  const efectivoAplicado = pagosValidos
    .filter((p) => p.method === "Efectivo")
    .reduce((acc, p) => acc + p.amount, 0);
  const parsedCash = parseFloat(cashGiven) || 0;
  const vuelto = Math.max(0, parsedCash - efectivoAplicado);
  const metodosResumen = Array.from(new Set(pagosValidos.map((p) => p.method))).join(" + ");
  const metodoPagoVenta: Venta["metodo_pago"] =
    pagosValidos.length > 1 ? "Mixto" : (pagosValidos[0]?.method || "Efectivo");

  const updatePago = (index: number, patch: Partial<PagoSplit>) => {
    setPagos((prev) =>
      prev.map((p, i) => {
        if (i !== index) return p;
        const next = { ...p, ...patch };
        if (next.method === "Efectivo" && (patch.amount !== undefined || patch.method !== undefined)) {
          setCashGiven(patch.amount !== undefined ? patch.amount || "" : next.amount || "");
        }
        return next;
      })
    );
  };

  const agregarPago = () => {
    const restante = Math.max(0, totalCalculado - totalPagado);
    setPagos((prev) => [
      ...prev,
      { method: prev.some((p) => p.method === "Yape") ? "Tarjeta" : "Yape", amount: restante > 0 ? restante.toFixed(2) : "" },
    ]);
  };

  const quitarPago = (index: number) => {
    setPagos((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const completarPago = () => {
    if (falta <= 0) return;
    const target = pagos.length - 1;
    const nuevo = ((Number(pagos[target]?.amount) || 0) + falta).toFixed(2);
    setPagos((prev) => prev.map((p, i) => (i === target ? { ...p, amount: nuevo } : p)));
    if (pagos[target]?.method === "Efectivo") setCashGiven(nuevo);
  };

  // Emitir comprobante
  const handleEmitir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSale || !activeShift || cashShifts.error) return;
    if (items.length === 0 || items.some((item) => !item.nombre.trim() || item.precio_unitario <= 0)) {
      alert("Agrega al menos un consumo con nombre y precio válido");
      return;
    }
    if (tipoComprobante === "factura" && !clienteNombre.trim()) {
      alert("Ingrese la razón social del cliente para la factura");
      return;
    }
    const documento = esSimple ? "" : documentoNumero.trim();
    if (tipoComprobante === "factura" ? !/^\d{11}$/.test(documento) : documento !== "" && !/^\d{8}$/.test(documento)) {
      alert(tipoComprobante === "factura" ? "Ingresa el RUC de 11 dígitos del cliente" : "El DNI debe tener 8 dígitos");
      return;
    }
    if (pagosValidos.length === 0) {
      alert("Ingresa al menos un monto de pago");
      return;
    }
    if (Math.round(totalPagado * 100) !== Math.round(totalCalculado * 100)) {
      alert(
        `Los montos deben sumar S/ ${totalCalculado.toFixed(2)}. ` +
        (falta > 0.009 ? `Falta S/ ${falta.toFixed(2)}` : `Excede S/ ${excede.toFixed(2)}`)
      );
      return;
    }
    if (efectivoAplicado > 0 && parsedCash < efectivoAplicado) {
      alert("El efectivo recibido es menor al monto aplicado en efectivo");
      return;
    }

    const correlativo = esSimple ? "" : String(ventas.length + 46).padStart(6, "0");
    const nuevaVenta: Venta = {
      id: 0,
      tipo: tipoComprobante,
      serie,
      numero: correlativo,
      cliente_id: 0,
      cliente_nombre: esSimple ? "CLIENTES VARIOS" : clienteNombre.trim() || "CLIENTES VARIOS",
      cliente_documento: esSimple ? "" : documento || "00000000",
      direccion: esSimple ? undefined : clienteDireccion.trim() || undefined,
      productos: items,
      subtotal: subtotalCalculado,
      igv: igvCalculado,
      total: totalCalculado,
      metodo_pago: metodoPagoVenta,
      fecha: new Date().toISOString().slice(0, 10),
      estado: "Emitida",
    };

    setSavingSale(true);
    try {
      saleRequest.current ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
      const guardada = await registrarVenta(nuevaVenta, { shiftId: activeShift.id, payments: pagosValidos, requestId: saleRequest.current });
      saleRequest.current = "";

      // Guardar también como cliente si trae documento
      if (!esSimple && documento) {
        try {
          await crearCliente({
            nombre: clienteNombre.trim(),
            dni: tipoComprobante === "boleta" ? documentoNumero.trim() : undefined,
            ruc: tipoComprobante === "factura" ? documentoNumero.trim() : undefined,
            direccion: clienteDireccion.trim() || undefined,
            telefono: clienteTelefono.trim() || undefined,
          });
        } catch {
          // No bloquear la emisión si el cliente ya existía
        }
      }

      setVentas((current) => [guardada, ...current.filter((venta) => venta.id !== guardada.id)]);
      void obtenerClientes().then(setClientes).catch(() => {});
      setComprobanteSeleccionado(guardada);
      // Limpiar formulario
      setDocumentoNumero("");
      setClienteNombre("");
      setClienteDireccion("");
      setClienteTelefono("");
      setItems([]);
      setPagos([{ method: "Efectivo", amount: "" }]);
      setCashGiven("");
      setTab("historial");
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo emitir el comprobante");
    } finally {
      setSavingSale(false);
      void cashShifts.refresh();
    }
  };

  // Crear cliente desde pestaña clientes
  const handleCrearCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoCliente.nombre.trim()) return;

    try {
      await crearCliente({
        nombre: nuevoCliente.nombre.trim(),
        dni: nuevoCliente.dni.trim() || undefined,
        ruc: nuevoCliente.ruc.trim() || undefined,
        direccion: nuevoCliente.direccion.trim() || undefined,
        telefono: nuevoCliente.telefono.trim() || undefined,
      });
      setClientes(await obtenerClientes());
      setNuevoCliente({ nombre: "", dni: "", ruc: "", direccion: "", telefono: "" });
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo guardar el cliente");
    }
  };

  const handleEliminarCliente = async (id: number) => {
    if (!confirm("¿Seguro que desea eliminar este cliente?")) return;
    try {
      await eliminarCliente(id);
      setClientes(await obtenerClientes());
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo eliminar el cliente");
    }
  };

  const handleAnularVenta = async (id: number) => {
    if (!confirm("¿Desea anular este registro de venta? Los cobros registrados permanecen en el historial de caja.")) return;
    try {
      await anularVenta(id);
      setVentas(await obtenerVentas());
      if (comprobanteSeleccionado?.id === id) {
        setComprobanteSeleccionado({ ...comprobanteSeleccionado, estado: "Anulada" });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo anular el comprobante");
    }
  };

  const ticketFormulario: TicketData = {
    tipoComprobante,
    serie,
    numero: esSimple ? "" : String(ventas.length + 46).padStart(6, "0"),
    fecha: `${new Date().toLocaleDateString("es-PE")} ${new Date().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`,
    clienteNombre: esSimple ? "CLIENTES VARIOS" : clienteNombre || "CLIENTES VARIOS",
    clienteDocumento: esSimple ? "" : documentoNumero,
    clienteDireccion: esSimple ? undefined : clienteDireccion || undefined,
    metodoPago: metodosResumen || "Efectivo",
    items,
    subtotal: subtotalCalculado,
    igv: igvCalculado,
    total: totalCalculado,
    pagos: pagosValidos,
    cashGiven: efectivoAplicado > 0 ? parsedCash : undefined,
    change: efectivoAplicado > 0 ? vuelto : undefined,
  };

  const ticketSeleccionado: TicketData | null = comprobanteSeleccionado
    ? {
      tipoComprobante: comprobanteSeleccionado.tipo,
      serie: comprobanteSeleccionado.serie,
      numero: comprobanteSeleccionado.numero,
      fecha: comprobanteSeleccionado.fecha,
      clienteNombre: comprobanteSeleccionado.cliente_nombre,
      clienteDocumento: comprobanteSeleccionado.cliente_documento,
      clienteDireccion: comprobanteSeleccionado.direccion || undefined,
      metodoPago: comprobanteSeleccionado.metodo_pago,
      items: comprobanteSeleccionado.productos,
      subtotal: comprobanteSeleccionado.subtotal,
      igv: comprobanteSeleccionado.igv,
      total: comprobanteSeleccionado.total,
    }
    : null;

  const ticketParaImprimir = tab === "historial" ? ticketSeleccionado : tab === "emitir" && !esSimple ? ticketFormulario : null;

  const abrirEdicion = (venta: Venta) => {
    setEditando(venta);
    setEditForm({
      cliente_nombre: venta.cliente_nombre,
      cliente_documento: venta.cliente_documento,
      direccion: venta.direccion || "",
      metodo_pago: venta.metodo_pago,
    });
  };

  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    try {
      await actualizarVenta(editando.id, editForm);
      const lista = await obtenerVentas();
      setVentas(lista);
      setComprobanteSeleccionado(lista.find((v) => v.id === editando.id) || null);
      setEditando(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo actualizar el comprobante");
    }
  };

  return (
    <div className="panel-motion min-h-screen bg-zinc-950 print:bg-white text-foreground flex flex-col">
      {/* Barra Superior */}
      <header className="panel-toolbar print:hidden border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-40 px-4 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard" className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="hidden sm:block shrink-0"><Logo size="sm" /></div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <ReceiptText className="w-5 h-5 text-brand-500 shrink-0" />
                <span className="min-w-0 truncate">Facturación · Registro interno de ventas</span>
              </h1>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">Emisión de Boletas, Facturas y Control de Clientes</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/caja"
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 font-semibold"
            >
              Terminal Caja
            </Link>
            <Link
              href="/pedidos"
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 font-semibold"
            >
              Comandas
            </Link>
            {tab !== "clientes" && !(tab === "emitir" && esSimple) && (
              <button
                onClick={() => {
                  if (tab === "historial" && !comprobanteSeleccionado) {
                    alert("Selecciona un comprobante con el ícono del ojo para imprimirlo");
                    return;
                  }
                  window.print();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 text-xs font-bold transition"
              >
                <Printer className="w-4 h-4" />
                Imprimir
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="print:hidden border-b border-zinc-800 bg-zinc-900/40">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 flex gap-2 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => setTab("emitir")}
            className={`shrink-0 whitespace-nowrap py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition ${tab === "emitir"
              ? "border-brand-500 text-brand-400 bg-brand-500/10"
              : "border-transparent text-zinc-400 hover:text-white"
              }`}
          >
            <FileText className="w-4 h-4" />
            Emitir Boleta / Factura
          </button>
          <button
            onClick={() => setTab("historial")}
            className={`shrink-0 whitespace-nowrap py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition ${tab === "historial"
              ? "border-brand-500 text-brand-400 bg-brand-500/10"
              : "border-transparent text-zinc-400 hover:text-white"
              }`}
          >
            <ReceiptText className="w-4 h-4" />
            Historial de Comprobantes ({ventas.length})
          </button>
          <button
            onClick={() => setTab("clientes")}
            className={`shrink-0 whitespace-nowrap py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition ${tab === "clientes"
              ? "border-brand-500 text-brand-400 bg-brand-500/10"
              : "border-transparent text-zinc-400 hover:text-white"
              }`}
          >
            <User className="w-4 h-4" />
            Directorio Clientes ({clientes.length})
          </button>
        </div>
      </div>

      {/* Contenido Principal */}
      <main className="print:hidden flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 lg:p-8">
        {/* PESTAÑA 1: EMITIR COMPROBANTE */}
        {tab === "emitir" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-500/25 bg-zinc-900 p-3 text-sm lg:col-span-12">
              {cashShifts.error ? "No se pudo comprobar el turno de caja." : activeShift ? `Caja abierta · Turno #${activeShift.id}` : cashShifts.data ? "Abre caja para registrar una venta." : "Consultando el turno de caja…"}
              <Link className="font-semibold text-brand-300 underline" href="/caja">Ir a Caja</Link>
            </div>
            {/* Formulario */}
            <div className="lg:col-span-7 bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl">
              <form onSubmit={handleEmitir} className="space-y-6">
                {/* Tipo de Comprobante */}
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-2">
                    Tipo de Comprobante
                  </label>
                  <div role="group" aria-label="Tipo de comprobante" className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                    {([
                      ["simple", "Boleta simple", ReceiptText],
                      ["boleta", "Boleta con DNI", User],
                      ["factura", "Factura con RUC", Building2],
                    ] as const).map(([type, label, Icon]) => (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={tipoComprobante === type}
                        onClick={() => { setTipoComprobante(type); setErrorDoc(null); }}
                        className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-sm transition ${tipoComprobante === type
                          ? "bg-brand-500 text-zinc-950 border-brand-400 shadow-md"
                          : "bg-zinc-800/80 border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                          }`}
                      >
                        <Icon aria-hidden="true" className="size-4 shrink-0" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Datos del Cliente y Consulta RENIEC/SUNAT */}
                {esSimple ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 text-sm">
                    <span className="font-semibold text-white">Clientes varios</span>
                    <span className="text-xs text-zinc-400">Serie {serie}</span>
                  </div>
                ) : (
                <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-800/80 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-400 uppercase">
                      Datos del Receptor ({tipoComprobante === "boleta" ? "Persona Natural" : "Empresa / RUC"})
                    </span>
                    <span className="text-xs text-zinc-400">Serie: {serie}</span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 min-w-0">
                      <label className="text-xs text-zinc-400 block mb-1">
                        {tipoComprobante === "boleta" ? "DNI (8 dígitos)" : "RUC (11 dígitos)"}
                      </label>
                      <input
                        type="text"
                        value={documentoNumero}
                        onChange={(e) => setDocumentoNumero(e.target.value.replace(/\D/g, ""))}
                        placeholder={tipoComprobante === "boleta" ? "Ej. 47589632" : "Ej. 20601234567"}
                        maxLength={tipoComprobante === "boleta" ? 8 : 11}
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white font-mono focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={handleConsultarDocumento}
                        disabled={consultandoDoc}
                        className="w-full sm:w-auto px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 h-[42px] transition disabled:opacity-50"
                      >
                        {consultandoDoc ? (
                          <RefreshCw className="w-4 h-4 animate-spin text-brand-400" />
                        ) : (
                          <Search className="w-4 h-4 text-brand-400" />
                        )}
                        Consultar {tipoComprobante === "boleta" ? "RENIEC" : "SUNAT"}
                      </button>
                    </div>
                  </div>

                  {errorDoc && (
                    <p className="text-xs text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errorDoc}
                    </p>
                  )}

                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">
                      {tipoComprobante === "boleta" ? "Nombres y Apellidos" : "Razón Social"} *
                    </label>
                    <input
                      type="text"
                      required
                      value={clienteNombre}
                      onChange={(e) => setClienteNombre(e.target.value)}
                      placeholder="Ingrese o consulte nombre del cliente"
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Dirección Fiscal / Entrega</label>
                      <input
                        type="text"
                        value={clienteDireccion}
                        onChange={(e) => setClienteDireccion(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Teléfono / WhatsApp</label>
                      <input
                        type="text"
                        value={clienteTelefono}
                        onChange={(e) => setClienteTelefono(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                </div>
                )}

                {/* Detalle de Productos / Platos */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                      Detalle de Consumos / Platos
                    </label>
                    <button
                      type="button"
                      onClick={() => handleAddItem()}
                      className="text-xs font-bold text-brand-400 hover:text-brand-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir Línea
                    </button>
                  </div>

                  <div className="space-y-2">
                    {items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 bg-zinc-950/70 border border-zinc-800 rounded-xl"
                      >
                        <div className="flex-1 min-w-[160px]">
                          <input
                            type="text"
                            value={item.nombre}
                            onChange={(e) => handleItemChange(idx, "nombre", e.target.value)}
                            placeholder="Descripción del plato o bebida"
                            className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm"
                            required
                          />
                        </div>
                        <div className="w-20">
                          <input
                            type="number"
                            min="1"
                            value={item.cantidad}
                            onChange={(e) => handleItemChange(idx, "cantidad", parseInt(e.target.value) || 1)}
                            className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm text-center"
                            placeholder="Cant."
                          />
                        </div>
                        <div className="w-28">
                          <div className="relative">
                            <span className="absolute left-2.5 top-1.5 text-xs text-zinc-400">S/</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.precio_unitario}
                              onChange={(e) => handleItemChange(idx, "precio_unitario", parseFloat(e.target.value) || 0)}
                              className="w-full pl-7 pr-2 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm"
                            />
                          </div>
                        </div>
                        <div className="w-24 text-right font-bold text-brand-400 text-sm">
                          S/ {item.subtotal?.toFixed(2)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Acceso rápido a platos del restaurante */}
                  <div className="mt-3">
                    <span className="text-[11px] text-zinc-400 block mb-1">Platos rápidos del restaurante:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {menuItems.slice(0, 6).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleAddItem(m.id)}
                          className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 border border-zinc-700"
                        >
                          + {m.name} (S/ {m.price.toFixed(2)})
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Formas de Pago (simple o híbrido) y Totales */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-zinc-800">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                        Formas de Pago
                      </label>
                      <button
                        type="button"
                        onClick={agregarPago}
                        className="text-xs font-bold text-brand-400 hover:text-brand-300 flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Agregar método
                      </button>
                    </div>

                    <div className="space-y-2">
                      {pagos.map((p, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <select
                            value={p.method}
                            onChange={(e) => updatePago(idx, { method: e.target.value as PagoSplit["method"] })}
                            className="flex-1 min-w-0 px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white text-sm"
                          >
                            <option value="Efectivo">Efectivo</option>
                            <option value="Yape">Yape</option>
                            <option value="Plin">Plin</option>
                            <option value="Tarjeta">Tarjeta POS</option>
                            <option value="Transferencia">Transferencia</option>
                          </select>
                          <div className="relative w-32 shrink-0">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-sm">S/</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={p.amount}
                              onChange={(e) => updatePago(idx, { amount: e.target.value })}
                              placeholder="0.00"
                              className="w-full px-3 py-2 pl-9 bg-zinc-900 border border-zinc-700 rounded-lg text-white font-bold text-sm"
                            />
                          </div>
                          {pagos.length > 1 && (
                            <button
                              type="button"
                              onClick={() => quitarPago(idx)}
                              className="p-2 text-rose-400 hover:bg-rose-500/10 rounded-lg shrink-0"
                              title="Quitar método"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span className="text-zinc-400">Pagado: S/ {totalPagado.toFixed(2)}</span>
                      <div className="flex items-center gap-2">
                        {falta > 0.009 && (
                          <button
                            type="button"
                            onClick={completarPago}
                            className="px-2.5 py-1 rounded-lg bg-brand-500/10 text-brand-400 border border-brand-500/30 hover:bg-brand-500/20 transition-colors"
                          >
                            Completar
                          </button>
                        )}
                        <span className={falta > 0.009 ? "text-amber-400" : excede > 0.009 ? "text-rose-400" : "text-emerald-400"}>
                          {falta > 0.009
                            ? `Falta: S/ ${falta.toFixed(2)}`
                            : excede > 0.009
                              ? `Excede: S/ ${excede.toFixed(2)}`
                              : "Completo"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-1.5 text-sm">
                    <div className="flex justify-between text-zinc-400">
                      <span>Op. Gravada:</span>
                      <span>S/ {subtotalCalculado.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>I.G.V. (18%):</span>
                      <span>S/ {igvCalculado.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-white text-base pt-2 border-t border-zinc-800">
                      <span className="text-brand-400">TOTAL:</span>
                      <span className="text-brand-400">S/ {totalCalculado.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Si hay efectivo: calculadora de vuelto */}
                  {efectivoAplicado > 0 && (
                    <div className="md:col-span-2 bg-zinc-950/80 rounded-2xl p-4 border border-zinc-800 space-y-4">
                      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                        <div className="w-full sm:w-1/2">
                          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Efectivo Recibido del Cliente</label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold">S/</span>
                            <input
                              type="number"
                              step="0.01"
                              value={cashGiven}
                              onChange={(e) => setCashGiven(e.target.value)}
                              className="w-full px-3 py-2.5 pl-10 bg-zinc-900 border border-zinc-700 rounded-xl font-bold text-white focus:outline-none focus:border-brand-500"
                            />
                          </div>
                        </div>
                        <div className="w-full sm:w-1/2 bg-zinc-900 p-3.5 rounded-xl border border-zinc-800 text-right">
                          <div className="text-xs text-zinc-400">{parsedCash < efectivoAplicado ? "Falta efectivo" : "Vuelto a Entregar"}</div>
                          <div className={`text-2xl font-black ${parsedCash >= efectivoAplicado ? "text-emerald-400" : "text-red-400"}`}>
                            S/ {(parsedCash < efectivoAplicado ? efectivoAplicado - parsedCash : vuelto).toFixed(2)}
                          </div>
                          <div className="mt-1 text-xs text-zinc-400">Aplicado a la venta: S/ {efectivoAplicado.toFixed(2)}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800 text-xs font-bold">
                        <span className="text-zinc-500 self-center mr-1">Rápido:</span>
                        {Array.from(new Set([efectivoAplicado, 20, 50, 100, 200])).map((val, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setCashGiven(val.toString())}
                            className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg border border-zinc-700 transition-colors"
                          >
                            {Math.abs(val - efectivoAplicado) < 0.001 ? "Exacto" : `S/ ${val}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Botón Emitir */}
                <button
                  type="submit"
                  disabled={!activeShift || Boolean(cashShifts.error) || savingSale}
                  className="w-full py-3.5 bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-400 hover:to-brand-500 text-zinc-950 font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {savingSale ? "Guardando…" : `Registrar ${comprobante.nombre.toLowerCase()}`}
                </button>
              </form>
            </div>

            {/* Vista Previa del Ticket / Factura */}
            <div className="lg:col-span-5">
              <TicketComprobante data={ticketFormulario} />
            </div>
          </div>
        )}

        {/* PESTAÑA 2: HISTORIAL DE COMPROBANTES */}
        {tab === "historial" && (
          <div className="space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-white">Comprobantes Emitidos</h2>
                  <p className="text-xs text-zinc-400">Comprobantes internos registrados</p>
                </div>
                <button
                  onClick={() => setTab("emitir")}
                  className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-zinc-950 rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Nuevo Comprobante
                </button>
              </div>

              <div className="table-scroll">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-zinc-950/70 text-zinc-400 text-xs uppercase border-b border-zinc-800">
                    <tr>
                      <th className="py-3 px-4">Comprobante</th>
                      <th className="py-3 px-4">Fecha</th>
                      <th className="py-3 px-4">Cliente</th>
                      <th className="py-3 px-4">Documento</th>
                      <th className="py-3 px-4">Método</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-center">Estado</th>
                      <th className="py-3 px-4 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {ventas.map((v) => (
                      <tr key={v.id} className="hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-brand-400">
                          {v.serie}-{v.numero}
                          <span className="block text-[10px] text-zinc-400 font-normal uppercase">{COMPROBANTES[v.tipo].nombre}</span>
                        </td>
                        <td className="py-3 px-4 text-zinc-300 text-xs">{v.fecha}</td>
                        <td className="py-3 px-4 font-medium text-white">{v.cliente_nombre}</td>
                        <td className="py-3 px-4 font-mono text-xs text-zinc-400">{v.cliente_documento}</td>
                        <td className="py-3 px-4 text-xs text-zinc-300">{v.metodo_pago}</td>
                        <td className="py-3 px-4 text-right font-bold text-white">S/ {v.total?.toFixed(2)}</td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.estado === "Emitida"
                              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                              : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                              }`}
                          >
                            {v.estado}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setComprobanteSeleccionado(v)}
                              title="Ver detalle"
                              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {v.estado === "Emitida" && v.tipo !== "simple" && (
                              <button
                                onClick={() => abrirEdicion(v)}
                                title="Editar datos del comprobante"
                                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-brand-400"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {v.estado === "Emitida" && (
                              <button
                                onClick={() => handleAnularVenta(v.id)}
                                title="Anular comprobante"
                                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-950 text-rose-400"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal de detalle del comprobante seleccionado */}
            {comprobanteSeleccionado && ticketSeleccionado && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
                <div className="mx-auto my-8 w-full max-w-sm space-y-3">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => window.print()}
                      className="px-3 py-1.5 bg-brand-500 text-zinc-950 font-bold rounded-lg text-xs flex items-center gap-1.5"
                    >
                      <Printer className="w-4 h-4" /> Imprimir
                    </button>
                    {comprobanteSeleccionado.estado === "Emitida" && (
                      <button
                        onClick={() => abrirEdicion(comprobanteSeleccionado)}
                        className="px-3 py-1.5 bg-zinc-800 text-brand-400 font-bold rounded-lg text-xs flex items-center gap-1.5"
                      >
                        <Pencil className="w-4 h-4" /> Editar
                      </button>
                    )}
                    <button
                      onClick={() => setComprobanteSeleccionado(null)}
                      className="p-1.5 bg-zinc-800 text-zinc-300 rounded-lg"
                      title="Cerrar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <TicketComprobante data={ticketSeleccionado} />
                </div>
              </div>
            )}

            {/* Modal de edición de datos del comprobante */}
            {editando && (
              <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleGuardarEdicion}
                  className="w-full max-w-md space-y-4 rounded-2xl border border-brand-500/30 bg-zinc-900 p-6 shadow-2xl"
                >
                  <h3 className="text-lg font-bold text-brand-400 flex items-center gap-2">
                    <Pencil className="w-5 h-5" />
                    Editar comprobante {editando.serie}-{editando.numero}
                  </h3>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-zinc-400">Cliente</label>
                    <input
                      type="text"
                      required
                      value={editForm.cliente_nombre}
                      onChange={(e) => setEditForm({ ...editForm, cliente_nombre: e.target.value })}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-zinc-400">Documento</label>
                    <input
                      type="text"
                      required
                      value={editForm.cliente_documento}
                      onChange={(e) => setEditForm({ ...editForm, cliente_documento: e.target.value.replace(/\D/g, "") })}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-zinc-400">Dirección</label>
                    <input
                      type="text"
                      value={editForm.direccion}
                      onChange={(e) => setEditForm({ ...editForm, direccion: e.target.value })}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-zinc-400">Método de pago</label>
                    <select
                      value={editForm.metodo_pago}
                      disabled={editando.cash_recorded}
                      onChange={(e) => setEditForm({ ...editForm, metodo_pago: e.target.value as Venta["metodo_pago"] })}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Yape">Yape</option>
                      <option value="Plin">Plin</option>
                      <option value="Tarjeta">Tarjeta de Débito / Crédito</option>
                      <option value="Transferencia">Transferencia Bancaria</option>
                      <option value="Mixto">Mixto (varios métodos)</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditando(null)}
                      className="px-4 py-2 rounded-lg text-zinc-400 hover:text-white text-xs font-bold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-zinc-950 rounded-lg text-xs font-bold"
                    >
                      Guardar cambios
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 3: DIRECTORIO DE CLIENTES */}
        {tab === "clientes" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Formulario nuevo cliente */}
            <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl">
              <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
                <User className="w-5 h-5 text-brand-500" />
                Registrar Cliente
              </h2>
              <p className="text-xs text-zinc-400 mb-6">Guarde clientes frecuentes para agilizar la facturación</p>

              <form onSubmit={handleCrearCliente} className="space-y-4">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Nombre Completo o Razón Social *</label>
                  <input
                    type="text"
                    required
                    value={nuevoCliente.nombre}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, nombre: e.target.value })}
                    placeholder="Ej. Juan Pérez / Empresa SAC"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">DNI</label>
                    <input
                      type="text"
                      maxLength={8}
                      value={nuevoCliente.dni}
                      onChange={(e) => setNuevoCliente({ ...nuevoCliente, dni: e.target.value.replace(/\D/g, "") })}
                      placeholder="8 dígitos"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg text-white text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">RUC</label>
                    <input
                      type="text"
                      maxLength={11}
                      value={nuevoCliente.ruc}
                      onChange={(e) => setNuevoCliente({ ...nuevoCliente, ruc: e.target.value.replace(/\D/g, "") })}
                      placeholder="11 dígitos"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg text-white text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Dirección</label>
                  <input
                    type="text"
                    value={nuevoCliente.direccion}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, direccion: e.target.value })}
                    placeholder="Av. / Jr. / Calle"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={nuevoCliente.telefono}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, telefono: e.target.value })}
                    placeholder="999-999-999"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 bg-brand-500 hover:bg-brand-600 text-zinc-950 font-bold rounded-xl text-sm transition"
                >
                  Guardar Cliente
                </button>
              </form>
            </div>

            {/* Listado de clientes */}
            <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl">
              <h2 className="text-lg font-bold text-white mb-4">Directorio de Clientes Guardados</h2>
              <div className="space-y-3">
                {clientes.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 bg-zinc-950/70 border border-zinc-800 rounded-xl flex items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-bold text-white text-sm truncate">{c.nombre}</div>
                      <div className="text-xs text-zinc-400 flex flex-wrap gap-x-4">
                        {c.dni && <span>DNI: <strong className="text-zinc-300 font-mono">{c.dni}</strong></span>}
                        {c.ruc && <span>RUC: <strong className="text-zinc-300 font-mono">{c.ruc}</strong></span>}
                        {c.telefono && <span>Tel: {c.telefono}</span>}
                      </div>
                      {c.direccion && <div className="text-xs text-zinc-500 truncate">{c.direccion}</div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setDocumentoNumero(c.ruc || c.dni || "");
                          setClienteNombre(c.nombre);
                          setClienteDireccion(c.direccion || "");
                          setTipoComprobante(c.ruc ? "factura" : "boleta");
                          setTab("emitir");
                        }}
                        className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-brand-400 text-xs font-semibold rounded-lg"
                      >
                        Facturar
                      </button>
                      <button
                        onClick={() => handleEliminarCliente(c.id)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Área exclusiva de impresión: solo se imprime el comprobante */}
      {ticketParaImprimir && (
        <div id="ticket-print" className="hidden print:block">
          <TicketComprobante data={ticketParaImprimir} />
        </div>
      )}
    </div>
  );
}
