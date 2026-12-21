"use client";

import { apiFetch } from "@/lib/api";
import { etiquetaMesa } from "@/lib/menuDiario";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  CreditCard, 
  DollarSign, 
  Smartphone, 
  Receipt, 
  CheckCircle2, 
  Clock, 
  RotateCcw, 
  Printer, 
  X,
  TrendingUp,
  CircleCheck,
  LogOut,
  Search,
  Loader2,
  Plus
} from "lucide-react";
import Link from "next/link";
import Logo from "@/components/Logo";
import { DetalleVenta, Venta, crearCliente, obtenerVentas, registrarVenta } from "@/lib/facturacion";
import { consultarDNI, consultarRUC } from "@/lib/reniecRuc";


type OrderItem = {
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  notes: string;
};

type Order = {
  id: number;
  table_number: number;
  customer_name?: string;
  status: string;
  total_amount: number;
  created_at: string;
  items?: OrderItem[];
  order_ids?: number[];
  orders_count?: number;
};

type Payment = {
  id: number;
  order_id: number;
  table_number: number;
  customer_name?: string;
  payment_method: string;
  amount: number;
  status: string;
  created_at: string;
};

type ComprobanteTipo = "simple" | "boleta" | "factura";
type PaymentMethod = "Efectivo" | "Tarjeta" | "Yape" | "Plin";
type PagoSplit = { method: PaymentMethod; amount: string };

type TicketCajaData = {
  order: Order;
  method: string;
  amount: number;
  cashGiven?: number;
  change?: number;
  date: string;
  tipo: ComprobanteTipo;
  clienteNombre: string;
  clienteDocumento: string;
  clienteDireccion?: string;
  clienteTelefono?: string;
  serie: string;
  numero: string;
  pagos?: { method: string; amount: number }[];
};

