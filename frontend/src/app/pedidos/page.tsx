"use client";

import { RESTAURANT_NAME } from "@/lib/branding";
import { API_BASE, apiFetch } from "@/lib/api";
import { useStaffUser } from "@/lib/useStaffUser";
import { useStaffAlerts } from "@/lib/useStaffAlerts";
import {
  coincideBusqueda,
  etiquetaMesa,
  mostrarPrecioCarta,
  ordenarPlatosCarta,
  resolveDishImageUrl,
  tienePrecioCarta,
  type CartaItemBase,
} from "@/lib/menuDiario";
import {
  playAlertSound,
  requestNotificationPermission,
  triggerStaffAlert,
  unlockAudio,
  vibrateDevice,
} from "@/lib/alerts";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { 
  ArrowLeft, 
  ShoppingCart, 
  Plus, 
  Minus, 
  Trash2, 
  Grid3X3, 
  Receipt, 
  CheckCircle2, 
  UtensilsCrossed, 
  Sparkles,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  LogOut,
  Soup,
  Check,
  X,
  LayoutDashboard,
  AlertTriangle,
  Search,
  LayoutGrid,
  List,
  SlidersHorizontal,
  ShoppingBag,
  Star,
  Eye
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useRef, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Logo from "@/components/Logo";

type PricedMenuItem = CartaItemBase & { price: number };

type CartItem = PricedMenuItem & {
  cartKey: string;
  quantity: number;
  notes: string;
};


type TableStatus = {
  table_number: number;
  status: "Libre" | "Ocupada" | "Por Cobrar";
  order_status?: string;
  order_id?: number;
  order_ids?: number[];
  orders_count?: number;
  total_amount?: number;
  created_at?: string;
};

type ReadyOrder = {
  id: number;
  status: string;
  table_number: number;
  customer_name: string;
};

type TableConsumptionData = {
  table_number: number;
  total_amount: number;
  orders_count: number;
  orders: {
    id: number;
    status: string;
    total_amount: number;
    created_at: string;
    items: { name: string; quantity: number; unit_price: number; subtotal: number; notes: string }[];
  }[];
};

type KitchenAlert = {
  id: number;
  order_id: number;
  table_number: number;
  customer_name: string;
  type: "delay" | "removed";
  item_name: string;
  minutes: number;
  message: string;
  created_at: string;
};

function kitchenAlertText(alert: KitchenAlert): string {
  const order = `${etiquetaMesa(alert.table_number, alert.customer_name)} · Orden #${String(alert.order_id).padStart(4, "0")}`;
  return alert.type === "removed"
    ? `${order}: cocina retiró ${alert.item_name} de la comanda. La cuenta fue actualizada.`
    : `${order}: cocina avisa una demora de ${alert.minutes} minutos${alert.message ? `. ${alert.message}` : "."}`;
}

function playDing() {
  void playAlertSound("waiter");
  vibrateDevice([250, 100, 250, 100, 400]);
}

const toolbarAction = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.96]!";