function BoletaTicket({ data }: { data: TicketCajaData }) {
  const titulo =
    data.tipo === "factura"
      ? "FACTURA ELECTRÓNICA"
      : data.tipo === "boleta"
        ? "BOLETA DE VENTA ELECTRÓNICA"
        : "BOLETA DE VENTA SIMPLE";

  return (
    <div className="bg-white text-zinc-900 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl p-6 font-mono text-xs flex flex-col gap-4 print:rounded-none print:shadow-none print:p-0 print:w-[72mm]">
      <div className="text-center border-b pb-4 border-dashed border-zinc-400">
        <div className="w-16 h-16 mx-auto mb-2 rounded-full overflow-hidden border border-zinc-300 print:w-12 print:h-12">
          <img src="/images/logo.png" alt="Sabor Chugurano" className="w-full h-full object-cover" />
        </div>
        <h2 className="font-black text-lg uppercase tracking-wider">SABOR CHUGURANO</h2>
        <p className="text-[10px] text-zinc-600">R.U.C. 20601234567</p>
        <p className="text-[10px] text-zinc-600">Tradición &amp; Sabor Peruano • Menú y Carta</p>
        <div className="mt-2 font-bold text-xs uppercase bg-zinc-100 py-1 rounded">
          {titulo}
        </div>
        <p className="text-[10px] text-zinc-500 mt-1">
          {data.serie}-{data.numero} | {etiquetaMesa(data.order.table_number, data.order.customer_name)}
        </p>
        <p className="text-[10px] text-zinc-500">{data.date}</p>
      </div>

      <div className="text-[10px] space-y-0.5 border-b pb-3 border-dashed border-zinc-400">
        <div>CLIENTE: {data.clienteNombre}</div>
        <div>{data.tipo === "factura" ? "RUC" : "DNI"}: {data.clienteDocumento}</div>
        {data.clienteDireccion && <div>DIR: {data.clienteDireccion}</div>}
        {data.clienteTelefono && <div>TEL: {data.clienteTelefono}</div>}
        {(data.tipo === "boleta" || data.tipo === "factura") ? (
          <div>ATENDIDO EN: {etiquetaMesa(data.order.table_number, data.order.customer_name)}</div>
        ) : null}
      </div>

      <div className="space-y-2 border-b pb-4 border-dashed border-zinc-400 max-h-56 overflow-y-auto">
        <div className="flex justify-between font-bold text-[11px] pb-1 border-b">
          <span>CANT. DESCRIPCIÓN</span>
          <span>TOTAL</span>
        </div>
        {data.order.items && data.order.items.length > 0 ? (
          data.order.items.map((it, i) => (
            <div key={i} className="flex flex-col py-0.5 border-b border-zinc-100">
              <div className="flex justify-between">
                <span className="truncate pr-2 font-semibold">{it.quantity}x {it.name}</span>
                <span className="font-bold">S/ {it.subtotal.toFixed(2)}</span>
              </div>
              {it.notes && (
                <span className="text-[9px] text-zinc-600 italic pl-2">↳ {it.notes}</span>
              )}
            </div>
          ))
        ) : (
          <div className="flex justify-between">
            <span>Consumo General</span>
            <span>S/ {data.amount.toFixed(2)}</span>
          </div>
        )}
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between text-zinc-600">
          <span>OP. GRAVADA:</span>
          <span>S/ {(data.amount / 1.18).toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-zinc-600">
          <span>I.G.V. (18%):</span>
          <span>S/ {(data.amount - data.amount / 1.18).toFixed(2)}</span>
        </div>
        <div className="flex justify-between font-black text-sm">
          <span>TOTAL A PAGAR:</span>
          <span>S/ {data.amount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-zinc-600">
          <span>MÉTODO:</span>
          <span className="text-right">{data.method}</span>
        </div>
        {data.pagos && data.pagos.length > 1 && (
          <div className="pl-3 space-y-0.5">
            {data.pagos.map((p, i) => (
              <div key={i} className="flex justify-between text-zinc-500">
                <span>• {p.method}</span>
                <span>S/ {p.amount.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}
        {data.cashGiven !== undefined && (
          <>
            <div className="flex justify-between text-zinc-600">
              <span>PAGÓ CON:</span>
              <span>S/ {data.cashGiven.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-zinc-800 font-bold">
              <span>VUELTO:</span>
              <span>S/ {(data.change || 0).toFixed(2)}</span>
            </div>
          </>
        )}
      </div>

      <div className="text-center text-[10px] text-zinc-500 border-t pt-3 border-dashed border-zinc-400">
        <p className="font-bold">¡Gracias por su preferencia!</p>
        <p>Sabor Chugurano • www.saborchugurano.pe</p>
      </div>
    </div>
  );
}

export default function CajaPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderDetailsLoading, setOrderDetailsLoading] = useState(false);
  
  // Modal de cobro
  const [pagos, setPagos] = useState<PagoSplit[]>([{ method: "Efectivo", amount: "" }]);
  const [cashGiven, setCashGiven] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedPaymentTicket, setCompletedPaymentTicket] = useState<TicketCajaData | null>(null);

  // Datos del comprobante a emitir al cobrar
  const [comprobanteTipo, setComprobanteTipo] = useState<ComprobanteTipo>("simple");
  const [docNumero, setDocNumero] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");
  const [direccionCliente, setDireccionCliente] = useState("");
  const [telefonoCliente, setTelefonoCliente] = useState("");
  const [consultandoDoc, setConsultandoDoc] = useState(false);
  const [errorDoc, setErrorDoc] = useState<string | null>(null);

  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"pendientes" | "historial">("pendientes");

  // Totales del pago (simple o híbrido)
  const totalOrden = selectedOrder?.total_amount || 0;
  const pagosValidos = pagos
    .map((p) => ({ method: p.method, amount: Number(p.amount) || 0 }))
    .filter((p) => p.amount > 0);
  const totalPagado = pagosValidos.reduce((acc, p) => acc + p.amount, 0);
  const falta = Math.max(0, totalOrden - totalPagado);
  const excede = Math.max(0, totalPagado - totalOrden);
  const efectivoAplicado = pagosValidos
    .filter((p) => p.method === "Efectivo")
    .reduce((acc, p) => acc + p.amount, 0);
  const parsedCash = parseFloat(cashGiven) || 0;
  const vuelto = Math.max(0, parsedCash - efectivoAplicado);
  const metodosResumen = Array.from(new Set(pagosValidos.map((p) => p.method))).join(" + ");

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
    const restante = Math.max(0, totalOrden - totalPagado);
    setPagos((prev) => [...prev, { method: "Yape", amount: restante > 0 ? restante.toFixed(2) : "" }]);
  };

  const quitarPago = (index: number) => {
    setPagos((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (!stored) {
      window.location.href = "/login";
      return;
    }
    const parsed = JSON.parse(stored);
    setUser(parsed);
    // Restricciones de Rol: Solo Cajeros (3) y Administradores (1) acceden a Caja & Facturación
    if (parsed.role_id !== 3 && parsed.role_id !== 1) {
      if (parsed.role_id === 2) {
        window.location.href = "/pedidos";
      } else if (parsed.role_id === 4) {
        window.location.href = "/cocina";
      } else {
        window.location.href = "/login";
      }
      return;
    }
  }, []);

  const fetchData = async () => {
    try {
      const [resOrders, resPayments] = await Promise.all([
        apiFetch("/orders"),
        apiFetch("/payments")
      ]);

      if (resOrders.ok) {
        const dataOrders = await resOrders.json();
        setOrders(dataOrders || []);
      }
      if (resPayments.ok) {
        const dataPayments = await resPayments.json();
        setPayments(dataPayments || []);
      }
    } catch (err) {
      console.error("Error al cargar datos de caja:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 4000); // Actualiza cada 4 segundos
    return () => clearInterval(interval);
  }, []);

  const openPaymentModal = async (order: Order) => {
    setOrderDetailsLoading(true);
    setSelectedOrder(order);
    setCashGiven(order.total_amount.toString());
    setPagos([{ method: "Efectivo", amount: order.total_amount.toString() }]);
    setComprobanteTipo("simple");
    setDocNumero("");
    setNombreCliente("");
    setDireccionCliente("");
    setTelefonoCliente("");
    setErrorDoc(null);

    try {
      if (order.table_number > 0 && (order.orders_count || 1) > 1) {
        const res = await apiFetch(`/tables/${order.table_number}/orders`);
        if (res.ok) {
          const tableData = await res.json();
          setSelectedOrder({
            ...order,
            total_amount: tableData.total_amount ?? order.total_amount,
            order_ids: tableData.order_ids ?? order.order_ids,
            orders_count: tableData.orders_count ?? order.orders_count,
            items: tableData.items || [],
          });
          const totalMesa = Number(tableData.total_amount ?? order.total_amount);
          setCashGiven(totalMesa.toString());
          setPagos([{ method: "Efectivo", amount: totalMesa.toString() }]);
        }
      } else {
        const res = await apiFetch(`/orders/${order.id}`);
        if (res.ok) {
          const fullOrder = await res.json();
          setSelectedOrder({
            ...fullOrder,
            order_ids: order.order_ids || [order.id],
            orders_count: order.orders_count || 1,
          });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setOrderDetailsLoading(false);
    }
  };

  const handleConsultarDocumento = async () => {
    setErrorDoc(null);
    const doc = docNumero.trim();
    const esFactura = comprobanteTipo === "factura";

    if (!doc) {
      setErrorDoc("Ingrese el número de documento");
      return;
    }
    if (esFactura && doc.length !== 11) {
      setErrorDoc("El RUC debe tener 11 dígitos");
      return;
    }
    if (!esFactura && doc.length !== 8) {
      setErrorDoc("El DNI debe tener 8 dígitos");
      return;
    }

    setConsultandoDoc(true);
    try {
      if (esFactura) {
        const data = await consultarRUC(doc);
        setNombreCliente(data.razonSocial);
        if (data.direccion) setDireccionCliente(data.direccion);
      } else {
        const data = await consultarDNI(doc);
        setNombreCliente(data.nombreCompleto);
      }
    } catch (err) {
      setErrorDoc(err instanceof Error ? err.message : "No se pudo consultar el documento");
    } finally {
      setConsultandoDoc(false);
    }
  };

  const handleProcessPayment = async () => {
    if (!selectedOrder) return;
    if (!user) {
      alert("Error: sesión no iniciada. Por favor recarga la página.");
      return;
    }

    const esFactura = comprobanteTipo === "factura";
    const doc = docNumero.trim();
    if (comprobanteTipo !== "simple") {
      if (!nombreCliente.trim()) {
        alert(esFactura ? "Ingresa la razón social del cliente" : "Ingresa el nombre del cliente");
        return;
      }
      if (esFactura && doc.length !== 11) {
        alert("El RUC debe tener 11 dígitos");
        return;
      }
      if (!esFactura && doc.length !== 8) {
        alert("El DNI debe tener 8 dígitos");
        return;
      }
    }

    if (pagosValidos.length === 0) {
      alert("Ingresa al menos un monto de pago");
      return;
    }
    if (Math.abs(totalPagado - totalOrden) > 0.01) {
      alert(
        `Los montos deben sumar S/ ${totalOrden.toFixed(2)}. ` +
        (falta > 0.009 ? `Falta S/ ${falta.toFixed(2)}` : `Excede S/ ${excede.toFixed(2)}`)
      );
      return;
    }
    if (efectivoAplicado > 0 && parsedCash < efectivoAplicado) {
      alert("El efectivo recibido es menor al monto aplicado en efectivo");
      return;
    }

    setIsProcessing(true);

    // Usar el estado `user` que ya está en memoria (cargado desde localStorage al inicio)
    // Evita el bug donde re-parsear localStorage devolvía undefined y caía al id=1 (Admin)
    const cashierId = Number(user.id);

    try {
      const res = await apiFetch("/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: Number(selectedOrder.id),
          order_ids:
            selectedOrder.order_ids && selectedOrder.order_ids.length > 0
              ? selectedOrder.order_ids
              : [Number(selectedOrder.id)],
          cashier_id: cashierId,
          payment_method: metodosResumen,
          amount: totalPagado,
          payments: pagosValidos.map((p) => ({ method: p.method, amount: p.amount })),
        })
      });

      if (res.ok) {
        const given = efectivoAplicado > 0 ? parsedCash : totalPagado;
        const change = efectivoAplicado > 0 ? Math.max(0, parsedCash - efectivoAplicado) : 0;

        const total = Number(selectedOrder.total_amount);
        const subtotal = Number((total / 1.18).toFixed(2));
        const igv = Number((total - subtotal).toFixed(2));
        const clienteNombreFinal = comprobanteTipo === "simple" ? "CLIENTES VARIOS" : nombreCliente.trim();
        const clienteDocumentoFinal = comprobanteTipo === "simple" ? "00000000" : doc;
        const direccionFinal = comprobanteTipo === "simple" ? "" : direccionCliente.trim();
        const telefonoFinal = comprobanteTipo === "simple" ? "" : telefonoCliente.trim();
        const metodoPagoVenta: Venta["metodo_pago"] =
          pagosValidos.length === 1 ? pagosValidos[0].method : ("Mixto" as Venta["metodo_pago"]);
        const serie = esFactura ? "F001" : "B001";
        let numero = "000000";

        try {
          const ventas = await obtenerVentas();
          numero = String(ventas.length + 46).padStart(6, "0");

          const itemsVenta: DetalleVenta[] = (selectedOrder.items || []).map((it) => ({
            producto_id: 0,
            nombre: it.name,
            cantidad: it.quantity,
            precio_unitario: it.unit_price,
            subtotal: it.subtotal,
          }));
          if (itemsVenta.length === 0) {
            itemsVenta.push({
              producto_id: 0,
              nombre: `Consumo ${etiquetaMesa(selectedOrder.table_number, selectedOrder.customer_name)}`,
              cantidad: 1,
              precio_unitario: total,
              subtotal: total,
            });
          }

          const venta: Venta = {
            id: 0,
            tipo: esFactura ? "factura" : "boleta",
            serie,
            numero,
            cliente_id: 0,
            cliente_nombre: clienteNombreFinal,
            cliente_documento: clienteDocumentoFinal,
            direccion: direccionFinal,
            productos: itemsVenta,
            subtotal,
            igv,
            total,
            metodo_pago: metodoPagoVenta,
            fecha: new Date().toISOString().slice(0, 10),
            estado: "Emitida",
          };
          await registrarVenta(venta);

          if (comprobanteTipo !== "simple" && clienteDocumentoFinal) {
            try {
              await crearCliente({
                nombre: clienteNombreFinal,
                dni: esFactura ? undefined : clienteDocumentoFinal,
                ruc: esFactura ? clienteDocumentoFinal : undefined,
                direccion: direccionFinal || undefined,
                telefono: telefonoFinal || undefined,
              });
            } catch {
              // El cliente ya existía: no bloquea la emisión
            }
          }
        } catch (err) {
          console.error(err);
          alert("El pago se registró, pero no se pudo emitir el comprobante. Puedes emitirlo desde Facturación.");
        }

        setCompletedPaymentTicket({
          order: selectedOrder,
          method: metodosResumen || metodoPagoVenta,
          amount: total,
          cashGiven: efectivoAplicado > 0 ? given : undefined,
          change: efectivoAplicado > 0 ? change : undefined,
          date: new Date().toLocaleString(),
          tipo: comprobanteTipo,
          clienteNombre: clienteNombreFinal,
          clienteDocumento: clienteDocumentoFinal,
          clienteDireccion: direccionFinal || undefined,
          clienteTelefono: telefonoFinal || undefined,
          serie,
          numero,
          pagos: pagosValidos,
        });

        setSelectedOrder(null);
        fetchData();
      } else {
        const errJson = await res.json().catch(() => ({}));
        alert(errJson.error || "Error al procesar el pago");
      }
    } catch (err) {
      console.error(err);
      alert("Error de conexión al procesar el pago");
    } finally {
      setIsProcessing(false);
    }
  };

  // Filtrar órdenes por cobrar (incluye "Servido" y agrupa órdenes abiertas de la misma mesa física)
  const rawPending = orders.filter(
    (o) =>
      o.status === "Completado" ||
      o.status === "Servido" ||
      o.status === "Preparando" ||
      o.status === "Pendiente"
  );

  const groupedPending: Order[] = (() => {
    const byTable = new Map<number, Order>();
    const result: Order[] = [];

    for (const o of rawPending) {
      if (o.table_number <= 0) {
        // Para Llevar: cada pedido se cobra por separado
        result.push({ ...o, order_ids: [o.id], orders_count: 1 });
        continue;
      }
      const existing = byTable.get(o.table_number);
      if (!existing) {
        const grouped: Order = { ...o, order_ids: [o.id], orders_count: 1 };
        byTable.set(o.table_number, grouped);
        result.push(grouped);
      } else {
        existing.total_amount += o.total_amount;
        existing.order_ids = [...(existing.order_ids || [existing.id]), o.id];
        existing.orders_count = (existing.orders_count || 1) + 1;
        // Si cualquiera sigue en cocina, la mesa aún está en preparación
        if (o.status === "Pendiente" || o.status === "Preparando") {
          existing.status = o.status;
        }
      }
    }
    return result;
  })();

  const pendingOrders = groupedPending;
  const readyToPayOrders = groupedPending.filter(
    (o) => o.status === "Completado" || o.status === "Servido"
  );
  const inProgressOrders = groupedPending.filter(
    (o) => o.status !== "Completado" && o.status !== "Servido"
  );
  const totalRecaudadoHoy = payments.reduce((acc, p) => acc + p.amount, 0);

  const efectivoTotal = payments.filter(p => p.payment_method === "Efectivo").reduce((a, b) => a + b.amount, 0);
  const tarjetaTotal = payments.filter(p => p.payment_method === "Tarjeta").reduce((a, b) => a + b.amount, 0);
  const digitalTotal = payments.filter(p => p.payment_method === "Yape" || p.payment_method === "Plin").reduce((a, b) => a + b.amount, 0);

  const renderOrderCard = (order: Order, isReady: boolean) => (
    <motion.div
      key={order.table_number > 0 ? `mesa-${order.table_number}` : `llevar-${order.id}`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`bg-zinc-900/60 rounded-3xl border p-6 flex flex-col justify-between transition-all ${
        isReady
          ? "border-emerald-500/40 shadow-[0_0_25px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/30"
          : "border-white/10"
      }`}
    >
      <div>
        <div className="flex justify-between items-start mb-4">
          <div>
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">
              {(order.orders_count || 1) > 1
                ? `${order.orders_count} COMANDAS (${(order.order_ids || []).map((id) => `#${id}`).join(", ")})`
                : `ORDEN #${order.id}`}
            </span>
            <h2 className="text-2xl font-black text-white mt-0.5">
              {etiquetaMesa(order.table_number, order.customer_name)}
            </h2>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
            isReady
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse"
              : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
          }`}>
            {isReady ? (order.status === "Servido" ? "Servida • Cobrar" : "Cuenta Lista") : order.status}
          </span>
        </div>

        <div className="bg-zinc-950/60 rounded-2xl p-4 border border-white/5 mb-6">
          <div className="text-xs text-zinc-400 mb-1">Total a Pagar</div>
          <div className="text-3xl font-black text-primary">S/ {order.total_amount.toFixed(2)}</div>
        </div>
      </div>

      <button
        onClick={() => openPaymentModal(order)}
        className="w-full py-4 rounded-xl font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(204,153,51,0.25)] hover:scale-[1.01]"
      >
        <Receipt className="w-5 h-5" />
        Cobrar Cuenta
      </button>
    </motion.div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 print:bg-white text-foreground pb-20">
      {/* Top Navbar */}
      <div className="print:hidden bg-zinc-900/80 border-b border-white/5 sticky top-0 z-40 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 min-h-16 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
              <Logo size={40} showText={false} />
            </Link>
            <div className="h-6 w-px bg-white/10 hidden sm:block" />
            <div>
              <h1 className="font-bold text-lg sm:text-xl tracking-wide flex items-center gap-2 flex-wrap">
                Caja &amp; Facturación
                <span className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Punto de Venta
                </span>
              </h1>
              <p className="text-xs text-amber-400 font-medium hidden sm:block">Sabor Chugurano • Cobro de mesas y emisión de tickets</p>
            </div>
          </div>


          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            {user && (
              <div className="flex items-center gap-2 px-3 sm:px-3.5 py-2 bg-zinc-800/80 rounded-xl border border-white/5 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-zinc-400 hidden md:inline">Caja:</span>
                <span className="font-bold text-white max-w-[70px] sm:max-w-none truncate">{user.name}</span>
              </div>
            )}

            <button
              onClick={fetchData}
              className="flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-750 text-xs font-semibold rounded-xl border border-white/5 text-zinc-300 transition-colors"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>

            {user?.role_id === 1 && (
              <Link
                href="/dashboard"
                className="text-xs font-bold px-3 py-2 rounded-xl bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors hidden sm:flex items-center gap-1.5"
              >
                Panel Admin
              </Link>
            )}

            <button
              onClick={() => {
                localStorage.removeItem("user");
                window.location.href = "/login";
              }}
              className="text-xs px-3 py-2 rounded-xl border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cerrar Sesión</span>
            </button>
          </div>
        </div>
      </div>

      <div className="print:hidden max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-5 relative overflow-hidden">
            <div className="flex justify-between items-start mb-3">
              <span className="text-xs font-bold uppercase text-zinc-400">Total en Caja Hoy</span>
              <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-white">S/ {totalRecaudadoHoy.toFixed(2)}</div>
            <div className="text-xs text-zinc-500 mt-2">{payments.length} transacciones registradas</div>
          </div>

          <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-5 relative overflow-hidden">
            <div className="flex justify-between items-start mb-3">
              <span className="text-xs font-bold uppercase text-zinc-400">Efectivo</span>
              <div className="p-2 bg-primary/10 rounded-lg text-primary">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-primary">S/ {efectivoTotal.toFixed(2)}</div>
            <div className="text-xs text-zinc-500 mt-2">Billetes y monedas físicas</div>
          </div>

          <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-5 relative overflow-hidden">
            <div className="flex justify-between items-start mb-3">
              <span className="text-xs font-bold uppercase text-zinc-400">Tarjetas</span>
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-blue-400">S/ {tarjetaTotal.toFixed(2)}</div>
            <div className="text-xs text-zinc-500 mt-2">POS Visa / Mastercard</div>
          </div>

          <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-5 relative overflow-hidden">
            <div className="flex justify-between items-start mb-3">
              <span className="text-xs font-bold uppercase text-zinc-400">Yape / Plin</span>
              <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
                <Smartphone className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-purple-400">S/ {digitalTotal.toFixed(2)}</div>
            <div className="text-xs text-zinc-500 mt-2">Billeteras electrónicas</div>
          </div>
        </div>

        {/* Tab buttons */}
        <div className="flex gap-2 sm:gap-3 mb-6 border-b border-white/10 pb-4 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => setActiveTab("pendientes")}
            className={`shrink-0 whitespace-nowrap px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
              activeTab === "pendientes"
                ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            <Clock className="w-4 h-4" />
            Mesas por Cobrar ({pendingOrders.length})
          </button>
          <button
            onClick={() => setActiveTab("historial")}
            className={`shrink-0 whitespace-nowrap px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
              activeTab === "historial"
                ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Historial de Pagos ({payments.length})
          </button>
        </div>

        {/* Content Tab: Pendientes */}
        {activeTab === "pendientes" && (
          pendingOrders.length === 0 ? (
            <div className="py-24 text-center border border-dashed border-white/10 rounded-3xl bg-zinc-900/30">
              <CircleCheck className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-1">¡Caja al día!</h3>
              <p className="text-zinc-500 text-sm">No hay cuentas pendientes de cobro en este momento.</p>
            </div>
          ) : (
            <div className="space-y-10">
              {/* Listos para cobrar */}
              <section>
                <div className="flex items-center gap-2.5 mb-4">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-lg font-bold text-white">Listos para Cobrar</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    {readyToPayOrders.length}
                  </span>
                </div>
                {readyToPayOrders.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-white/10 rounded-3xl bg-zinc-900/30 text-sm text-zinc-500">
                    Ninguna cuenta lista para cobrar por ahora.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {readyToPayOrders.map((order) => renderOrderCard(order, true))}
                  </div>
                )}
              </section>

              {/* En preparación */}
              {inProgressOrders.length > 0 && (
                <section>
                  <div className="flex items-center gap-2.5 mb-4">
                    <Clock className="w-5 h-5 text-amber-400" />
                    <h2 className="text-lg font-bold text-white">En Preparación</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      {inProgressOrders.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {inProgressOrders.map((order) => renderOrderCard(order, false))}
                  </div>
                </section>
              )}
            </div>
          )
        )}

        {/* Content Tab: Historial */}
        {activeTab === "historial" && (
          <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 table-scroll">
            <table className="w-full min-w-[860px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                  <th className="pb-4 px-4">ID Pago</th>
                  <th className="pb-4 px-4">Mesa</th>
                  <th className="pb-4 px-4">Método</th>
                  <th className="pb-4 px-4">Monto Cobrado</th>
                  <th className="pb-4 px-4">Fecha y Hora</th>
                  <th className="pb-4 px-4 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-white/5 transition-colors">
                    <td className="py-4 px-4 font-bold text-zinc-300">#{p.id} (Ord #{p.order_id})</td>
                    <td className="py-4 px-4 font-bold text-white">{etiquetaMesa(p.table_number, p.customer_name)}</td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-800 text-xs font-semibold border border-white/5 text-zinc-200">
                        {p.payment_method === "Efectivo" && <DollarSign className="w-3.5 h-3.5 text-emerald-400" />}
                        {p.payment_method === "Tarjeta" && <CreditCard className="w-3.5 h-3.5 text-blue-400" />}
                        {(p.payment_method === "Yape" || p.payment_method === "Plin") && <Smartphone className="w-3.5 h-3.5 text-purple-400" />}
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-black text-primary text-base">
                      S/ {p.amount.toFixed(2)}
                    </td>
                    <td className="py-4 px-4 text-zinc-400 text-xs">
                      {new Date(p.created_at).toLocaleString()}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        Completado
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL DE COBRO */}
      <AnimatePresence>
        {selectedOrder && (
          <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="p-4 sm:p-6 border-b border-white/10 flex justify-between items-start gap-3 bg-zinc-950/50">
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-bold flex flex-wrap items-center gap-2">
                    Cobrar {etiquetaMesa(selectedOrder.table_number, selectedOrder.customer_name)}
                    <span className="text-xs px-2.5 py-1 rounded-full bg-primary/20 text-primary border border-primary/30">
                      Orden #{selectedOrder.id}
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-400">Verifica el desglose y selecciona el método de pago</p>
                </div>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
                {/* Desglose de Platos */}
                <div>
                  <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">Detalle del Consumo</h4>
                  {orderDetailsLoading ? (
                    <div className="py-8 text-center text-zinc-500">Cargando platos...</div>
                  ) : selectedOrder.items && selectedOrder.items.length > 0 ? (
                    <div className="bg-zinc-950 rounded-2xl border border-white/5 divide-y divide-white/5 overflow-hidden">
                      {selectedOrder.items.map((item, idx) => (
                        <div key={idx} className="p-3.5 flex justify-between items-center text-sm">
                          <div>
                            <span className="font-bold text-white">{item.quantity}x {item.name}</span>
                            {item.notes && <p className="text-xs text-amber-400/80 italic">"{item.notes}"</p>}
                          </div>
                          <span className="font-bold text-primary">S/ {item.subtotal.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500 italic">Consumo registrado por orden</div>
                  )}
                </div>

                {/* Métodos de Pago (simple o híbrido) */}
                <div>
                  <div className="flex items-center justify-between mb-3 gap-3">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Formas de Pago</h4>
                    <button
                      type="button"
                      onClick={agregarPago}
                      className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar método
                    </button>
                  </div>

                  <div className="space-y-2">
                    {pagos.map((p, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={p.method}
                          onChange={(e) => updatePago(idx, { method: e.target.value as PaymentMethod })}
                          className="flex-1 min-w-0 bg-zinc-950 border border-white/10 rounded-xl py-2.5 px-3 text-sm font-bold text-white focus:outline-none focus:border-primary"
                        >
                          <option value="Efectivo">Efectivo</option>
                          <option value="Tarjeta">Tarjeta POS</option>
                          <option value="Yape">Yape</option>
                          <option value="Plin">Plin</option>
                        </select>
                        <div className="relative w-24 sm:w-32 shrink-0">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-sm">S/</span>
                          <input
                            type="number"
                            step="0.10"
                            min="0"
                            value={p.amount}
                            onChange={(e) => updatePago(idx, { amount: e.target.value })}
                            placeholder="0.00"
                            className="w-full bg-zinc-950 border border-white/10 rounded-xl py-2.5 pl-9 pr-3 font-bold text-white focus:outline-none focus:border-primary"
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
                    <span className={falta > 0.009 ? "text-amber-400" : excede > 0.009 ? "text-rose-400" : "text-emerald-400"}>
                      {falta > 0.009
                        ? `Falta: S/ ${falta.toFixed(2)}`
                        : excede > 0.009
                          ? `Excede: S/ ${excede.toFixed(2)}`
                          : "Completo"}
                    </span>
                  </div>
                </div>

                {/* Comprobante a emitir */}
                <div>
                  <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">Comprobante</h4>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: "simple", label: "Boleta simple" },
                      { id: "boleta", label: "Boleta con DNI" },
                      { id: "factura", label: "Factura con RUC" },
                    ].map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => {
                          setComprobanteTipo(op.id as ComprobanteTipo);
                          setErrorDoc(null);
                        }}
                        className={`p-2 sm:p-3 rounded-2xl border text-[11px] sm:text-xs font-bold transition-all ${comprobanteTipo === op.id
                          ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20"
                          : "bg-zinc-950 text-zinc-400 border-white/5 hover:text-white hover:border-white/20"
                          }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>

                  {comprobanteTipo !== "simple" && (
                    <>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                          {comprobanteTipo === "factura" ? "RUC (11 dígitos)" : "DNI (8 dígitos)"}
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={docNumero}
                            maxLength={comprobanteTipo === "factura" ? 11 : 8}
                            onChange={(e) => {
                              setDocNumero(e.target.value.replace(/\D/g, ""));
                              setErrorDoc(null);
                            }}
                            placeholder={comprobanteTipo === "factura" ? "20601234567" : "47589632"}
                            className="flex-1 min-w-0 bg-zinc-950 border border-white/10 rounded-xl py-2.5 px-3 font-mono text-white focus:outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            onClick={handleConsultarDocumento}
                            disabled={consultandoDoc}
                            className="shrink-0 px-3 rounded-xl bg-zinc-800 border border-white/10 text-amber-400 text-xs font-bold hover:bg-zinc-700 disabled:opacity-50 flex items-center gap-1.5"
                            title={comprobanteTipo === "factura" ? "Consultar SUNAT" : "Consultar RENIEC"}
                          >
                            {consultandoDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                            <span className="hidden sm:inline">
                              {comprobanteTipo === "factura" ? "SUNAT" : "RENIEC"}
                            </span>
                          </button>
                        </div>
                        {errorDoc && <p className="mt-1 text-[11px] text-red-400">{errorDoc}</p>}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                          {comprobanteTipo === "factura" ? "Razón Social" : "Nombres y Apellidos"}
                        </label>
                        <input
                          type="text"
                          value={nombreCliente}
                          onChange={(e) => setNombreCliente(e.target.value)}
                          placeholder={comprobanteTipo === "factura" ? "Empresa SAC" : "Juan Pérez"}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl py-2.5 px-3 text-white focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                          Dirección <span className="font-normal text-zinc-500">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={direccionCliente}
                          onChange={(e) => setDireccionCliente(e.target.value)}
                          placeholder="Av. / Jr. / Calle"
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl py-2.5 px-3 text-white focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                          Teléfono / WhatsApp <span className="font-normal text-zinc-500">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          inputMode="tel"
                          value={telefonoCliente}
                          onChange={(e) => setTelefonoCliente(e.target.value)}
                          placeholder="999-999-999"
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl py-2.5 px-3 text-white focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                    </>
                  )}
                  {comprobanteTipo === "simple" && (
                    <p className="mt-2 text-xs text-zinc-500">
                      Se emitirá como “Clientes Varios” (DNI 00000000) para registrar el consumo.
                    </p>
                  )}
                </div>

                {/* Si es efectivo: Calculadora de vuelto */}
                {efectivoAplicado > 0 && (
                  <div className="bg-zinc-950/80 rounded-2xl p-4 border border-white/5 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                      <div className="w-full sm:w-1/2">
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Efectivo Recibido del Cliente</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold">S/</span>
                          <input
                            type="number"
                            step="0.10"
                            value={cashGiven}
                            onChange={(e) => setCashGiven(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl py-2.5 pl-10 pr-3 font-bold text-white focus:outline-none focus:border-primary"
                          />
                        </div>
                      </div>
                      <div className="w-full sm:w-1/2 bg-zinc-900 p-3.5 rounded-xl border border-white/5 text-right">
                        <div className="text-xs text-zinc-400">Vuelto a Entregar</div>
                        <div className={`text-2xl font-black ${vuelto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          S/ {vuelto.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {/* Botones rápidos de billetes */}
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5 text-xs font-bold">
                      <span className="text-zinc-500 self-center mr-1">Rápido:</span>
                      {[efectivoAplicado, 20, 50, 100].map((val, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCashGiven(val.toString())}
                          className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg border border-white/10"
                        >
                          {idx === 0 ? "Exacto" : `S/ ${val}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Total */}
                <div className="bg-primary/10 border border-primary/20 rounded-2xl p-4 flex flex-wrap justify-between items-center gap-2">
                  <span className="font-bold text-base text-zinc-200">TOTAL A COBRAR</span>
                  <span className="font-black text-2xl sm:text-3xl text-primary">S/ {selectedOrder.total_amount.toFixed(2)}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 sm:p-6 border-t border-white/10 bg-zinc-950/50 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold text-sm text-zinc-400 hover:text-white transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    isProcessing ||
                    Math.abs(totalPagado - selectedOrder.total_amount) > 0.01 ||
                    (efectivoAplicado > 0 && parsedCash < efectivoAplicado)
                  }
                  onClick={handleProcessPayment}
                  className="w-full sm:w-auto px-5 sm:px-7 py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold rounded-xl transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
                >
                  {isProcessing ? "Procesando..." : "Confirmar Pago & Emitir"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE TICKET / BOLETA IMPRIMIBLE */}
      <AnimatePresence>
        {completedPaymentTicket && (
          <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full max-w-sm flex flex-col gap-3"
            >
              <BoletaTicket data={completedPaymentTicket} />

              {/* Botones de acción */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 bg-zinc-900 text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors border border-white/20"
                >
                  <Printer className="w-4 h-4" /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedPaymentTicket(null)}
                  className="px-4 py-2.5 bg-zinc-200 text-zinc-800 font-bold rounded-xl hover:bg-zinc-300 transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Área exclusiva de impresión: solo el comprobante */}
      {completedPaymentTicket && (
        <div className="hidden print:block">
          <BoletaTicket data={completedPaymentTicket} />
        </div>
      )}
    </div>
  );
}