function PedidosContent() {
  const searchParams = useSearchParams();
  const mesaParam = searchParams.get("mesa");
  const shouldReduceMotion = useReducedMotion();
  const [menuItems, setMenuItems] = useState<CartaItemBase[]>([]);
  const [tables, setTables] = useState<TableStatus[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | "all">("all");
  const [menuLoadState, setMenuLoadState] = useState<"loading" | "ready" | "error" | "waiting">("loading");
  const pollingRef = useRef(false);
  const retryPollAtRef = useRef(0);
  const refreshCategoriesAtRef = useRef(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [tableNumber, setTableNumber] = useState(mesaParam || "1");
  const [previousMesaParam, setPreviousMesaParam] = useState(mesaParam);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [addedItemId, setAddedItemId] = useState<number | null>(null);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Vista: "plano" (Mapa grande de mesas) o "carta" (Toma de pedidos)
  const [viewMode, setViewMode] = useState<"plano" | "carta">(mesaParam ? "carta" : "plano");
  const [tableFilter, setTableFilter] = useState<"all" | "Libre" | "Ocupada" | "Por Cobrar">("all");

  const user = useStaffUser([1, 2]);
  const [readyOrders, setReadyOrders] = useState<ReadyOrder[]>([]);
  const [kitchenAlerts, setKitchenAlerts] = useState<KitchenAlert[]>([]);
  // Alertas de sonido, vibración y notificaciones del mesero
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const { audioReady, notifPerm } = useStaffAlerts();
  const [audioTestCount, setAudioTestCount] = useState(0);
  const [readyAlertBanner, setReadyAlertBanner] = useState<string | null>(null);
  const knownReadyIdsRef = useRef<Set<number> | null>(null);
  const prevAvailableIdsRef = useRef<Set<number>>(new Set());
  // Toast de confirmación al marcar como servido
  const [servidoToast, setServidoToast] = useState<{ mesa: number; id: number } | null>(null);

  const [categories, setCategories] = useState<{ id: number | "all"; name: string }[]>([
    { id: "all", name: "Todos" },
  ]);

  const [itemForOptions, setItemForOptions] = useState<PricedMenuItem | null>(null);
  const [extraNote, setExtraNote] = useState<string>("");
  const [modalQuantity, setModalQuantity] = useState<number>(1);

  // Búsqueda instantánea y toma rápida de pedidos
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [compactView, setCompactView] = useState<boolean>(false);
  const [takeawayCustomer, setTakeawayCustomer] = useState<string>("");
  const comandaRef = useRef<HTMLDivElement | null>(null);
  const isParaLlevar = tableNumber === "0";
  const [tableConsumption, setTableConsumption] = useState<TableConsumptionData | null>(null);
  const [loadingConsumption, setLoadingConsumption] = useState(false);

  if (mesaParam !== previousMesaParam) {
    setPreviousMesaParam(mesaParam);
    if (mesaParam) {
      setTableNumber(mesaParam);
      setViewMode("carta");
    }
  }

  const showServidoToast = (mesa: number, id: number) => {
    setServidoToast({ mesa, id });
    setTimeout(() => setServidoToast(null), 3000);
  };

  const flashAdded = (itemId: number) => {
    setAddedItemId(itemId);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setAddedItemId(null), 900);
  };

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const handleActivateAndTestAudio = async () => {
    await unlockAudio();
    soundEnabledRef.current = true;
    setSoundEnabled(true);
    await playAlertSound("waiter");
    vibrateDevice([250, 100, 250]);
  };

  const handleEnableWaiterNotifications = async () => {
    await unlockAudio();
    const perm = await requestNotificationPermission();
    if (perm === "granted") {
      await triggerStaffAlert({
        soundEnabled: soundEnabledRef.current,
        variant: "waiter",
        vibrationPattern: [220, 80, 220],
        title: "Alertas de Mesero activadas",
        body: "Tu celular sonará y vibrará por pedidos listos, demoras y platos retirados.",
        tag: "waiter-test",
        url: "/pedidos",
      });
    }
  };

  const loadData = useCallback(async () => {
    if (pollingRef.current || Date.now() < retryPollAtRef.current) return;
    pollingRef.current = true;

    async function readList<T>(path: string, isPublic = false): Promise<T[] | null> {
      try {
        const options = { cache: "no-store", signal: AbortSignal.timeout(8000) } as const;
        const response = isPublic ? await fetch(`${API_BASE}${path}`, options) : await apiFetch(path, options);
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After")) || 15;
          retryPollAtRef.current = Math.max(retryPollAtRef.current, Date.now() + seconds * 1000);
        }
        if (!response.ok) return null;
        const data = await response.json();
        return Array.isArray(data) ? data : null;
      } catch {
        return null;
      }
    }

    try {
      const [freshMenu, freshTables, orders, cats, alerts] = await Promise.all([
        readList<CartaItemBase>("/menu", true),
        readList<TableStatus>("/tables/status"),
        readList<ReadyOrder>("/orders"),
        Date.now() >= refreshCategoriesAtRef.current ? readList<{ id: number; name: string }>("/categories", true) : null,
        readList<KitchenAlert>("/orders/alerts"),
      ]);

      if (freshMenu) {
        setMenuItems(freshMenu);
        setMenuLoadState("ready");
      } else {
        setMenuLoadState(Date.now() < retryPollAtRef.current ? "waiting" : "error");
      }
      if (freshTables) setTables(freshTables);

      const freshReady = orders?.filter((order) => order.status === "Completado");
      const nuevosListos = freshReady?.filter((order) => knownReadyIdsRef.current?.has(Number(order.id)) === false) ?? [];
      if (freshReady) {
        knownReadyIdsRef.current = new Set(freshReady.map((order) => Number(order.id)));
        setReadyOrders(freshReady);
      }
      if (cats) {
        setCategories([{ id: "all", name: "Todos" }, ...cats]);
        refreshCategoriesAtRef.current = Date.now() + 30_000;
      }
      if (alerts) {
        const currentUser = JSON.parse(localStorage.getItem("user") || "{}");
        const alertKey = `kitchen-alerts-${currentUser.id || "unknown"}`;
        const dismissed: number[] = JSON.parse(localStorage.getItem(`${alertKey}-dismissed`) || "[]");
        setKitchenAlerts(alerts.filter((alert) => !dismissed.includes(alert.id)));
        const lastNotified = Number(localStorage.getItem(`${alertKey}-last-notified`) || 0);
        const unseen = alerts.filter((alert) => alert.id > lastNotified);
        if (unseen.length > 0) {
          const latest = unseen[0];
          localStorage.setItem(`${alertKey}-last-notified`, String(latest.id));
          const ageMs = Date.now() - new Date(latest.created_at).getTime();
          if (ageMs >= 0 && ageMs < 5 * 60 * 1000) {
            void triggerStaffAlert({
              soundEnabled: soundEnabledRef.current,
              variant: "warning",
              vibrationPattern: [250, 100, 250, 100, 400],
              title: latest.type === "removed" ? "Cocina retiró un plato" : "Cocina informa una demora",
              body: kitchenAlertText(latest),
              tag: `kitchen-alert-${latest.id}`,
              url: "/pedidos",
            });
          }
        }
      }

      if (nuevosListos.length > 0) {
        const primero = nuevosListos[0];
        const msg =
          nuevosListos.length === 1
            ? `¡Pedido de ${etiquetaMesa(primero.table_number, primero.customer_name)} listo para servir! (Orden #${String(primero.id).padStart(4, "0")})`
            : `¡${nuevosListos.length} pedidos listos en cocina para servir!`;
        setReadyAlertBanner(msg);
        setTimeout(() => setReadyAlertBanner((prev) => (prev === msg ? null : prev)), 5000);
        void triggerStaffAlert({
          soundEnabled: soundEnabledRef.current,
          variant: "waiter",
          vibrationPattern: [280, 100, 280, 100, 420],
          title: "¡Pedido listo en Cocina!",
          body: msg,
          tag: `waiter-ready-${primero.id}`,
          url: "/pedidos",
        });
      } else if (freshMenu) {
        const recienAgotados = freshMenu.filter((item) => !item.is_available && prevAvailableIdsRef.current.has(item.id));
        if (recienAgotados.length > 0) {
          void triggerStaffAlert({
            soundEnabled: soundEnabledRef.current,
            variant: "warning",
            vibrationPattern: [160, 80, 160],
            title: "Aviso de Cocina: Agotado",
            body: `Se agotó: ${recienAgotados.map((item) => item.name).join(", ")}`,
            tag: "waiter-stock-alert",
            url: "/pedidos",
          });
        }
      }

      if (freshMenu) {
        prevAvailableIdsRef.current = new Set(freshMenu.filter((item) => item.is_available).map((item) => item.id));
      }
    } catch (err) {
      console.error("Error al cargar datos:", err);
    } finally {
      pollingRef.current = false;
    }
  }, []);

  const dismissKitchenAlert = (id: number) => {
    const currentUser = JSON.parse(localStorage.getItem("user") || "{}");
    const alertKey = `kitchen-alerts-${currentUser.id || "unknown"}-dismissed`;
    const dismissed: number[] = JSON.parse(localStorage.getItem(alertKey) || "[]");
    localStorage.setItem(alertKey, JSON.stringify([...new Set([...dismissed, id])].slice(-100)));
    setKitchenAlerts((prev) => prev.filter((alert) => alert.id !== id));
  };

  useEffect(() => {
    if (!user) return;
    const initial = window.setTimeout(loadData, 0);
    const interval = setInterval(loadData, 3000);
    return () => {
      window.clearTimeout(initial);
      clearInterval(interval);
    };
  }, [loadData, user]);

  const openTableConsumption = async (mesaNum: number) => {
    if (mesaNum <= 0) return;
    setLoadingConsumption(true);
    setTableConsumption({
      table_number: mesaNum,
      total_amount: 0,
      orders_count: 0,
      orders: [],
    });
    try {
      const res = await apiFetch(`/tables/${mesaNum}/orders`, { cache: "no-store" });
      if (res.ok) {
        setTableConsumption(await res.json());
      }
    } catch (err) {
      console.error("Error cargando consumo de mesa:", err);
    } finally {
      setLoadingConsumption(false);
    }
  };

  const selectMesaAndGoToMenu = (mesaNum: number) => {
    setSuccessMsg("");
    setTableNumber(mesaNum.toString());
    setViewMode("carta");
  };

  const openDishOptions = (item: CartaItemBase) => {
    if (!item.is_available || !tienePrecioCarta(item)) return;
    setItemForOptions(item);
    setExtraNote("");
    setModalQuantity(1);
  };

  const handleItemClick = (item: CartaItemBase) => {
    if (!item.is_available || !tienePrecioCarta(item)) return;
    addToCart(item);
    flashAdded(item.id);
  };

  const confirmDishOptions = () => {
    if (!itemForOptions) return;
    addToCart(itemForOptions, extraNote.trim(), modalQuantity);
    flashAdded(itemForOptions.id);
    setItemForOptions(null);
  };

  const addToCart = (item: PricedMenuItem, notes: string = "", qty: number = 1) => {
    if (!item.is_available) return;
    setSuccessMsg("");
    const safeQty = Math.max(1, qty);
    const cartKey = `${item.id}-${notes.trim()}`;
    setCart(prev => {
      const existing = prev.find(i => i.cartKey === cartKey);
      if (existing) {
        return prev.map(i => i.cartKey === cartKey ? { ...i, quantity: i.quantity + safeQty } : i);
      }
      return [...prev, { ...item, cartKey, quantity: safeQty, notes }];
    });
  };

  const updateQuantity = (cartKey: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.cartKey === cartKey) {
        const newQ = item.quantity + delta;
        return newQ > 0 ? { ...item, quantity: newQ } : item;
      }
      return item;
    }));
  };

  const removeItem = (cartKey: string) => {
    setCart(prev => prev.filter(item => item.cartKey !== cartKey));
  };

  const updateNotes = (cartKey: string, notes: string) => {
    setCart(prev => prev.map(item => item.cartKey === cartKey ? { ...item, notes } : item));
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);

  const submitOrder = async () => {
    if (cart.length === 0) return;

    const parsedTable = parseInt(tableNumber, 10);
    const mesaFinal = Number.isNaN(parsedTable) ? 1 : parsedTable;
    const clienteLlevar = mesaFinal === 0 ? takeawayCustomer.trim() : "";

    if (mesaFinal > 0) {
      const mesaEstado = tables.find((t) => t.table_number === mesaFinal);
      if (mesaEstado && mesaEstado.status !== "Libre") {
        const ok = confirm(
          `La Mesa ${mesaFinal} ya está ${mesaEstado.status} (Consumo actual: S/ ${(mesaEstado.total_amount || 0).toFixed(2)}).\n\n¿Confirmas agregar este pedido adicional a la misma Mesa ${mesaFinal}?`
        );
        if (!ok) return;
      }
    }

    setIsSubmitting(true);

    const payload = {
      table_number: mesaFinal,
      customer_name: clienteLlevar,
      waiter_id: user?.id || 2,
      items: cart.map(item => ({
        menu_item_id: item.id,
        quantity: item.quantity,
        unit_price: item.price,
        notes: item.notes
      }))
    };

    try {
      const res = await apiFetch("/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      if (res.ok) {
        const data = await res.json();
        const msg = `¡Comanda enviada a Cocina (${etiquetaMesa(mesaFinal, clienteLlevar)})! Orden #${data.order_id}`;
        setSuccessMsg(msg);
        setTimeout(() => {
          setSuccessMsg((prev) => (prev === msg ? "" : prev));
        }, 6000);
        setCart([]);
        if (mesaFinal === 0) setTakeawayCustomer("");
        loadData();
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || "Hubo un error al enviar la orden a cocina");
        loadData();
      }
    } catch (err) {
      console.error(err);
      alert("Error de conexión al servidor");
    } finally {
      setIsSubmitting(false);
    }
  };




  const filteredItems = useMemo(() => {
    const base = searchQuery.trim()
      ? menuItems.filter((item) => {
          const catName = categories.find((c) => c.id === item.category_id)?.name || "";
          return coincideBusqueda(`${item.name} ${item.description || ""} ${catName}`, searchQuery);
        })
      : selectedCategory === "all"
      ? menuItems
      : menuItems.filter((i) => i.category_id === selectedCategory);
    return ordenarPlatosCarta(base);
  }, [menuItems, selectedCategory, searchQuery, categories]);

  const filteredTables = tables.filter((table) => tableFilter === "all" || table.status === tableFilter);
  const salonTables = filteredTables.filter((table) => table.table_number <= 8);
  const terrazaTables = filteredTables.filter((table) => table.table_number >= 9);

  const currentTableInfo = tables.find(t => t.table_number === parseInt(tableNumber));
  const menuUnavailable = menuLoadState === "error" || menuLoadState === "waiting";

  return (
    <div className="panel-motion min-h-screen bg-zinc-950 text-foreground pb-24 overflow-x-hidden">

      {/* ===== BANNER FLOTANTE DE NUEVO PEDIDO LISTO EN COCINA ===== */}
      <AnimatePresence>
        {readyAlertBanner && (
          <motion.div
            key="ready-alert-banner"
            initial={{ opacity: 0, y: -40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-[9998] w-[calc(100vw-2rem)] max-w-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-zinc-950 font-black text-center text-xs sm:text-sm px-5 py-3 rounded-full shadow-[0_0_30px_rgba(16,185,129,0.5)] flex items-center justify-center gap-2.5 border border-white/30"
          >
            <BellRing className="w-5 h-5 motion-safe:animate-bounce shrink-0" />
            <span>{readyAlertBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== TOAST FLOTANTE DE CONFIRMACIÓN ===== */}
      <AnimatePresence>
        {servidoToast && (
          <motion.div
            key="servido-toast"
            initial={{ opacity: 0, y: -30, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            className="fixed top-6 left-4 right-4 sm:left-auto sm:right-6 z-[9999] max-w-[calc(100vw-2rem)] sm:max-w-md flex items-center gap-3 px-4 sm:px-5 py-4 rounded-2xl bg-emerald-500 text-black shadow-[0_8px_32px_rgba(16,185,129,0.45)] border border-emerald-400"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <div>
              <div className="font-black text-sm">
                ¡Servicio confirmado para {etiquetaMesa(servidoToast.mesa)}!
              </div>
              <div className="text-[11px] font-semibold opacity-75">Pedido listo para cobrar en caja 💳</div>
            </div>
            {/* Barra de progreso */}
            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 3, ease: "linear" }}
              style={{ transformOrigin: "left" }}
              className="absolute bottom-0 left-0 h-1 w-full bg-black/20 rounded-b-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
      {/* Header Sticky */}
      <div className="panel-toolbar border-b border-white/5 bg-zinc-900/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 min-h-16 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Volver al inicio" className={`${toolbarAction} flex items-center gap-2 rounded-md text-sm font-semibold text-zinc-400 hover:text-brand-400`}>
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="h-6 w-px bg-white/10" />
            <Link href="/" className="flex items-center gap-2.5">
              <Logo size={36} showText={false} />
              <div>
                <span className="font-black text-sm leading-tight text-white block">{RESTAURANT_NAME}</span>
                <span className="text-[10px] text-brand-400 font-bold uppercase tracking-widest block">Terminal de Meseros</span>
              </div>
            </Link>
          </div>


          {/* Selector de Modos: Plano vs Carta + Para Llevar */}
          <div className="order-last w-full sm:order-none sm:w-auto grid grid-cols-3 sm:flex items-center bg-zinc-950 p-1.5 rounded-2xl border border-white/10 gap-1 overflow-hidden">
            <motion.button
              type="button"
              onClick={() => setViewMode("plano")}
              aria-pressed={viewMode === "plano"}
              className={`${toolbarAction} relative min-w-0 justify-center flex items-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer ${
                viewMode === "plano" ? "text-primary-foreground" : "text-zinc-400 hover:text-white"
              }`}
            >
              {viewMode === "plano" && (
                <motion.span
                  layoutId={shouldReduceMotion ? undefined : "view-mode-pill"}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-primary shadow-lg shadow-primary/25"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-1.5 min-w-0">
                <Grid3X3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate sm:hidden">Mesas</span>
                <span className="hidden sm:inline whitespace-nowrap">Plano de Mesas</span>
              </span>
            </motion.button>
            <motion.button
              type="button"
              onClick={() => {
                setSuccessMsg("");
                if (isParaLlevar) setTableNumber("1");
                setViewMode("carta");
              }}
              aria-pressed={viewMode === "carta" && !isParaLlevar}
              className={`${toolbarAction} relative min-w-0 justify-center flex items-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer ${
                viewMode === "carta" && !isParaLlevar ? "text-primary-foreground" : "text-zinc-400 hover:text-white"
              }`}
            >
              {viewMode === "carta" && !isParaLlevar && (
                <motion.span
                  layoutId={shouldReduceMotion ? undefined : "view-mode-pill"}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-primary shadow-lg shadow-primary/25"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-1.5 min-w-0">
                <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate sm:hidden">
                  {isParaLlevar ? "Mesas" : `Mesa ${tableNumber}`}
                </span>
                <span className="hidden sm:inline whitespace-nowrap">
                  {isParaLlevar ? "Carta / Mesas" : `Tomar Pedido (Mesa ${tableNumber})`}
                </span>
              </span>
            </motion.button>
            <motion.button
              type="button"
              onClick={() => {
                setSuccessMsg("");
                setTableNumber("0");
                setViewMode("carta");
              }}
              aria-pressed={viewMode === "carta" && isParaLlevar}
              className={`${toolbarAction} relative min-w-0 justify-center flex items-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer ${
                viewMode === "carta" && isParaLlevar
                  ? "text-white"
                  : "text-violet-300 hover:text-white bg-violet-500/10 border border-violet-500/25"
              }`}
            >
              {viewMode === "carta" && isParaLlevar && (
                <motion.span
                  layoutId={shouldReduceMotion ? undefined : "view-mode-pill"}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-violet-600 shadow-lg shadow-violet-500/25"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-1.5 min-w-0">
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate sm:hidden">Llevar</span>
                <span className="hidden sm:inline whitespace-nowrap">Para Llevar</span>
              </span>
            </motion.button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            {notifPerm !== "unsupported" && (
              <button
                type="button"
                onClick={handleEnableWaiterNotifications}
                className={`${toolbarAction} flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  notifPerm === "granted"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                    : notifPerm === "denied"
                    ? "bg-zinc-800 text-zinc-500 border-white/5"
                    : "bg-brand-500/20 text-brand-300 border-brand-500/40 hover:bg-brand-500/30"
                }`}
                title={
                  notifPerm === "granted"
                    ? "Notificaciones activas (toca para probar sonido y vibración)"
                    : notifPerm === "denied"
                    ? "Notificaciones bloqueadas en la configuración del navegador"
                    : "Activar notificaciones y vibración en tu celular"
                }
              >
                <Bell aria-hidden className="size-4" />
                <span className="hidden sm:inline">
                  {notifPerm === "granted" ? "Notif. ON" : notifPerm === "denied" ? "Bloqueadas" : "Activar Notif."}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (soundEnabled && !audioReady) {
                  void handleActivateAndTestAudio();
                  return;
                }
                void unlockAudio();
                const next = !soundEnabled;
                soundEnabledRef.current = next;
                setSoundEnabled(next);
                if (next) playDing();
              }}
              aria-label="Sonido y vibración de los avisos"
              aria-pressed={soundEnabled}
              className={`${toolbarAction} flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                soundEnabled
                  ? "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30"
                  : "bg-zinc-800 text-zinc-400 border-white/5 hover:text-white"
              }`}
              title="Activar/Silenciar sonido y vibración de avisos de cocina"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden md:inline">{soundEnabled ? "Sonido + Vib." : "Silenciado"}</span>
            </button>

            {soundEnabled && (
              <button
                type="button"
                onClick={() => {
                  setAudioTestCount((count) => count + 1);
                  void handleActivateAndTestAudio();
                }}
                className={`${toolbarAction} inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-brand-300 border border-white/10 cursor-pointer`}
                title="Probar sonido y vibración ahora"
              >
                Probar
                <motion.span
                  key={audioTestCount}
                  aria-hidden
                  className="inline-flex origin-top text-amber-300"
                  animate={audioTestCount > 0 && shouldReduceMotion === false ? { rotate: [0, -18, 16, -10, 8, 0] } : undefined}
                  transition={{ duration: 0.45 }}
                >
                  <Bell className="size-3.5" />
                </motion.span>
              </button>
            )}

            {user && (
              <div className="flex items-center gap-2 px-3.5 py-2 bg-zinc-800/80 rounded-xl border border-white/5 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
                <span className="text-zinc-400 hidden md:inline">Mesero:</span>
                <span className="font-bold text-white max-w-[90px] sm:max-w-none truncate">{user.name}</span>
              </div>
            )}

            {user?.role_id === 1 && (
              <Link
                href="/dashboard"
                className={`${toolbarAction} text-xs font-bold px-3 py-2 rounded-xl bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 flex items-center gap-1.5`}
                title="Panel de Administración"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Panel Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("user");
                window.location.href = "/login";
              }}
              className={`${toolbarAction} text-xs px-3 py-2 rounded-xl border border-red-500/20 text-red-400 hover:bg-red-500/10 font-semibold flex items-center gap-1.5 cursor-pointer`}
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cerrar Sesión</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">

        {/* Aviso de 1 toque para desbloquear audio en iPhone / Android */}
        {soundEnabled && !audioReady && (
          <button
            type="button"
            onClick={() => void handleActivateAndTestAudio()}
            className="w-full mb-5 p-3.5 rounded-2xl bg-brand-500/15 hover:bg-brand-500/25 border border-brand-500/40 text-brand-200 text-xs font-bold flex items-center justify-between gap-3 text-left transition cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Volume2 className="w-4 h-4 text-brand-400 shrink-0" />
              <span>
                <strong>Toca aquí para activar el sonido en tu celular</strong>{" "}
                <span className="text-brand-300/80 font-normal">(en iPhone asegúrate de quitar el botón lateral de silencio)</span>
              </span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-brand-500 text-zinc-950 font-black text-[11px] shrink-0">
              Activar
            </span>
          </button>
        )}

        {/* COMUNICACIÓN COCINERO -> MESERO: Alerta de Platos Listos */}
        {kitchenAlerts.length > 0 && (
          <section aria-label="Avisos de cocina" className="mb-5 space-y-2">
            {kitchenAlerts.map((alert) => (
              <div key={alert.id} role="alert" className={`flex items-start justify-between gap-3 p-4 rounded-2xl border ${alert.type === "removed" ? "bg-rose-500/10 border-rose-500/40 text-rose-100" : "bg-brand-500/10 border-brand-500/40 text-brand-100"}`}>
                <div className="flex gap-3 items-start"><AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" /><div><strong className="text-sm">{alert.type === "removed" ? "Plato retirado" : "Demora en cocina"}</strong><p className="text-xs mt-1">{kitchenAlertText(alert)}</p></div></div>
                <button type="button" onClick={() => dismissKitchenAlert(alert.id)} aria-label="Descartar aviso" className="p-1 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
              </div>
            ))}
          </section>
        )}
        {readyOrders.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 backdrop-blur-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-[0_0_30px_rgba(16,185,129,0.15)]"
          >
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-2xl motion-safe:animate-bounce">
                <BellRing className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-emerald-400 uppercase tracking-wider">
                    ¡Aviso de Cocina: {readyOrders.length} {readyOrders.length === 1 ? 'comanda lista' : 'comandas listas'} para servir!
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    Listo en barra
                  </span>
                </div>
                <p className="text-xs text-zinc-300 mt-1">
                  El cocinero terminó la preparación. Por favor, recoge el pedido y sírvelo en la mesa correspondiente.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
              {readyOrders.map((ro) => (
                <button
                  key={ro.id}
                  onClick={async () => {
                    // Sonido + toast de confirmación
                    playDing();
                    showServidoToast(ro.table_number, ro.id);
                    // Marca como Servido: desaparece de la alerta de barra pero la mesa sigue Por Cobrar en Caja
                    await apiFetch(`/orders/${ro.id}/status`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: "Servido" })
                    });
                    loadData();
                  }}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl transition-all active:scale-95 shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> {etiquetaMesa(ro.table_number, ro.customer_name)}: Servido ✓
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 1: PLANO GENERAL DE MESAS GRANDE (Item Solicitado por el Usuario) */}
        {/* ========================================================================= */}
        {viewMode === "plano" && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ duration: 0.3 }}
            className="space-y-10"
          >
            {/* Banner superior con resumen */}
            <div className="bg-zinc-900/60 border border-white/10 rounded-3xl p-6 lg:p-8 backdrop-blur-md flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h1 className="text-3xl font-black text-white mb-2 flex items-center gap-3">
                  <Grid3X3 className="w-8 h-8 text-primary" />
                  Plano del Restaurante
                </h1>
                <p className="text-zinc-400 text-sm">
                  Selecciona cualquier mesa para abrir o continuar la comanda del cliente.
                </p>
              </div>

              {/* Leyenda + Botón directo Para Llevar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTableNumber("0");
                    setViewMode("carta");
                  }}
                  className="px-5 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Pedido Para Llevar (Sin Mesa)</span>
                </button>
                <div className="flex flex-wrap gap-4 bg-zinc-950/80 p-4 rounded-2xl border border-white/5 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)]" />
                    <span className="text-emerald-400">Libre (Disponible)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.7)]" />
                    <span className="text-amber-400">Ocupada (En Cocina)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.7)]" />
                    <span className="text-blue-400">Por Cobrar (Cuenta)</span>
                  </div>
                </div>
              </div>
            </div>

            <div role="group" aria-label="Filtrar mesas por estado" className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
              {([
                ["all", "Todas", tables.length, "text-white border-white/15"],
                ["Libre", "Libres", tables.filter((table) => table.status === "Libre").length, "text-emerald-300 border-emerald-500/30"],
                ["Ocupada", "En cocina", tables.filter((table) => table.status === "Ocupada").length, "text-amber-300 border-amber-500/30"],
                ["Por Cobrar", "Por cobrar", tables.filter((table) => table.status === "Por Cobrar").length, "text-blue-300 border-blue-500/30"],
              ] as const).map(([filter, label, count, color]) => (
                <button key={filter} type="button" aria-pressed={tableFilter === filter} onClick={() => setTableFilter(filter)} className={`rounded-2xl border bg-zinc-900/80 p-3 text-left transition-colors hover:bg-zinc-800 ${color} ${tableFilter === filter ? "ring-2 ring-brand-400/70" : ""}`}>
                  <span className="block text-2xl font-black">{count}</span><span className="text-xs font-semibold">{label}</span>
                </button>
              ))}
            </div>
            {(readyOrders.length > 0 || kitchenAlerts.length > 0) && (
              <p className="text-xs text-zinc-300">{readyOrders.length} listas para servir · {kitchenAlerts.length} avisos de cocina pendientes</p>
            )}
            {filteredTables.length === 0 && <div className="text-center py-10 rounded-2xl border border-white/10 bg-zinc-900/50 text-zinc-300 text-sm">No hay mesas en este estado.</div>}

            {/* SECCIÓN 1: SALÓN PRINCIPAL (Mesas 1 a 8) */}
            {salonTables.length > 0 && <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-primary/20 rounded-xl">
                  <UtensilsCrossed className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-white">Salón Principal</h2>
                  <p className="text-xs text-zinc-400">Mesas 1 a 8 • Zona central del restaurante</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {salonTables.map((tbl) => (
                  <TableCardBig 
                    key={tbl.table_number} 
                    tbl={tbl} 
                    userRole={user?.role_id}
                    onSelect={() => selectMesaAndGoToMenu(tbl.table_number)}
                    onViewOrder={() => openTableConsumption(tbl.table_number)}
                  />
                ))}
              </div>
            </div>}

            {/* SECCIÓN 2: ZONA TERRAZA & BAR (Mesas 9 a 12) */}
            {terrazaTables.length > 0 && <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-primary/20 rounded-xl">
                  <Sparkles className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-white">Zona de terraza y bar norteño</h2>
                  <p className="text-xs text-zinc-400">Mesas 9 a 12 • Ambiente al aire libre</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {terrazaTables.map((tbl) => (
                  <TableCardBig 
                    key={tbl.table_number} 
                    tbl={tbl} 
                    userRole={user?.role_id}
                    onSelect={() => selectMesaAndGoToMenu(tbl.table_number)}
                    onViewOrder={() => openTableConsumption(tbl.table_number)}
                  />
                ))}
              </div>
            </div>}
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 2: TOMA DE COMANDA Y CARTA (Con Barra de Mesa Rápida) */}
        {/* ========================================================================= */}
        {viewMode === "carta" && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ duration: 0.3 }}
          >
            {/* Cabecera de Mesa Activa / Para Llevar */}
            <div className={`bg-zinc-900/60 border rounded-3xl p-6 mb-8 backdrop-blur-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
              isParaLlevar ? "border-violet-500/40" : "border-white/10"
            }`}>
              <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <div className={`w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-2xl border flex items-center justify-center font-black text-xl sm:text-2xl shadow-lg ${
                  isParaLlevar
                    ? "bg-violet-500/20 border-violet-500/40 text-violet-300 shadow-violet-500/20"
                    : "bg-primary/20 border-primary/30 text-primary shadow-primary/20"
                }`}>
                  {isParaLlevar ? <ShoppingBag className="w-7 h-7" /> : `M${tableNumber}`}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-black text-white">
                      {isParaLlevar ? "Pedido Para Llevar" : `Comanda Mesa ${tableNumber}`}
                    </h2>
                    {isParaLlevar ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-violet-500/20 text-violet-300 border border-violet-500/30">
                        Sin Mesa • Empaque
                      </span>
                    ) : (
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                        currentTableInfo?.status === "Libre" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" :
                        currentTableInfo?.status === "Ocupada" ? "bg-amber-500/20 text-amber-400 border border-amber-500/30 motion-safe:animate-pulse" :
                        "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                      }`}>
                        {currentTableInfo?.status || "Libre"}
                      </span>
                    )}
                  </div>
                  {isParaLlevar ? (
                    <div className="mt-2 max-w-sm">
                      <input
                        type="text"
                        value={takeawayCustomer}
                        onChange={(e) => setTakeawayCustomer(e.target.value)}
                        placeholder="Nombre para bolsa/ticket (opcional, ej. Carlos)"
                        className="w-full px-3 py-1.5 bg-zinc-950 border border-violet-500/30 rounded-xl text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <p className="text-xs text-zinc-400">
                        {currentTableInfo && currentTableInfo.status !== "Libre"
                          ? `Consumo abierto: S/ ${(currentTableInfo.total_amount || 0).toFixed(2)} (${currentTableInfo.orders_count || 1} ${(currentTableInfo.orders_count || 1) === 1 ? "comanda" : "comandas"}). Lo que envíes se suma a su cuenta.`
                          : "Mesa lista para registrar una nueva orden de comida."}
                      </p>
                      {currentTableInfo && currentTableInfo.status !== "Libre" && (
                        <button
                          type="button"
                          onClick={() => openTableConsumption(parseInt(tableNumber, 10))}
                          className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-brand-300 border border-white/10 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver lo pedido
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Botón para cambiar de mesa */}
              <motion.button
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                onClick={() => setViewMode("plano")}
                className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border border-white/5"
              >
                <Grid3X3 className="w-4 h-4 text-primary" />
                Cambiar de Mesa en el Plano
              </motion.button>
            </div>

            {/* Selector de Mesas Rápido + Para Llevar */}
            <div className="mb-8">
              <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">
                Selección rápida de mesa o para llevar:
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-[auto_repeat(12,minmax(0,1fr))] gap-2">
                <motion.button
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                  onClick={() => setTableNumber("0")}
                  className={`py-2.5 px-3 rounded-xl font-black text-xs transition-all border flex items-center justify-center gap-1 col-span-2 sm:col-span-1 cursor-pointer ${
                    isParaLlevar
                      ? "bg-violet-600 text-white border-violet-400 shadow-lg shadow-violet-600/30"
                      : "bg-violet-500/10 text-violet-300 border-violet-500/30 hover:bg-violet-500/20"
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Llevar</span>
                </motion.button>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((num) => {
                  const tbl = tables.find(t => t.table_number === num);
                  const isSel = tableNumber === num.toString();
                  const st = tbl?.status || "Libre";

                  return (
                    <motion.button
                      key={num}
                      type="button"
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                      animate={shouldReduceMotion ? undefined : { scale: isSel ? 1.05 : 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 30 }}
                      onClick={() => {
                        setSuccessMsg("");
                        setTableNumber(num.toString());
                      }}
                      className={`py-2.5 rounded-xl font-black text-xs transition-all border relative flex items-center justify-center gap-1 ${
                        isSel
                          ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/30"
                          : st === "Libre"
                          ? "bg-zinc-900/60 text-zinc-300 border-emerald-500/20 hover:border-emerald-500/50"
                          : st === "Ocupada"
                          ? "bg-brand-500/10 text-brand-300 border-brand-500/30 hover:bg-brand-500/20"
                          : "bg-blue-500/10 text-blue-300 border-blue-500/30 hover:bg-blue-500/20"
                      }`}
                      title={`Mesa ${num}: ${st}`}
                    >
                      <span>M{num}</span>
                      {st !== "Libre" && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            st === "Ocupada" ? "bg-amber-400" : "bg-blue-400"
                          }`}
                        />
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* CONTENEDOR PRINCIPAL: CARTA + COMANDA */}
            <div className="grid lg:grid-cols-3 gap-6 lg:gap-10">
              {/* Sección Menú */}
              <div className="lg:col-span-2 min-w-0">
                {/* Buscador instantáneo + Selector de vista */}
                <div className="flex flex-col sm:flex-row gap-3 mb-4">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar un plato de la carta"
                      className="w-full pl-10 pr-20 py-3 bg-zinc-900/90 border border-white/10 rounded-2xl text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-brand-500 transition-colors"
                    />
                    {searchQuery && (
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded-full">
                          {filteredItems.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-white/5"
                          aria-label="Limpiar búsqueda"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Toggle Tarjetas vs Lista Rápida */}
                  <div className="flex items-center bg-zinc-900 border border-white/10 rounded-2xl p-1 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setCompactView(false)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        !compactView ? "bg-primary text-primary-foreground" : "text-zinc-400 hover:text-white"
                      }`}
                      title="Vista con fotos"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Tarjetas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompactView(true)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        compactView ? "bg-primary text-primary-foreground" : "text-zinc-400 hover:text-white"
                      }`}
                      title="Vista rápida sin fotos para tomar pedidos velozmente"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Rápida</span>
                    </button>
                  </div>
                </div>

                {/* Categorías visibles (sin ocultarse en scroll) */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {categories.map((cat) => (
                    <motion.button
                      key={cat.id}
                      type="button"
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setSearchQuery("");
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCategory === cat.id && !searchQuery.trim()
                          ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                          : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
                      }`}
                    >
                      {cat.name}
                    </motion.button>
                  ))}
                </div>

                {menuItems.some((item) => item.price === null) && !menuItems.some(tienePrecioCarta) && (
                  <p className="mb-4 text-sm text-zinc-400">
                    Los platos podrán agregarse a la comanda cuando el administrador guarde sus precios.
                  </p>
                )}

                {menuUnavailable && (
                  <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                    <p>{menuItems.length > 0 ? "La carta no se pudo actualizar. Se muestran los últimos datos disponibles." : "No pudimos cargar la carta. Volveremos a intentarlo en breve."}</p>
                    {menuLoadState === "error" && (
                      <button type="button" onClick={() => void loadData()} className="font-bold underline underline-offset-4">
                        Reintentar
                      </button>
                    )}
                  </div>
                )}

                {menuLoadState === "loading" ? (
                  <div className="flex justify-center py-20">
                    <div className="w-10 h-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                  </div>
                ) : menuUnavailable && menuItems.length === 0 ? null : filteredItems.length === 0 ? (
                  <div className="text-center py-14 bg-zinc-900/50 border border-white/5 rounded-3xl space-y-3">
                    <p className="text-sm text-zinc-400">
                      {menuItems.length === 0 ? "Aún no hay platos en la carta." : "No encontramos platos con estos filtros."}
                    </p>
                    {menuItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedCategory("all");
                        }}
                        className="px-4 py-2 rounded-xl bg-brand-500 text-zinc-950 font-bold text-xs cursor-pointer"
                      >
                        Mostrar toda la carta
                      </button>
                    )}
                  </div>
                ) : compactView ? (
                  /* VISTA RÁPIDA COMPACTA */
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {filteredItems.map((item) => {
                      const isAdded = addedItemId === item.id;
                      const canOrder = item.is_available && tienePrecioCarta(item);
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                            !item.is_available
                              ? "bg-zinc-950/40 border-red-500/20 opacity-55"
                              : isAdded
                              ? "bg-emerald-500/15 border-emerald-500/50"
                              : "bg-zinc-900/70 border-white/10 hover:border-primary/40"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!canOrder}
                            onClick={() => handleItemClick(item)}
                            className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-white truncate">{item.name}</span>
                            </div>
                            <div className="text-xs font-black text-brand-400 mt-0.5">
                              {mostrarPrecioCarta(item.price)}
                              {!item.is_available && (
                                <span className="ml-2 text-rose-400 font-bold">• Agotado</span>
                              )}
                            </div>
                          </button>

                          {canOrder && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openDishOptions(item)}
                                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition"
                                title="Elegir cantidad o nota"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleItemClick(item)}
                                className={`px-3 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                                  isAdded
                                    ? "bg-emerald-500 text-black"
                                    : "bg-brand-500 hover:bg-brand-400 text-zinc-950"
                                }`}
                              >
                                {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                                <span>{isAdded ? "Listo" : "Pedir"}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2 xl:gap-6">
                    {filteredItems.map((item, i) => {
                      const canOrder = item.is_available && tienePrecioCarta(item);
                      const photo = resolveDishImageUrl(item.image_url);
                      return (
                        <motion.article
                          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: shouldReduceMotion ? 0 : Math.min(i, 8) * 0.025 }}
                          key={item.id}
                          className={`group flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-[#121214] shadow-lg shadow-black/25 transition-colors ${
                            item.is_available ? "border-amber-500/25 hover:border-amber-500/55" : "border-red-500/25"
                          }`}
                        >
                          <div className="relative h-44 w-full shrink-0 overflow-hidden bg-zinc-900 sm:h-40 xl:h-44">
                            <UtensilsCrossed aria-hidden className="absolute left-1/2 top-1/2 size-9 -translate-x-1/2 -translate-y-1/2 text-zinc-600" />
                            {photo && (
                              <img
                                key={photo}
                                src={photo}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                onError={(event) => { event.currentTarget.hidden = true; }}
                                className="relative h-full w-full object-cover object-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.04]"
                              />
                            )}
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-linear-to-b from-black/45 to-transparent" />
                            <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-1.5 sm:inset-x-4 sm:top-4">
                              {item.includes_entrada && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-zinc-950">
                                  <Star aria-hidden className="size-3 fill-current" /> Inc. entrada
                                </span>
                              )}
                              <span className="ml-auto whitespace-nowrap rounded-full border border-amber-500/35 bg-zinc-950/90 px-3 py-1.5 text-xs font-bold tabular-nums text-amber-300">
                                {mostrarPrecioCarta(item.price)}
                              </span>
                            </div>
                          </div>

                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-4 sm:p-5 xl:p-6">
                            <div className="min-w-0">
                              <h3 className="break-words font-display text-2xl leading-tight text-zinc-50">{item.name}</h3>
                              {item.description && <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-zinc-400">{item.description}</p>}
                            </div>

                            {canOrder && (
                              <div className="flex items-center gap-2">
                                <motion.button
                                  type="button"
                                  onClick={() => handleItemClick(item)}
                                  whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                                  whileHover={shouldReduceMotion ? undefined : { scale: 1.01 }}
                                  className={`flex-1 py-2.5 rounded-xl border transition-all font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                                    addedItemId === item.id
                                      ? "bg-emerald-500 text-black border-emerald-400 shadow-emerald-500/30"
                                      : "border-amber-500/30 bg-amber-500/10 text-amber-200 hover:border-amber-400 hover:bg-amber-400 hover:text-zinc-950"
                                  }`}
                                >
                                  <AnimatePresence mode="wait" initial={false}>
                                    {addedItemId === item.id ? (
                                      <motion.span
                                        key="added"
                                        initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                                        className="flex items-center gap-1.5"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Agregado</span>
                                      </motion.span>
                                    ) : (
                                      <motion.span
                                        key="idle"
                                        initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                                        className="flex items-center gap-1.5"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Agregar al pedido</span>
                                      </motion.span>
                                    )}
                                  </AnimatePresence>
                                </motion.button>
                                <button
                                  type="button"
                                  onClick={() => openDishOptions(item)}
                                  className="shrink-0 cursor-pointer rounded-xl border border-white/10 bg-zinc-900 p-2.5 text-zinc-300 transition-colors hover:border-amber-500/40 hover:text-amber-200"
                                  aria-label={`Cantidad o nota para ${item.name}`}
                                  title="Elegir cantidad o nota"
                                >
                                  <SlidersHorizontal className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                            {!item.is_available && (
                              <div className="w-full rounded-xl border border-red-500/25 bg-red-500/10 py-2.5 text-center text-xs font-bold text-red-300">
                                Agotado
                              </div>
                            )}
                          </div>
                        </motion.article>
                      );
                    })}

                  </div>
                )}
              </div>

              {/* Sección Comanda Actual */}
              <div ref={comandaRef} className="lg:col-span-1 min-w-0">
                <div className="sticky top-28 bg-zinc-900/90 border border-white/10 rounded-3xl p-4 sm:p-6 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/5">
                    <div className="flex items-center gap-3">
                      <div className="relative p-2.5 bg-primary/20 rounded-xl">
                        <ShoppingCart className="w-5 h-5 text-primary" />
                        <AnimatePresence>
                          {totalUnits > 0 && (
                            <motion.span
                              key={totalUnits}
                              initial={shouldReduceMotion ? false : { scale: 0.4, opacity: 0 }}
                              animate={{ scale: shouldReduceMotion ? 1 : [1.3, 1], opacity: 1 }}
                              exit={shouldReduceMotion ? undefined : { scale: 0.4, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 500, damping: 18 }}
                              className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-black flex items-center justify-center shadow-lg shadow-primary/30"
                            >
                              {totalUnits}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div>
                        <h2 className="text-xl font-black">Comanda Actual</h2>
                        <span className={`text-xs font-bold uppercase ${isParaLlevar ? "text-violet-300" : "text-primary"}`}>
                          {etiquetaMesa(parseInt(tableNumber, 10) || 0, takeawayCustomer)}
                        </span>
                      </div>
                    </div>
                    {cart.length > 0 && (
                      <motion.button
                        type="button"
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                        onClick={() => setCart([])}
                        className="text-xs text-zinc-500 hover:text-red-400 font-semibold px-2 py-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                      >
                        Vaciar
                      </motion.button>
                    )}
                  </div>

                  {successMsg && (
                    <motion.div
                      initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-4 rounded-2xl text-center mb-4"
                    >
                      <p className="font-bold text-xs sm:text-sm mb-2">{successMsg}</p>
                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => { setSuccessMsg(""); setViewMode("plano"); }}
                          className="text-xs font-bold underline hover:text-emerald-300 cursor-pointer"
                        >
                          Volver al plano
                        </button>
                        <span className="text-emerald-500/40">•</span>
                        <button
                          type="button"
                          onClick={() => setSuccessMsg("")}
                          className="text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                        >
                          Cerrar aviso
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {cart.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-sm">
                      La comanda está vacía.<br/>Agrega platos de la carta para {etiquetaMesa(parseInt(tableNumber, 10) || 0, takeawayCustomer)}.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-6">
                      <div className="flex flex-col gap-3 max-h-[38vh] overflow-y-auto pr-1 custom-scrollbar">
                        <AnimatePresence initial={false} mode="popLayout">
                          {cart.map(item => (
                            <motion.div
                              layout
                              key={item.cartKey}
                              initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={shouldReduceMotion ? undefined : { opacity: 0, x: -20, scale: 0.98 }}
                              transition={{ type: "spring", stiffness: 420, damping: 34 }}
                              className="bg-zinc-950/70 p-3.5 rounded-2xl border border-white/5"
                            >
                              <div className="flex justify-between items-start mb-1.5">
                                <div>
                                  <span className="font-bold text-sm text-white block">{item.name}</span>
                                  {item.notes && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-300 bg-brand-500/10 px-2 py-0.5 rounded-md border border-brand-500/20 mt-1">
                                      <Soup className="w-3 h-3 text-brand-400" />
                                      {item.notes}
                                    </span>
                                  )}
                                </div>
                                <span className="text-primary font-black text-sm whitespace-nowrap ml-2">
                                  S/ {(item.price * item.quantity).toFixed(2)}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 mt-2">
                                <div className="flex items-center gap-0.5 bg-zinc-900 rounded-lg p-0.5 border border-white/5">
                                  <motion.button
                                    type="button"
                                    whileTap={shouldReduceMotion ? undefined : { scale: 0.8 }}
                                    onClick={() => updateQuantity(item.cartKey, -1)}
                                    className="h-11 w-11 sm:h-8 sm:w-8 flex items-center justify-center rounded-md hover:text-primary hover:bg-white/5 transition-colors"
                                    aria-label={`Quitar una unidad de ${item.name}`}
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </motion.button>
                                  <AnimatePresence mode="popLayout" initial={false}>
                                    <motion.span
                                      key={item.quantity}
                                      initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
                                      className="w-6 text-center font-bold text-xs"
                                    >
                                      {item.quantity}
                                    </motion.span>
                                  </AnimatePresence>
                                  <motion.button
                                    type="button"
                                    whileTap={shouldReduceMotion ? undefined : { scale: 0.8 }}
                                    onClick={() => updateQuantity(item.cartKey, 1)}
                                    className="h-11 w-11 sm:h-8 sm:w-8 flex items-center justify-center rounded-md hover:text-primary hover:bg-white/5 transition-colors"
                                    aria-label={`Agregar una unidad de ${item.name}`}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </motion.button>
                                </div>
                                <motion.button
                                  type="button"
                                  whileTap={shouldReduceMotion ? undefined : { scale: 0.85 }}
                                  onClick={() => removeItem(item.cartKey)}
                                  className="h-11 w-11 sm:h-9 sm:w-9 flex items-center justify-center rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors ml-auto"
                                  aria-label={`Eliminar ${item.name} de la comanda`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </motion.button>
                              </div>
                              <input
                                type="text"
                                placeholder="Editar indicación (ej. bien dorado, sin sal)"
                                value={item.notes}
                                onChange={(e) => updateNotes(item.cartKey, e.target.value)}
                                className="mt-2.5 w-full text-xs bg-zinc-900 border border-white/5 rounded-lg px-3 py-2 focus:outline-none focus:border-primary/50 text-white placeholder:text-zinc-600"
                              />
                            </motion.div>
                          ))}
                        </AnimatePresence>

                      </div>

                      <div className="border-t border-white/5 pt-4 space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-sm text-zinc-400">Total Comanda</span>
                          <motion.span
                            key={total.toFixed(2)}
                            initial={shouldReduceMotion ? false : { scale: 1.15 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 500, damping: 20 }}
                            className="text-primary text-2xl font-black"
                          >
                            S/ {total.toFixed(2)}
                          </motion.span>
                        </div>

                        <motion.button
                          type="button"
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                          onClick={submitOrder}
                          disabled={isSubmitting}
                          className="w-full bg-primary text-primary-foreground font-extrabold py-4 rounded-2xl hover:bg-primary/90 transition-all shadow-[0_0_20px_rgba(114,183,88,0.3)] hover:shadow-[0_0_30px_rgba(114,183,88,0.5)] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
                        >
                          {isSubmitting ? (
                            <div className="w-5 h-5 rounded-full border-2 border-primary-foreground/20 border-t-primary-foreground animate-spin" />
                          ) : (
                            `Enviar a Cocina (${etiquetaMesa(parseInt(tableNumber, 10) || 0, takeawayCustomer)})`
                          )}
                        </motion.button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

      </div>

      {/* CANTIDAD E INDICACIONES DEL PLATO */}
      <AnimatePresence>
        {itemForOptions && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-brand-500/40 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6"
            >
              <div className="flex justify-between items-start mb-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-brand-400 bg-brand-500/10 px-2.5 py-1 rounded-full border border-brand-500/20">
                    Plato a la carta • S/ {itemForOptions.price.toFixed(2)}
                  </span>
                  <h3 className="text-xl font-black text-white mt-2">{itemForOptions.name}</h3>
                </div>
                <motion.button
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.9 }}
                  onClick={() => setItemForOptions(null)}
                  className="h-11 w-11 -m-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>

              {/* Cantidad + Chips de indicaciones rápidas */}
              <div className="flex items-center justify-between gap-3 mb-4 p-3 rounded-2xl bg-zinc-950 border border-white/10">
                <span className="text-xs font-bold text-zinc-300">Cantidad</span>
                <div className="flex items-center gap-1 bg-zinc-900 rounded-xl p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-200 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-black text-sm text-brand-400">{modalQuantity}</span>
                  <button
                    type="button"
                    onClick={() => setModalQuantity((q) => q + 1)}
                    className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-200 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mb-5">
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1.5">
                  Indicación rápida para cocina (Opcional):
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {["Para llevar", "Sin ají", "Bien dorado", "Sin ensalada", "Sin cebolla", "Poco arroz"].map((chip) => {
                    const activo = extraNote.toLowerCase().includes(chip.toLowerCase());
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          if (activo) {
                            setExtraNote((prev) =>
                              prev
                                .split(",")
                                .map((s) => s.trim())
                                .filter((s) => s && s.toLowerCase() !== chip.toLowerCase())
                                .join(", ")
                            );
                          } else {
                            setExtraNote((prev) => (prev.trim() ? `${prev.trim()}, ${chip}` : chip));
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          activo
                            ? "bg-brand-500/25 border-brand-500 text-brand-300"
                            : "bg-zinc-950 border-white/10 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={extraNote}
                  onChange={(e) => setExtraNote(e.target.value)}
                  placeholder="Otra indicación (ej. presa pierna, término medio...)"
                  className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex gap-3">
                <motion.button
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                  onClick={() => setItemForOptions(null)}
                  className="flex-1 py-3 bg-zinc-800 text-zinc-300 font-bold rounded-xl text-xs hover:bg-zinc-700 transition-colors"
                >
                  Cancelar
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                  onClick={confirmDishOptions}
                  className="flex-1 py-3 bg-gradient-to-r from-brand-500 to-brand-600 text-black font-extrabold rounded-xl text-xs transition-all shadow-md shadow-brand-500/20 cursor-pointer"
                >
                  Agregar {modalQuantity > 1 ? `(${modalQuantity}) ` : ""}• S/ {(itemForOptions.price * modalQuantity).toFixed(2)}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Barra flotante inferior en móvil para ir rápido a la comanda */}
      {viewMode === "carta" && cart.length > 0 && (
        <div className="fixed bottom-3 left-3 right-3 z-40 lg:hidden">
          <div className="bg-zinc-900/95 border border-brand-500/40 backdrop-blur-xl rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => comandaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="text-left min-w-0 flex-1"
            >
              <div className="text-[11px] font-bold text-brand-400">
                {etiquetaMesa(parseInt(tableNumber, 10) || 0, takeawayCustomer)} • {totalUnits} {totalUnits === 1 ? "plato" : "platos"}
              </div>
              <div className="text-base font-black text-white">S/ {total.toFixed(2)}</div>
            </button>
            <button
              type="button"
              onClick={() => comandaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="px-4 py-2.5 rounded-xl bg-brand-500 text-zinc-950 font-black text-xs shrink-0"
            >
              Ver Comanda ↓
            </button>
          </div>
        </div>
      )}
      {/* MODAL VER CONSUMO ACTUAL DE UNA MESA */}
      <AnimatePresence>
        {tableConsumption && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between bg-zinc-950/60">
                <div>
                  <h3 className="text-lg font-black text-white">
                    Consumo de Mesa {tableConsumption.table_number}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {tableConsumption.orders_count}{" "}
                    {tableConsumption.orders_count === 1 ? "comanda abierta" : "comandas abiertas"} • Total:{" "}
                    <strong className="text-brand-400">S/ {tableConsumption.total_amount.toFixed(2)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTableConsumption(null)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
                {loadingConsumption ? (
                  <div className="py-10 text-center text-xs text-zinc-400">Cargando consumo...</div>
                ) : tableConsumption.orders.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-500">Esta mesa no tiene comandas abiertas.</div>
                ) : (
                  tableConsumption.orders.map((ord) => (
                    <div key={ord.id} className="bg-zinc-950/80 border border-white/10 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-white/5 pb-2">
                        <span className="text-xs font-black text-white">Orden #{ord.id}</span>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ord.status === "Servido" || ord.status === "Completado"
                              ? "bg-blue-500/20 text-blue-300"
                              : "bg-brand-500/20 text-brand-300"
                          }`}>
                            {ord.status}
                          </span>
                          <span className="text-xs font-black text-brand-400">S/ {ord.total_amount.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {ord.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between items-start text-xs">
                            <div className="min-w-0 pr-2">
                              <span className="font-bold text-zinc-200">{it.quantity}x {it.name}</span>
                              {it.notes && <div className="text-[10px] text-brand-300/90">↳ {it.notes}</div>}
                            </div>
                            <span className="font-bold text-zinc-300 shrink-0">S/ {it.subtotal.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 border-t border-white/10 bg-zinc-950/60 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setTableConsumption(null)}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = tableConsumption.table_number;
                    setTableConsumption(null);
                    selectMesaAndGoToMenu(m);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-zinc-950 text-xs font-black cursor-pointer"
                >
                  + Agregar más platos
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}


// Componente de Tarjeta Grande para cada Mesa en el Plano
function TableCardBig({
  tbl,
  userRole,
  onSelect,
  onViewOrder,
}: {
  tbl: TableStatus;
  userRole?: number;
  onSelect: () => void;
  onViewOrder: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const isLibre = tbl.status === "Libre";
  const isOcupada = tbl.status === "Ocupada";
  const isPorCobrar = tbl.status === "Por Cobrar";

  return (
    <motion.div
      whileHover={shouldReduceMotion ? undefined : { scale: 1.03 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
      className={`p-6 rounded-3xl border flex flex-col justify-between transition-all relative overflow-hidden shadow-xl min-h-[210px] ${
        isLibre
          ? "bg-zinc-900/60 border-emerald-500/30 hover:border-emerald-500/60 shadow-[0_0_20px_rgba(16,185,129,0.06)]"
          : isOcupada
          ? "bg-amber-500/10 border-amber-500/40 shadow-[0_0_30px_rgba(245,158,11,0.15)] ring-1 ring-amber-500/30"
          : "bg-blue-500/10 border-blue-500/50 shadow-[0_0_30px_rgba(59,130,246,0.2)] ring-1 ring-blue-500/40"
      }`}
    >
      <div>
        {/* Cabecera de la mesa */}
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
              {tbl.table_number <= 8 ? "Salón" : "Terraza"}
            </div>
            <h3 className="text-3xl font-black text-white mt-0.5 tracking-tight">
              Mesa {tbl.table_number.toString().padStart(2, '0')}
            </h3>
          </div>

          <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
            isLibre ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" :
            isOcupada ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 motion-safe:animate-pulse" :
            "bg-blue-500/20 text-blue-300 border border-blue-500/30"
          }`}>
            {tbl.status}
          </span>
        </div>

        {/* Información de consumo */}
        {!isLibre ? (
          <div className="bg-zinc-950/80 p-3.5 rounded-2xl border border-white/5 mb-4 text-xs">
            <div className="flex justify-between items-center text-zinc-400 mb-1">
              <span>
                {(tbl.orders_count || 1) > 1
                  ? `${tbl.orders_count} comandas`
                  : `Orden #${tbl.order_id}`}
              </span>
              <span className="font-semibold text-zinc-300">{tbl.order_status}</span>
            </div>
            <div className="text-xl font-black text-primary">
              S/ {(tbl.total_amount || 0).toFixed(2)}
            </div>
          </div>
        ) : (
          <div className="bg-zinc-950/40 p-3.5 rounded-2xl border border-white/5 mb-4 text-xs text-zinc-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Disponible para comensales</span>
          </div>
        )}
      </div>

      {/* Botón de acción grande */}
      <div>
        {isLibre ? (
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
            onClick={onSelect}
            className="w-full py-3.5 bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-black font-extrabold rounded-2xl text-xs transition-all flex items-center justify-center gap-2 border border-emerald-500/30 hover:scale-[1.02]"
          >
            <Plus className="w-4 h-4" /> Tomar Pedido ➔
          </motion.button>
        ) : isPorCobrar ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <motion.button
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                onClick={onViewOrder}
                className="flex-1 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1"
              >
                <Eye className="w-3.5 h-3.5" /> Ver cuenta
              </motion.button>
              <motion.button
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                onClick={onSelect}
                className="flex-1 py-2.5 bg-brand-500/15 hover:bg-brand-500 text-brand-300 hover:text-black font-bold rounded-xl text-xs border border-brand-500/30 transition-colors flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Extra
              </motion.button>
            </div>
            {userRole === 1 ? (
              <Link
                href="/caja"
                className="w-full py-2.5 bg-blue-500 hover:bg-blue-400 text-black font-extrabold rounded-xl text-xs transition-all active:scale-95 flex items-center justify-center gap-1 shadow-md shadow-blue-500/20"
              >
                <Receipt className="w-3.5 h-3.5" /> Cobrar en Caja
              </Link>
            ) : (
              <div 
                className="w-full py-2 bg-blue-500/10 text-blue-300 font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 border border-blue-500/20"
                title="Solo el personal de caja tiene permisos para cobrar"
              >
                <Receipt className="w-3.5 h-3.5" /> Esperando cobro en Caja
              </div>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <motion.button
              type="button"
              whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
              onClick={onViewOrder}
              className="px-3 py-3.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold rounded-2xl text-xs transition-colors flex items-center justify-center"
              title="Ver lo que ya pidió la mesa"
            >
              <Eye className="w-4 h-4" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
              onClick={onSelect}
              className="flex-1 py-3.5 bg-brand-500/20 hover:bg-brand-500 text-brand-300 hover:text-black font-extrabold rounded-2xl text-xs transition-all flex items-center justify-center gap-2 border border-brand-500/30"
            >
              <Plus className="w-4 h-4" /> Agregar platos
            </motion.button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function Pedidos() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center text-white">Cargando terminal de pedidos...</div>}>
      <PedidosContent />
    </Suspense>
  );
}
