"use client";

import { apiFetch } from "@/lib/api";
import {
  MenuDia,
  EntradaDetalle,
  obtenerMenuHoy,
  actualizarStockDiario,
  normalizarEntradas,
  etiquetaMesa,
  ordenarPlatosCarta,
  resolveDishImageUrl,
  compressImageFile,
  GALERIA_PLATOS_CASA,
  coincideBusqueda,
  categoriaIncluyeEntradaPorDefecto,
} from "@/lib/menuDiario";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  UtensilsCrossed,
  LogOut,
  CheckCircle2,
  Clock,
  RotateCcw,
  LayoutDashboard,
  ReceiptText,
  Users,
  Settings,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Trash2,
  Plus,
  BookOpen,
  Grid3X3,
  Receipt,
  Eye,
  X,
  Edit3,
  ChefHat,
  Calendar,
  CalendarCheck,
  Mail,
  MessageSquare,
  Image as ImageIcon,
  Upload,
  Menu,
  Power,
  QrCode,
  Download,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Camera,
  Check,
  Save,
  LayoutGrid,
  List
} from "lucide-react";

import { QRCodeCanvas } from "qrcode.react";



import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import Logo from "@/components/Logo";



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
  wait_minutes?: number;
  items?: OrderItem[];
};

type MenuItem = {
  id: number;
  name: string;
  description: string;
  price: number;
  category_id: number;
  image_url?: string;
  is_available: boolean;
  includes_entrada?: boolean;
};



type Category = {
  id: number;
  name: string;
};

type TableStatus = {
  table_number: number;
  status: "Libre" | "Ocupada" | "Por Cobrar";
  order_status?: string;
  order_id?: number;
  total_amount?: number;
  created_at?: string;
};

type Reservation = {
  id: number;
  name?: string;
  customer_name?: string;
  phone?: string;
  customer_phone?: string;
  email?: string;
  customer_email?: string;
  reservation_date: string;
  reservation_time: string;
  guests_count: number;
  notes?: string;
  special_requests?: string;
  status: string;
  created_at: string;
};

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tables, setTables] = useState<TableStatus[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reservationFilter, setReservationFilter] = useState("todas");
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [orderError, setOrderError] = useState("");
  const [activeTab, setActiveTab] = useState("resumen");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const dishFormRef = useRef<HTMLDivElement | null>(null);

  // Código QR de la carta pública
  const [showQr, setShowQr] = useState(false);
  const [qrCopied, setQrCopied] = useState(false);
  const [menuUrl, setMenuUrl] = useState("");


  // Modal para ver detalle de orden (Item 4)
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Estados para Carta / Menú (Item 2)
  const [showAddDish, setShowAddDish] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [isUploadingDishImg, setIsUploadingDishImg] = useState(false);
  const [dailyMenuHoy, setDailyMenuHoy] = useState<MenuDia | null>(null);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuCatFilter, setMenuCatFilter] = useState<number | "all">("all");
  const [menuStatusFilter, setMenuStatusFilter] = useState<"all" | "available" | "unavailable" | "no_photo">("all");
  const [menuViewMode, setMenuViewMode] = useState<"table" | "cards">("table");
  const [photoPickerDish, setPhotoPickerDish] = useState<MenuItem | null>(null);
  const [isSavingQuickPhoto, setIsSavingQuickPhoto] = useState(false);
  const [draftPrices, setDraftPrices] = useState<Record<number, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<number | null>(null);
  const [isBatchSavingPrices, setIsBatchSavingPrices] = useState(false);
  const [menuToast, setMenuToast] = useState<string | null>(null);
  const [dishForm, setDishForm] = useState({
    name: "",
    description: "",
    price: "",
    category_id: 1,
    image_url: "",
    is_available: true,
    includes_entrada: true,
  });

  // Modal para agregar usuario
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: "", email: "", password: "", role_id: 2 });

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (!storedUser) {
      router.push("/login");
      return;
    }
    const parsed = JSON.parse(storedUser);
    // El Mesero, Cocinero o Cajero NO tienen privilegios de Administrador
    if (parsed.role_id !== 1) {
      if (parsed.role_id === 2) {
        router.push("/pedidos");
      } else if (parsed.role_id === 3) {
        router.push("/caja");
      } else if (parsed.role_id === 4) {
        router.push("/cocina");
      } else {
        router.push("/login");
      }
      return;
    }
    setUser(parsed);
    fetchAllData();
  }, [router]);

  const fetchAllData = async () => {
    setLoading(true);
    await Promise.all([
      fetchOrders(),
      fetchStaff(),
      fetchMenu(),
      fetchCategories(),
      fetchTables(),
      fetchReservations(),
      fetchDailyToday(),
    ]);
    setLoading(false);
  };

  const fetchDailyToday = async () => {
    try {
      const dm = await obtenerMenuHoy();
      setDailyMenuHoy(dm);
    } catch {
      /* noop */
    }
  };

  const fetchReservations = async () => {
    try {
      const res = await apiFetch("/reservations");
      if (res.ok) setReservations(await res.json() || []);
    } catch (err) {
      console.error(err);
    }
  };

  const updateReservationStatus = async (id: number, newStatus: string) => {
    try {
      await apiFetch(`/reservations/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });
      fetchReservations();
    } catch (err) {
      console.error(err);
    }
  };

  const deleteReservation = async (id: number) => {
    if (!confirm("¿Eliminar esta reserva permanentemente?")) return;
    try {
      await apiFetch(`/reservations/${id}`, { method: "DELETE" });
      fetchReservations();
    } catch (err) {
      console.error(err);
    }
  };

  const fetchOrders = async () => {
    try {
      const res = await apiFetch("/orders");
      if (res.ok) setOrders(await res.json() || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await apiFetch("/users");
      if (res.ok) setStaff(await res.json() || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMenu = async () => {
    try {
      const res = await apiFetch("/menu");
      if (res.ok) setMenuItems(ordenarPlatosCarta((await res.json()) || []));
    } catch (err) {
      console.error(err);
    }
  };

  const filteredMenuItems = useMemo(() => {
    const sorted = ordenarPlatosCarta(menuItems);
    return sorted.filter((dish) => {
      if (menuCatFilter !== "all" && dish.category_id !== menuCatFilter) {
        return false;
      }
      if (menuStatusFilter === "available" && !dish.is_available) return false;
      if (menuStatusFilter === "unavailable" && dish.is_available) return false;
      if (menuStatusFilter === "no_photo" && (dish.image_url || "").trim() !== "") return false;
      if (menuSearch.trim()) {
        const catName = categories.find((c) => c.id === dish.category_id)?.name || "";
        return coincideBusqueda(`${dish.name} ${dish.description || ""} ${catName}`, menuSearch);
      }
      return true;
    });
  }, [menuItems, menuCatFilter, menuStatusFilter, menuSearch, categories]);

  const menuStats = useMemo(() => {
    let available = 0;
    let unavailable = 0;
    let noPhoto = 0;
    const byCat = new Map<number, number>();
    for (const d of menuItems) {
      if (d.is_available) available++;
      else unavailable++;
      if (!(d.image_url || "").trim()) noPhoto++;
      byCat.set(d.category_id, (byCat.get(d.category_id) || 0) + 1);
    }
    return { available, unavailable, noPhoto, byCat };
  }, [menuItems]);

  const menuDiaItems = useMemo(
    () => ordenarPlatosCarta(menuItems.filter((d) => d.category_id === 1)),
    [menuItems]
  );

  const fetchCategories = async () => {
    try {
      const res = await apiFetch("/categories");
      if (res.ok) setCategories(await res.json() || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTables = async () => {
    try {
      const res = await apiFetch("/tables/status");
      if (res.ok) setTables(await res.json() || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setNowMs(Date.now());
      void fetchOrders();
      void fetchTables();
    }, 8000);
    return () => clearInterval(interval);
  }, [user]);

  // Abrir detalle completo de orden (Item 4)
  const openOrderDetails = async (orderId: number, base?: Order) => {
    setLoadingDetails(true);
    // Abre el modal de inmediato con lo que ya tenemos y luego carga el desglose
    setSelectedOrderDetails(
      base
        ? { ...base, items: [] }
        : { id: orderId, table_number: 0, status: "Cargando", total_amount: 0, created_at: "" }
    );
    try {
      const res = await apiFetch(`/orders/${orderId}`);
      if (res.ok) {
        setSelectedOrderDetails(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetails(false);
    }
  };

  const updateOrderStatus = async (id: number, newStatus: string) => {
    setOrderError("");
    try {
      const res = await apiFetch(`/orders/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });
      if (!res.ok) throw new Error((await res.json()).error || "No se pudo cambiar el estado");
      fetchOrders();
      fetchTables();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "No se pudo cambiar el estado");
    }
  };

  // Acciones de Menú (Item 2)
  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: dishForm.name.trim(),
        description: dishForm.description,
        price: parseFloat(dishForm.price) || 0,
        category_id: Number(dishForm.category_id),
        image_url: dishForm.image_url || "",
        is_available: dishForm.is_available,
        includes_entrada: dishForm.includes_entrada,
      };

      const res = editingDish
        ? await apiFetch(`/menu/${editingDish.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          })
        : await apiFetch("/menu", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });

      if (!res.ok) {
        let message = "No se pudo guardar el plato.";
        try {
          const data = await res.json();
          message = data.error || data.message || message;
        } catch {
          /* respuesta sin cuerpo */
        }
        throw new Error(message);
      }

      setShowAddDish(false);
      setEditingDish(null);
      setDishForm({ name: "", description: "", price: "", category_id: categories[0]?.id ?? 1, image_url: "", is_available: true, includes_entrada: true });
      await fetchMenu();
      showMenuNotice(editingDish ? "Plato actualizado ✓" : "Plato agregado a la carta ✓");
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Error de conexión al guardar el plato.");
    }
  };

  const showMenuNotice = (msg: string) => {
    setMenuToast(msg);
    setTimeout(() => setMenuToast((prev) => (prev === msg ? null : prev)), 2600);
  };

  const dirtyPriceItems = useMemo(() => {
    const dirty: { id: number; price: number }[] = [];
    for (const dish of menuItems) {
      const raw = draftPrices[dish.id];
      if (raw === undefined) continue;
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed) && parsed > 0 && Math.abs(parsed - dish.price) > 0.001) {
        dirty.push({ id: dish.id, price: Number(parsed.toFixed(2)) });
      }
    }
    return dirty;
  }, [menuItems, draftPrices]);

  const saveSingleDishPrice = async (dish: MenuItem) => {
    const raw = draftPrices[dish.id];
    const parsed = parseFloat(raw ?? "");
    if (Number.isNaN(parsed) || parsed <= 0) {
      alert("Ingresa un precio válido mayor a 0.");
      return;
    }
    const newPrice = Number(parsed.toFixed(2));
    setSavingPriceId(dish.id);
    try {
      const res = await apiFetch(`/menu/${dish.id}/price`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: newPrice }),
      });
      if (!res.ok) throw new Error("No se pudo actualizar el precio.");
      setMenuItems((prev) => prev.map((d) => (d.id === dish.id ? { ...d, price: newPrice } : d)));
      setDraftPrices((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      showMenuNotice(`${dish.name}: S/ ${newPrice.toFixed(2)} ✓`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al actualizar precio.");
    } finally {
      setSavingPriceId(null);
    }
  };

  const saveAllDraftPrices = async () => {
    if (dirtyPriceItems.length === 0) return;
    setIsBatchSavingPrices(true);
    try {
      const res = await apiFetch("/menu/prices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: dirtyPriceItems }),
      });
      if (!res.ok) throw new Error("No se pudieron guardar los precios.");
      const priceMap = new Map(dirtyPriceItems.map((it) => [it.id, it.price]));
      setMenuItems((prev) =>
        prev.map((d) => (priceMap.has(d.id) ? { ...d, price: priceMap.get(d.id)! } : d))
      );
      setDraftPrices({});
      showMenuNotice(`${dirtyPriceItems.length} precios actualizados ✓`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al guardar precios.");
    } finally {
      setIsBatchSavingPrices(false);
    }
  };


  const handleDishImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsUploadingDishImg(true);
    try {
      const dataUrl = await compressImageFile(file, 720, 0.8);
      setDishForm(prev => ({ ...prev, image_url: dataUrl }));
    } catch (err) {
      console.error(err);
      alert("No se pudo procesar la imagen. Intenta con otra fotografía (JPG, PNG o WebP).");
    } finally {
      setIsUploadingDishImg(false);
    }
  };

  const toggleDishAvailability = async (id: number, current: boolean) => {
    try {
      // Actualización optimista para que el cambio se vea al instante
      setMenuItems(prev => prev.map(d => (d.id === id ? { ...d, is_available: !current } : d)));
      const res = await apiFetch(`/menu/${id}/toggle`, { method: "PATCH" });
      if (!res.ok) throw new Error("No se pudo cambiar la disponibilidad del plato.");
      await Promise.all([fetchMenu(), fetchDailyToday()]);
    } catch (err) {
      console.error(err);
      await fetchMenu();
      alert(err instanceof Error ? err.message : "Error de conexión.");
    }
  };

  const toggleEntradaHoy = async (ent: EntradaDetalle) => {
    try {
      const updated = await actualizarStockDiario({
        entrada_nombre: ent.nombre,
        disponible: !ent.disponible,
      });
      setDailyMenuHoy(updated);
      await fetchMenu();
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo actualizar la entrada.");
    }
  };

  const deleteDish = async (id: number) => {
    if (!confirm("¿Eliminar este plato de la carta?")) return;
    try {
      const res = await apiFetch(`/menu/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("No se pudo eliminar el plato.");
      fetchMenu();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Error de conexión.");
    }
  };

  const startEditDish = (dish: MenuItem) => {
    setEditingDish(dish);
    setDishForm({
      name: dish.name,
      description: dish.description,
      price: dish.price.toString(),
      category_id: dish.category_id,
      image_url: dish.image_url || "",
      is_available: dish.is_available,
      includes_entrada: dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id),
    });
    setShowAddDish(true);
  };

  const duplicateDish = (dish: MenuItem) => {
    setEditingDish(null);
    setDishForm({
      name: `${dish.name} (Copia)`,
      description: dish.description,
      price: dish.price.toString(),
      category_id: dish.category_id,
      image_url: dish.image_url || "",
      is_available: true,
      includes_entrada: dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id),
    });
    setShowAddDish(true);
  };

  const quickToggleDishEntrada = async (dish: MenuItem) => {
    const current = dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id);
    const nextVal = !current;
    setMenuItems((prev) => prev.map((d) => (d.id === dish.id ? { ...d, includes_entrada: nextVal } : d)));
    try {
      const res = await apiFetch(`/menu/${dish.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dish.name,
          description: dish.description,
          price: dish.price,
          category_id: dish.category_id,
          image_url: dish.image_url || "",
          is_available: dish.is_available,
          includes_entrada: nextVal,
        }),
      });
      if (!res.ok) throw new Error("No se pudo actualizar la entrada del plato.");
      showMenuNotice(`${dish.name}: ${nextVal ? "Incluye entrada ✓" : "Sin entrada ✓"}`);
    } catch (err) {
      setMenuItems((prev) => prev.map((d) => (d.id === dish.id ? { ...d, includes_entrada: current } : d)));
      alert(err instanceof Error ? err.message : "Error al actualizar plato.");
    }
  };

  const quickUpdateDishPhoto = async (dish: MenuItem, newUrl: string) => {
    setIsSavingQuickPhoto(true);
    try {
      const res = await apiFetch(`/menu/${dish.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dish.name,
          description: dish.description,
          price: dish.price,
          category_id: dish.category_id,
          image_url: newUrl,
          is_available: dish.is_available,
          includes_entrada: dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id),
        }),
      });
      if (!res.ok) throw new Error("No se pudo guardar la foto.");
      setMenuItems((prev) => prev.map((d) => (d.id === dish.id ? { ...d, image_url: newUrl } : d)));
      setPhotoPickerDish(null);
      showMenuNotice(`Foto actualizada en ${dish.name} ✓`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al actualizar la foto.");
    } finally {
      setIsSavingQuickPhoto(false);
    }
  };

  const handleQuickPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !photoPickerDish) return;
    setIsSavingQuickPhoto(true);
    try {
      const dataUrl = await compressImageFile(file, 720, 0.8);
      await quickUpdateDishPhoto(photoPickerDish, dataUrl);
    } catch {
      alert("No se pudo procesar la foto.");
      setIsSavingQuickPhoto(false);
    }
  };

  const deleteStaff = async (id: number) => {
    if (!confirm("¿Estás seguro de eliminar este usuario?")) return;
    try {
      const res = await apiFetch(`/users/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("No se pudo eliminar el usuario.");
      fetchStaff();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Error de conexión.");
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newStaff.name,
          email: newStaff.email,
          password: newStaff.password,
          role_id: Number(newStaff.role_id)
        })
      });
      if (!res.ok) throw new Error("No se pudo crear el usuario.");
      setNewStaff({ name: "", email: "", password: "", role_id: 2 });
      setShowAddStaff(false);
      fetchStaff();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Error de conexión.");
    }
  };


  const handleLogout = () => {
    localStorage.removeItem("user");
    router.push("/");
  };

  const handleNavSelect = (tab: string) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const pendingReservations = reservations.filter(r => r.status === 'Pendiente').length;

  const openQr = () => {
    setMenuUrl(`${window.location.origin}/#menu`);
    setQrCopied(false);
    setShowQr(true);
  };

  const copyMenuUrl = async () => {
    try {
      await navigator.clipboard.writeText(menuUrl);
      setQrCopied(true);
      setTimeout(() => setQrCopied(false), 2000);
    } catch {
      alert("No se pudo copiar el enlace.");
    }
  };

  const downloadQr = () => {
    const canvas = document.getElementById("menu-qr-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "sabor-chugurano-menu-qr.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };


  if (!user) return null;

  // Métricas
  const today = new Date(nowMs).toLocaleDateString("en-CA", { timeZone: "America/Lima" });
  const todayOrders = orders.filter((order) => order.created_at && new Date(order.created_at).toLocaleDateString("en-CA", { timeZone: "America/Lima" }) === today);
  const paidOrders = todayOrders.filter((order) => order.status === "Pagado");
  const totalRevenue = paidOrders.reduce((sum, order) => sum + order.total_amount, 0);
  const pendingOrders = orders.filter(o => o.status === "Pendiente" || o.status === "Preparando").length;
  const readyOrders = orders.filter(o => o.status === "Completado").length;
  const avgTicket = paidOrders.length > 0 ? totalRevenue / paidOrders.length : 0;
  const tablesToCharge = tables.filter((table) => table.status === "Por Cobrar").length;
  const overdueOrders = orders.filter((order) => (order.status === "Pendiente" || order.status === "Preparando") && (order.wait_minutes || 0) >= 20);

  return (
    <div className="min-h-screen bg-zinc-950 text-foreground flex overflow-hidden">

      {/* Sidebar */}
      <aside className={`${sidebarCollapsed ? "w-20" : "w-64"} shrink-0 bg-zinc-900/50 border-r border-white/5 flex-col hidden md:flex transition-[width] duration-300 ease-in-out`}>
        <div className={`border-b border-white/5 ${sidebarCollapsed ? "p-3 flex flex-col items-center gap-3" : "p-6"}`}>
          <div className={`flex items-center ${sidebarCollapsed ? "justify-center" : "justify-between gap-2"}`}>
            <Link href="/" className="flex items-center gap-3 group min-w-0">
              <Logo size={38} showText={false} />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-black tracking-wider text-sm text-white group-hover:text-amber-400 transition-colors truncate">Sabor Chugurano</div>
                  <div className="text-[10px] text-amber-400 font-bold tracking-widest uppercase">Panel Integral</div>
                </div>
              )}
            </Link>
            {!sidebarCollapsed && (
              <button
                onClick={() => setSidebarCollapsed(true)}
                className="p-1.5 text-zinc-500 hover:text-white hover:bg-white/5 rounded-lg transition-colors shrink-0"
                title="Ocultar menú"
                aria-label="Ocultar menú lateral"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>
          {sidebarCollapsed && (
            <button
              onClick={() => setSidebarCollapsed(false)}
              className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
              title="Mostrar menú"
              aria-label="Mostrar menú lateral"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className={`flex-1 ${sidebarCollapsed ? "p-2" : "p-4"} space-y-1.5 overflow-y-auto overflow-x-hidden custom-scrollbar`}>
          <DashboardNav activeTab={activeTab} onSelect={handleNavSelect} pendingReservations={pendingReservations} collapsed={sidebarCollapsed} />
        </nav>

        <div className={`border-t border-white/5 ${sidebarCollapsed ? "p-2" : "p-4"}`}>
          <div className={`bg-zinc-900 rounded-xl border border-white/5 flex items-center ${sidebarCollapsed ? "justify-center p-2" : "p-4 gap-3"}`}>
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shrink-0">
              {user.name.charAt(0)}
            </div>
            {!sidebarCollapsed && (
              <div className="flex-1 overflow-hidden">
                <div className="text-sm font-bold truncate">{user.name}</div>
                <div className="text-xs text-muted-foreground">{user.role_id === 1 ? 'Administrador' : 'Personal'}</div>
              </div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className={`mt-3 w-full flex items-center justify-center gap-2 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors text-sm font-medium ${sidebarCollapsed ? "p-2.5" : "px-4 py-2.5"}`}
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
            {!sidebarCollapsed && <span>Cerrar Sesión</span>}
          </button>
        </div>
      </aside>


      {/* Mobile Top Bar */}
      <header className="md:hidden fixed top-0 inset-x-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-white/5">
        <div className="flex items-center justify-between px-4 py-3">
          <button
            onClick={() => setMobileNavOpen(true)}
            className="p-2 -ml-2 text-zinc-300 hover:text-white transition-colors"
            aria-label="Abrir menú"
          >
            <Menu className="w-6 h-6" />
          </button>
          <Link href="/" className="flex items-center gap-2">
            <Logo size={30} showText={false} />
            <span className="font-black text-sm tracking-wider text-white">SABOR CHUGURANO</span>
          </Link>
          <button
            onClick={handleLogout}
            className="p-2 -mr-2 text-red-400 hover:text-red-300 transition-colors"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm md:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed top-0 left-0 bottom-0 z-50 w-72 max-w-[82vw] bg-zinc-900 border-r border-white/10 flex flex-col md:hidden"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between gap-2">
                <Link href="/" className="flex items-center gap-3" onClick={() => setMobileNavOpen(false)}>
                  <Logo size={38} showText={false} />
                  <div>
                    <div className="font-black tracking-wider text-sm text-white">Sabor Chugurano</div>
                    <div className="text-[10px] text-amber-400 font-bold tracking-widest uppercase">Panel Integral</div>
                  </div>
                </Link>
                <button
                  onClick={() => setMobileNavOpen(false)}
                  className="p-2 text-zinc-400 hover:text-white transition-colors"
                  aria-label="Cerrar menú"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto custom-scrollbar">
                <DashboardNav activeTab={activeTab} onSelect={handleNavSelect} pendingReservations={pendingReservations} />
              </nav>

              <div className="p-4 border-t border-white/5">
                <div className="bg-zinc-950 rounded-xl p-4 border border-white/5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                    {user.name.charAt(0)}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <div className="text-sm font-bold truncate">{user.name}</div>
                    <div className="text-xs text-muted-foreground">{user.role_id === 1 ? 'Administrador' : 'Personal'}</div>
                  </div>
                </div>
                <button onClick={handleLogout} className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors text-sm font-medium">
                  <LogOut className="w-4 h-4" /> Cerrar Sesión
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* MODAL CÓDIGO QR DE LA CARTA PÚBLICA */}
      <AnimatePresence>
        {showQr && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl"
            >
              <div className="p-5 border-b border-white/10 flex justify-between items-center bg-zinc-950/60">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-primary" /> QR de la Carta
                </h3>
                <button
                  onClick={() => setShowQr(false)}
                  className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 flex flex-col items-center gap-4">
                <div className="bg-white p-4 rounded-2xl shadow-lg">
                  <QRCodeCanvas
                    id="menu-qr-canvas"
                    value={menuUrl || "https://sabor-chugurano.vercel.app/#menu"}
                    size={232}
                    level="H"
                    includeMargin
                  />
                </div>
                <p className="text-xs text-zinc-400 text-center">
                  El cliente escanea este código y se abre la carta digital actualizada.
                </p>

                <div className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-[11px] text-zinc-400 font-mono truncate text-center">
                  {menuUrl}
                </div>

                <div className="grid grid-cols-2 gap-3 w-full">
                  <button
                    onClick={copyMenuUrl}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold transition-colors"
                  >
                    <Copy className="w-4 h-4" /> {qrCopied ? "¡Copiado!" : "Copiar enlace"}
                  </button>
                  <button
                    onClick={downloadQr}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold transition-colors"
                  >
                    <Download className="w-4 h-4" /> Descargar PNG
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-[100dvh] overflow-hidden relative pt-14 md:pt-0">
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[150px] pointer-events-none" />

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10 custom-scrollbar relative z-10">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-8">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black mb-2">
                {activeTab === 'resumen' && `¡Hola, ${user.name.split(' ')[0]}! 👋`}
                {activeTab === 'ordenes' && 'Gestión de Órdenes & Comandas'}
                {activeTab === 'mesas' && 'Mapa Visual de Mesas en Vivo'}
                {activeTab === 'reservas' && 'Gestión de Reservaciones Web'}
                {activeTab === 'menu' && 'Gestión de Carta & Platos'}
                {activeTab === 'personal' && 'Administración de Personal'}
                {activeTab === 'configuracion' && 'Configuración del Restaurante'}
              </h1>
              <p className="text-muted-foreground text-sm">
                {activeTab === 'resumen' && 'Resumen financiero y actividad en vivo del restaurante.'}
                {activeTab === 'ordenes' && 'Haz clic en cualquier orden para ver el detalle de los platos solicitados.'}
                {activeTab === 'mesas' && 'Controla qué mesas están libres, comiendo o listas para pagar.'}
                {activeTab === 'reservas' && 'Gestiona y confirma las mesas reservadas en línea por los clientes.'}
                {activeTab === 'menu' && 'Crea platos, ajusta precios o márcalos como disponibles/agotados.'}
                {activeTab === 'personal' && 'Gestiona los accesos y roles del equipo.'}
                {activeTab === 'configuracion' && 'Preferencias generales del sistema.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <button
                onClick={fetchAllData}
                className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-xl transition-all text-xs font-bold text-zinc-300"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
                Refrescar
              </button>

              {activeTab === 'menu' && (
                <button
                  onClick={openQr}
                  className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-xl transition-all text-xs font-bold text-zinc-200"
                  title="Generar código QR de la carta"
                >
                  <QrCode className="w-4 h-4 text-primary" /> Código QR
                </button>
              )}

              {activeTab === 'menu' && (
                <button
                  onClick={() => {
                    setEditingDish(null);
                    setDishForm({ name: "", description: "", price: "", category_id: categories[0]?.id ?? 1, image_url: "", is_available: true, includes_entrada: true });
                    setShowAddDish(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl transition-all text-xs font-bold shadow-lg shadow-primary/20"
                >
                  <Plus className="w-4 h-4" /> Nuevo Plato
                </button>
              )}


              {activeTab === 'personal' && (
                <button
                  onClick={() => setShowAddStaff(true)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl transition-all text-xs font-bold shadow-lg shadow-primary/20"
                >
                  <Plus className="w-4 h-4" /> Agregar Personal
                </button>
              )}
            </div>
          </div>

          {orderError && <div role="alert" className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-200 p-3 text-sm">{orderError}<button type="button" onClick={() => setOrderError("")} className="ml-3 underline">Cerrar</button></div>}

          {/* TAB 1: RESUMEN GENERAL */}
          {activeTab === 'resumen' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4 mb-6">
                <MetricCard
                  title="Comandas de hoy pagadas"
                  value={`S/ ${totalRevenue.toFixed(2)}`}
                  icon={<DollarSign className="w-6 h-6 text-emerald-400" />}
                  trend="Pagado"
                />
                <MetricCard
                  title="Ticket cobrado"
                  value={`S/ ${avgTicket.toFixed(2)}`}
                  icon={<TrendingUp className="w-6 h-6 text-primary" />}
                  trend="Por comanda"
                />
                <MetricCard
                  title="Comandas hoy"
                  value={todayOrders.length.toString()}
                  icon={<ShoppingCart className="w-6 h-6 text-blue-400" />}
                  trend="Hoy"
                />
                <MetricCard
                  title="En Preparación"
                  value={pendingOrders.toString()}
                  icon={<Clock className="w-6 h-6 text-amber-400" />}
                  isWarning={pendingOrders > 0}
                />
                <MetricCard
                  title="Listas para servir"
                  value={readyOrders.toString()}
                  icon={<CheckCircle2 className="w-6 h-6 text-emerald-400" />}
                />
                <MetricCard
                  title="Mesas por cobrar"
                  value={tablesToCharge.toString()}
                  icon={<Receipt className="w-6 h-6 text-blue-400" />}
                  isWarning={tablesToCharge > 0}
                />
              </div>

              {overdueOrders.length > 0 && (
                <div className="mb-8 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div><strong className="text-rose-200 text-sm">{overdueOrders.length} {overdueOrders.length === 1 ? "comanda supera" : "comandas superan"} los 20 minutos</strong><p className="text-xs text-zinc-300 mt-1">Revisa cocina y comunica cualquier demora al mesero.</p></div>
                  <Link href="/cocina" className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-100 text-xs font-bold">Abrir cocina</Link>
                </div>
              )}

              {/* Acciones rápidas de restaurante */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-10">
                <Link
                  href="/pedidos"
                  className="p-6 rounded-3xl bg-zinc-900/60 border border-white/5 hover:border-primary/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-4 group-hover:scale-110 transition-transform">
                      <UtensilsCrossed className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-lg mb-1">Módulo Mesero</h3>
                    <p className="text-zinc-400 text-xs">Tomar pedidos para enviar directo a cocina.</p>
                  </div>
                  <div className="mt-4 text-xs font-bold text-primary flex items-center gap-1">
                    Abrir comanda ➔
                  </div>
                </Link>

                <Link
                  href="/cocina"
                  className="p-6 rounded-3xl bg-zinc-900/60 border border-white/5 hover:border-amber-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-400 mb-4 group-hover:scale-110 transition-transform">
                      <ChefHat className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-lg mb-1">Panel de Cocina</h3>
                    <p className="text-zinc-400 text-xs">Ver órdenes en preparación con alerta sonora.</p>
                  </div>
                  <div className="mt-4 text-xs font-bold text-amber-400 flex items-center gap-1">
                    Ver pantalla de cocina ➔
                  </div>
                </Link>

                <Link
                  href="/caja"
                  className="p-6 rounded-3xl bg-zinc-900/60 border border-white/5 hover:border-emerald-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-4 group-hover:scale-110 transition-transform">
                      <Receipt className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-lg mb-1">Caja & Cobros</h3>
                    <p className="text-zinc-400 text-xs">Cobrar mesas con Efectivo, Tarjeta o Yape.</p>
                  </div>
                  <div className="mt-4 text-xs font-bold text-emerald-400 flex items-center gap-1">
                    Ir al punto de venta ➔
                  </div>
                </Link>
              </div>

              {/* Órdenes Recientes */}
              <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 backdrop-blur-md">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-6">
                  <h2 className="text-lg sm:text-xl font-bold">Últimas Comandas Registradas</h2>
                  <button onClick={() => setActiveTab("ordenes")} className="text-xs font-bold text-primary hover:underline">
                    Ver todas
                  </button>
                </div>

                <div className="table-scroll">
                  <table className="w-full min-w-[720px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/5 text-xs uppercase tracking-wider text-zinc-500">
                        <th className="pb-3 px-4 font-semibold">Orden</th>
                        <th className="pb-3 px-4 font-semibold">Mesa</th>
                        <th className="pb-3 px-4 font-semibold">Estado</th>
                        <th className="pb-3 px-4 font-semibold text-right">Monto</th>
                        <th className="pb-3 px-4 font-semibold text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm">
                      {orders.slice(0, 6).map((order) => (
                        <tr key={order.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-4 font-bold">#{order.id.toString().padStart(4, '0')}</td>
                          <td className="py-3 px-4">
                            <span className="px-3 py-1 bg-zinc-800 rounded-lg text-xs font-bold border border-white/5">
                              {etiquetaMesa(order.table_number, order.customer_name)}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${order.status === 'Pendiente' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                                order.status === 'Preparando' ? 'bg-primary/10 text-primary border border-primary/20' :
                                  order.status === 'Completado' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                                    'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              }`}>
                              {order.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-black text-primary">
                            S/ {order.total_amount.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => openOrderDetails(order.id, order)}
                              className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300 transition-colors inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> Detalle
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: GESTIÓN DE ÓRDENES CON DETALLE (Item 4) */}
          {activeTab === 'ordenes' && (
            <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 backdrop-blur-md">
              <div className="table-scroll">
                <table className="w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/5 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="pb-4 px-4 font-semibold">ID</th>
                      <th className="pb-4 px-4 font-semibold">Mesa</th>
                      <th className="pb-4 px-4 font-semibold">Hora</th>
                      <th className="pb-4 px-4 font-semibold">Monto</th>
                      <th className="pb-4 px-4 font-semibold">Estado</th>
                      <th className="pb-4 px-4 font-semibold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm">
                    {orders.map((order) => (
                      <tr key={order.id} className="hover:bg-white/5 transition-colors">
                        <td className="py-4 px-4 font-bold text-zinc-300">#{order.id.toString().padStart(4, '0')}</td>
                        <td className="py-4 px-4 font-bold">{etiquetaMesa(order.table_number, order.customer_name)}</td>
                        <td className="py-4 px-4 text-zinc-400 text-xs">
                          {order.created_at ? new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "-"}
                        </td>
                        <td className="py-4 px-4 font-black text-primary">S/ {order.total_amount.toFixed(2)}</td>
                        <td className="py-4 px-4">
                          <select
                            value={order.status}
                            disabled={order.status === "Pagado" || order.status === "Cancelado"}
                            onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                            className="bg-zinc-800 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-primary"
                          >
                            <option value="Pendiente">Pendiente</option>
                            <option value="Preparando">Preparando</option>
                            <option value="Completado">Completado</option>
                            <option value="Servido">Servido</option>
                            <option value="Pagado" disabled>Pagado en caja</option>
                            <option value="Cancelado">Cancelado</option>
                          </select>
                        </td>
                        <td className="py-4 px-4 text-right">
                          <button
                            onClick={() => openOrderDetails(order.id, order)}
                            className="px-3.5 py-1.5 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 text-xs font-bold transition-all inline-flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" /> Ver Platos
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: MAPA VISUAL DE MESAS (Item 5) */}
          {activeTab === 'mesas' && (
            <div>
              {/* Leyenda */}
              <div className="flex flex-wrap gap-4 mb-8 bg-zinc-900/60 p-4 rounded-2xl border border-white/5 text-xs font-bold">
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                  Mesa Libre (Disponible)
                </span>
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]" />
                  Mesa Ocupada (En Cocina / Preparando)
                </span>
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                  Mesa Por Cobrar (Completada / Pidiendo Cuenta)
                </span>
              </div>

              {/* Grid de Mesas 1 al 12 */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
                {tables.map((tbl) => {
                  const isLibre = tbl.status === "Libre";
                  const isOcupada = tbl.status === "Ocupada";
                  const isPorCobrar = tbl.status === "Por Cobrar";

                  return (
                    <motion.div
                      key={tbl.table_number}
                      whileHover={{ scale: 1.02 }}
                      className={`p-6 rounded-3xl border flex flex-col justify-between transition-all relative overflow-hidden ${isLibre
                          ? "bg-zinc-900/40 border-emerald-500/20 hover:border-emerald-500/40"
                          : isOcupada
                            ? "bg-amber-500/5 border-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.1)]"
                            : "bg-blue-500/5 border-blue-500/40 shadow-[0_0_25px_rgba(59,130,246,0.15)] ring-1 ring-blue-500/30"
                        }`}
                    >
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <span className="text-3xl font-black text-white">
                            #{tbl.table_number}
                          </span>
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${isLibre ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                              isOcupada ? "bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse" :
                                "bg-blue-500/20 text-blue-400 border border-blue-500/30 font-black"
                            }`}>
                            {tbl.status}
                          </span>
                        </div>

                        {!isLibre && tbl.order_id && (
                          <div className="bg-zinc-950/70 p-3 rounded-2xl border border-white/5 mb-4 text-xs space-y-1">
                            <div className="text-zinc-400">Orden #{tbl.order_id}</div>
                            <div className="text-primary font-black text-base">S/ {(tbl.total_amount || 0).toFixed(2)}</div>
                          </div>
                        )}
                      </div>

                      <div className="pt-2">
                        {isLibre ? (
                          <Link
                            href={`/pedidos?mesa=${tbl.table_number}`}
                            className="w-full py-2.5 bg-zinc-800 hover:bg-primary hover:text-primary-foreground text-zinc-300 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" /> Asignar Pedido
                          </Link>
                        ) : isPorCobrar ? (
                          <Link
                            href="/caja"
                            className="w-full py-2.5 bg-blue-500 hover:bg-blue-400 text-black font-extrabold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20"
                          >
                            <Receipt className="w-3.5 h-3.5" /> Cobrar Cuenta
                          </Link>
                        ) : (
                          <button
                            onClick={() => tbl.order_id && openOrderDetails(tbl.order_id)}
                            className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" /> Ver Consumo
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: GESTIÓN DE CARTA & MENÚ (Item 2) */}
          {activeTab === 'menu' && (
            <div className="space-y-6">
              {/* Control Rápido de Hoy: Entradas y Menú del Día */}
              <div className="bg-zinc-900/70 border border-amber-500/30 rounded-3xl p-4 sm:p-5 backdrop-blur-md space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-400" />
                      Control Rápido de Hoy: Entradas y Menú del Día
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Toca cualquier entrada o plato del Menú del Día para activarlo o marcarlo agotado al instante.
                    </p>
                  </div>
                  <Link
                    href="/menu-diario"
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs transition inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Pizarra Menú del Día
                  </Link>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                      Entradas:
                    </span>
                    {(normalizarEntradas(dailyMenuHoy).length > 0
                      ? normalizarEntradas(dailyMenuHoy)
                      : [
                          { nombre: "Sopa del Día", disponible: true },
                          { nombre: "Papa a la Huancaína", disponible: true },
                        ]
                    ).map((ent) => (
                      <button
                        key={ent.nombre}
                        type="button"
                        onClick={() => toggleEntradaHoy(ent)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-2 cursor-pointer ${
                          ent.disponible
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                            : "bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30"
                        }`}
                      >
                        <span>{ent.nombre}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          ent.disponible ? "bg-emerald-500 text-zinc-950" : "bg-rose-500 text-white"
                        }`}>
                          {ent.disponible ? "Disponible" : "AGOTADA"}
                        </span>
                      </button>
                    ))}
                  </div>

                  {menuDiaItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mr-1">
                        Menú del Día:
                      </span>
                      {menuDiaItems.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleDishAvailability(m.id, m.is_available)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-2 cursor-pointer ${
                            m.is_available
                              ? "bg-amber-500/15 text-amber-200 border-amber-500/40 hover:bg-amber-500/25"
                              : "bg-zinc-950/70 text-zinc-400 border-white/10 hover:border-white/25 line-through"
                          }`}
                          title={m.is_available ? "Clic para marcar agotado hoy" : "Clic para activar hoy"}
                        >
                          <span>{m.name}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            m.is_available ? "bg-emerald-500 text-zinc-950" : "bg-zinc-800 text-zinc-400"
                          }`}>
                            S/ {m.price.toFixed(0)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal rápido de Foto en 1 clic */}
              <AnimatePresence>
                {photoPickerDish && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setPhotoPickerDish(null)}
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: 10 }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-2xl bg-zinc-900 border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <div>
                          <h3 className="text-base font-black text-white">
                            Foto para: <span className="text-amber-400">{photoPickerDish.name}</span>
                          </h3>
                          <p className="text-xs text-zinc-400">
                            Elige de la galería en 1 clic o sube una fotografía desde tu PC / celular.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPhotoPickerDish(null)}
                          className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="flex items-center justify-center gap-2 px-4 py-3 bg-zinc-950 hover:bg-zinc-800 border border-dashed border-white/20 hover:border-primary/50 rounded-xl cursor-pointer transition text-xs font-bold text-zinc-200">
                          <Upload className="w-4 h-4 text-primary shrink-0" />
                          <span>{isSavingQuickPhoto ? "Guardando..." : "Subir desde PC / Galería"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isSavingQuickPhoto}
                            onChange={handleQuickPhotoFile}
                          />
                        </label>
                        <label className="flex items-center justify-center gap-2 px-4 py-3 bg-zinc-950 hover:bg-zinc-800 border border-dashed border-amber-500/30 hover:border-amber-400 rounded-xl cursor-pointer transition text-xs font-bold text-amber-300">
                          <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>{isSavingQuickPhoto ? "Guardando..." : "Tomar foto (Cámara)"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            disabled={isSavingQuickPhoto}
                            onChange={handleQuickPhotoFile}
                          />
                        </label>
                      </div>

                      <div>
                        <div className="text-xs font-bold text-zinc-400 mb-2">Galería de la casa (1 clic):</div>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-72 overflow-y-auto pr-1">
                          {GALERIA_PLATOS_CASA.map((foto) => {
                            const active = photoPickerDish.image_url === foto.url;
                            return (
                              <button
                                key={foto.url}
                                type="button"
                                disabled={isSavingQuickPhoto}
                                onClick={() => quickUpdateDishPhoto(photoPickerDish, foto.url)}
                                className={`group relative rounded-xl overflow-hidden border transition cursor-pointer ${
                                  active
                                    ? "border-amber-400 ring-2 ring-amber-400/60"
                                    : "border-white/10 hover:border-amber-400/60"
                                }`}
                              >
                                <img
                                  src={foto.url}
                                  alt={foto.label}
                                  className="w-full h-16 object-cover group-hover:scale-105 transition-transform"
                                />
                                <span className="block px-1 py-1 text-[10px] font-bold text-zinc-200 bg-zinc-950/90 truncate text-center">
                                  {foto.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Modal flotante de agregar/editar plato (sin perder posición en la lista) */}
              <AnimatePresence>
                {showAddDish && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => { setShowAddDish(false); setEditingDish(null); }}
                  >
                    <motion.div
                      ref={dishFormRef}
                      initial={{ opacity: 0, scale: 0.96, y: 12 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: 12 }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-zinc-900 border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl"
                    >
                      <div className="flex flex-wrap justify-between items-center gap-2 mb-5 pb-3 border-b border-white/10">
                        <h3 className="text-lg font-bold text-white">
                          {editingDish ? `Editar: ${editingDish.name}` : "Crear Nuevo Plato en la Carta"}
                        </h3>
                        <button
                          type="button"
                          onClick={() => { setShowAddDish(false); setEditingDish(null); }}
                          className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                    <form onSubmit={handleSaveDish} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Nombre del Plato</label>
                        <input
                          type="text"
                          required
                          value={dishForm.name}
                          onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                          placeholder="Ej. Parihuela Mixta"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Precio (S/)</label>
                        <input
                          type="number"
                          step="0.50"
                          required
                          value={dishForm.price}
                          onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                          placeholder="35.00"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Categoría</label>
                        <select
                          value={dishForm.category_id}
                          onChange={(e) => {
                            const catId = Number(e.target.value);
                            setDishForm({
                              ...dishForm,
                              category_id: catId,
                              includes_entrada: editingDish ? dishForm.includes_entrada : categoriaIncluyeEntradaPorDefecto(catId),
                            });
                          }}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Disponibilidad</label>
                        <select
                          value={dishForm.is_available ? "true" : "false"}
                          onChange={(e) => setDishForm({ ...dishForm, is_available: e.target.value === "true" })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                        >
                          <option value="true">Disponible en Menú</option>
                          <option value="false">Agotado / No disponible</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="flex items-center gap-2.5 cursor-pointer bg-zinc-950/70 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-200">
                          <input
                            type="checkbox"
                            checked={dishForm.includes_entrada}
                            onChange={(e) => setDishForm({ ...dishForm, includes_entrada: e.target.checked })}
                            className="w-4 h-4 accent-amber-500 rounded"
                          />
                          <span>Este plato incluye Entrada a elección (Sopa / Huancaína / Entrada del día)</span>
                        </label>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Descripción e Ingredientes</label>
                        <textarea
                          rows={2}
                          value={dishForm.description}
                          onChange={(e) => setDishForm({ ...dishForm, description: e.target.value })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                          placeholder="Pescado del día, mariscos selectos, ají panca y cilantro fresco..."
                        />
                      </div>

                      {/* Administrador de Imagen del Producto */}
                      <div className="md:col-span-2 bg-zinc-950/80 p-5 rounded-2xl border border-white/10 space-y-4">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-black text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 text-primary" /> Fotografía del Plato
                          </label>
                          {dishForm.image_url && (
                            <button
                              type="button"
                              onClick={() => setDishForm({ ...dishForm, image_url: "" })}
                              className="text-xs text-red-400 hover:text-red-300 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Quitar imagen
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
                          {/* Vista previa de la imagen */}
                          <div className="relative aspect-video md:aspect-square w-full rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 flex items-center justify-center group shadow-inner">
                            {dishForm.image_url ? (
                              <img
                                src={resolveDishImageUrl(dishForm.image_url)}
                                alt="Vista previa del plato"
                                className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-300"
                              />
                            ) : (
                              <div className="text-center p-4">
                                <ImageIcon className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
                                <p className="text-xs text-zinc-500 font-semibold">Sin imagen asignada</p>
                                <span className="text-[10px] text-zinc-600">Sube una foto o elige de la galería</span>
                              </div>
                            )}

                            {isUploadingDishImg && (
                              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center text-xs text-primary font-bold gap-2">
                                <div className="w-7 h-7 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                                <span>Optimizando fotografía...</span>
                              </div>
                            )}
                          </div>

                          {/* Controles de carga y selección */}
                          <div className="md:col-span-2 space-y-4">
                            {/* Subir archivo desde PC / Celular o tomar foto */}
                            <div>
                              <span className="block text-xs font-semibold text-zinc-400 mb-1.5">
                                Subir fotografía real del plato (se guarda optimizada permanentemente):
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <label className="flex items-center justify-center gap-2 px-4 py-3 bg-zinc-900 hover:bg-zinc-800 border border-dashed border-white/20 hover:border-primary/50 rounded-xl cursor-pointer transition-all text-xs font-bold text-zinc-200">
                                  <Upload className="w-4 h-4 text-primary shrink-0" />
                                  <span>{isUploadingDishImg ? "Procesando..." : "Subir desde PC / Galería"}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={isUploadingDishImg}
                                    onChange={handleDishImageUpload}
                                  />
                                </label>
                                <label className="flex items-center justify-center gap-2 px-4 py-3 bg-zinc-900 hover:bg-zinc-800 border border-dashed border-amber-500/30 hover:border-amber-400 rounded-xl cursor-pointer transition-all text-xs font-bold text-amber-300">
                                  <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                                  <span>{isUploadingDishImg ? "Procesando..." : "Tomar foto (Cámara)"}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    className="hidden"
                                    disabled={isUploadingDishImg}
                                    onChange={handleDishImageUpload}
                                  />
                                </label>
                              </div>
                            </div>

                            {/* O elegir en 1 clic de la galería de la casa */}
                            <div>
                              <span className="block text-xs font-semibold text-zinc-400 mb-1.5">
                                O elige en 1 clic una foto real de nuestra galería:
                              </span>
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto pr-1">
                                {GALERIA_PLATOS_CASA.map((foto) => {
                                  const selected = dishForm.image_url === foto.url;
                                  return (
                                    <button
                                      key={foto.url}
                                      type="button"
                                      onClick={() => setDishForm((prev) => ({ ...prev, image_url: foto.url }))}
                                      title={foto.label}
                                      className={`group/img relative rounded-xl overflow-hidden border transition text-left cursor-pointer ${
                                        selected
                                          ? "border-amber-400 ring-2 ring-amber-400/50"
                                          : "border-white/10 hover:border-white/30"
                                      }`}
                                    >
                                      <img
                                        src={foto.url}
                                        alt={foto.label}
                                        className="w-full h-14 object-cover group-hover/img:scale-105 transition-transform"
                                      />
                                      <span className="block px-1 py-0.5 text-[9px] font-bold text-zinc-200 bg-zinc-950/90 truncate text-center">
                                        {foto.label}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* O escribir URL manualmente */}
                            <div>
                              <span className="block text-xs font-semibold text-zinc-400 mb-1.5">
                                O pegar URL directa de la imagen:
                              </span>
                              <input
                                type="text"
                                value={dishForm.image_url.startsWith("data:") ? "" : dishForm.image_url}
                                onChange={(e) => setDishForm({ ...dishForm, image_url: e.target.value })}
                                placeholder={dishForm.image_url.startsWith("data:") ? "Foto subida y optimizada lista para guardar" : "Ej: /images/costilla_dorada.jpg o https://..."}
                                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-primary"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => { setShowAddDish(false); setEditingDish(null); }}
                          className="px-5 py-2.5 rounded-xl text-zinc-400 hover:text-white text-xs font-bold"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold text-xs hover:bg-primary/90 transition-all shadow-md shadow-primary/20 cursor-pointer"
                        >
                          {editingDish ? "Guardar Cambios" : "Agregar a la Carta"}
                        </button>
                      </div>
                    </form>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Lista de Platos con Edición Rápida de Precios */}
              <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 backdrop-blur-md space-y-4">
                {menuToast && (
                  <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{menuToast}</span>
                  </div>
                )}

                {dirtyPriceItems.length > 0 && (
                  <div className="sticky top-2 z-20 px-4 py-3 rounded-2xl bg-amber-500 text-zinc-950 flex flex-wrap items-center justify-between gap-3 shadow-xl shadow-amber-500/20">
                    <div className="text-xs font-black">
                      Tienes {dirtyPriceItems.length} {dirtyPriceItems.length === 1 ? "precio modificado" : "precios modificados"} sin guardar
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDraftPrices({})}
                        className="px-3 py-1.5 rounded-xl bg-zinc-950/15 hover:bg-zinc-950/25 text-zinc-950 font-bold text-xs cursor-pointer"
                      >
                        Descartar
                      </button>
                      <button
                        type="button"
                        disabled={isBatchSavingPrices}
                        onClick={saveAllDraftPrices}
                        className="px-4 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-amber-400 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {isBatchSavingPrices ? "Guardando..." : `Guardar todos (${dirtyPriceItems.length})`}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Buscar plato, bebida o categoría..."
                        className="w-full pl-10 pr-28 py-2.5 bg-zinc-950 border border-white/10 rounded-xl text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-primary"
                      />
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                        {menuSearch && (
                          <button
                            type="button"
                            onClick={() => setMenuSearch("")}
                            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                            title="Limpiar búsqueda"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                          {filteredMenuItems.length} platos
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Filtros rápidos de estado / fotos */}
                      <div className="inline-flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-white/10">
                        <button
                          type="button"
                          onClick={() => setMenuStatusFilter("all")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            menuStatusFilter === "all" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          Todos ({menuItems.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMenuStatusFilter("available")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            menuStatusFilter === "available"
                              ? "bg-emerald-500 text-zinc-950"
                              : "text-emerald-400/80 hover:text-emerald-300"
                          }`}
                        >
                          ✓ Disp. ({menuStats.available})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMenuStatusFilter("unavailable")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            menuStatusFilter === "unavailable"
                              ? "bg-rose-500 text-white"
                              : "text-rose-400/80 hover:text-rose-300"
                          }`}
                        >
                          ✕ Agot. ({menuStats.unavailable})
                        </button>
                        {menuStats.noPhoto > 0 && (
                          <button
                            type="button"
                            onClick={() => setMenuStatusFilter("no_photo")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              menuStatusFilter === "no_photo"
                                ? "bg-amber-500 text-zinc-950"
                                : "text-amber-300 hover:text-amber-200"
                            }`}
                          >
                            📷 Sin foto ({menuStats.noPhoto})
                          </button>
                        )}
                      </div>

                      {/* Selector de vista Lista / Tarjetas */}
                      <div className="inline-flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-white/10">
                        <button
                          type="button"
                          onClick={() => setMenuViewMode("table")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                            menuViewMode === "table"
                              ? "bg-amber-500 text-zinc-950"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          <List className="w-3.5 h-3.5" /> Lista
                        </button>
                        <button
                          type="button"
                          onClick={() => setMenuViewMode("cards")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                            menuViewMode === "cards"
                              ? "bg-amber-500 text-zinc-950"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" /> Tarjetas
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Categorías con contador */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setMenuCatFilter("all")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                        menuCatFilter === "all"
                          ? "bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20"
                          : "bg-zinc-950 text-zinc-400 hover:text-white border border-white/10"
                      }`}
                    >
                      Todas ({menuItems.length})
                    </button>
                    {categories.map((c) => {
                      const count = menuStats.byCat.get(c.id) || 0;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setMenuCatFilter(c.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                            menuCatFilter === c.id
                              ? "bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20"
                              : "bg-zinc-950 text-zinc-400 hover:text-white border border-white/10"
                          }`}
                        >
                          {c.name} <span className="opacity-70">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredMenuItems.length === 0 ? (
                  <div className="text-center py-12 bg-zinc-950/60 border border-white/5 rounded-2xl space-y-3">
                    <p className="text-xs text-zinc-400">
                      No hay platos que coincidan con los filtros actuales.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuSearch("");
                        setMenuCatFilter("all");
                        setMenuStatusFilter("all");
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 font-bold text-xs cursor-pointer"
                    >
                      Mostrar toda la carta
                    </button>
                  </div>
                ) : menuViewMode === "cards" ? (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredMenuItems.map((dish) => {
                      const cat = categories.find((c) => c.id === dish.category_id)?.name || "General";
                      const llevaEntrada = dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id);
                      const draftVal = draftPrices[dish.id] ?? dish.price.toFixed(2);
                      const parsedDraft = parseFloat(draftVal);
                      const isPriceDirty =
                        draftPrices[dish.id] !== undefined &&
                        !Number.isNaN(parsedDraft) &&
                        parsedDraft > 0 &&
                        Math.abs(parsedDraft - dish.price) > 0.001;
                      return (
                        <div
                          key={dish.id}
                          className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                            dish.is_available
                              ? "bg-zinc-950/80 border-white/10 hover:border-amber-500/40"
                              : "bg-zinc-950/40 border-rose-500/25 opacity-80"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => setPhotoPickerDish(dish)}
                              title="Clic para cambiar foto"
                              className="w-16 h-16 rounded-2xl overflow-hidden bg-zinc-800 border border-white/10 hover:border-amber-400 flex items-center justify-center relative shrink-0 group cursor-pointer"
                            >
                              {dish.image_url ? (
                                <img
                                  src={resolveDishImageUrl(dish.image_url)}
                                  alt={dish.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="flex flex-col items-center text-amber-400">
                                  <Camera className="w-4 h-4" />
                                  <span className="text-[9px] font-bold">+ Foto</span>
                                </div>
                              )}
                              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[10px] font-bold">
                                Foto
                              </span>
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-sm text-white truncate">{dish.name}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="px-2 py-0.5 bg-zinc-800 rounded-md text-[10px] font-medium text-zinc-300 whitespace-nowrap">
                                  {cat}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => quickToggleDishEntrada(dish)}
                                  title="Clic para activar o quitar Entrada incluida"
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap border transition cursor-pointer ${
                                    llevaEntrada
                                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                                      : "bg-zinc-900 text-zinc-500 border-white/5 hover:text-zinc-300"
                                  }`}
                                >
                                  {llevaEntrada ? "✓ Entrada" : "Sin entrada"}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                            <div className="inline-flex items-center gap-1">
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-500">
                                  S/
                                </span>
                                <input
                                  type="number"
                                  step="0.50"
                                  min="0.50"
                                  value={draftVal}
                                  onChange={(e) =>
                                    setDraftPrices((prev) => ({ ...prev, [dish.id]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && isPriceDirty) {
                                      e.preventDefault();
                                      void saveSingleDishPrice(dish);
                                    } else if (e.key === "Escape") {
                                      setDraftPrices((prev) => {
                                        const next = { ...prev };
                                        delete next[dish.id];
                                        return next;
                                      });
                                    }
                                  }}
                                  className={`w-20 pl-6 pr-1.5 py-1.5 rounded-xl text-xs font-black focus:outline-none ${
                                    isPriceDirty
                                      ? "bg-amber-500/15 border border-amber-400 text-amber-300"
                                      : "bg-zinc-900 border border-white/10 text-primary"
                                  }`}
                                />
                              </div>
                              {isPriceDirty && (
                                <button
                                  type="button"
                                  disabled={savingPriceId === dish.id}
                                  onClick={() => saveSingleDishPrice(dish)}
                                  className="p-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-black cursor-pointer"
                                  title="Guardar precio (Enter)"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleDishAvailability(dish.id, dish.is_available)}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap transition cursor-pointer ${
                                  dish.is_available
                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                                    : "bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25"
                                }`}
                              >
                                {dish.is_available ? "✓ Disp." : "✕ Agotado"}
                              </button>
                              <button
                                type="button"
                                onClick={() => duplicateDish(dish)}
                                className="p-1.5 text-zinc-400 hover:text-amber-300 hover:bg-white/5 rounded-lg cursor-pointer"
                                title="Duplicar plato"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditDish(dish)}
                                className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer"
                                title="Editar completo"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteDish(dish.id)}
                                className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="w-full min-w-[780px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/5 text-[11px] uppercase tracking-wider text-zinc-500">
                          <th className="pb-3 px-3 font-semibold w-16">Foto</th>
                          <th className="pb-3 px-3 font-semibold">Plato</th>
                          <th className="pb-3 px-3 font-semibold">Categoría / Entrada</th>
                          <th className="pb-3 px-3 font-semibold">Precio rápido (S/)</th>
                          <th className="pb-3 px-3 font-semibold">Disponibilidad (1 clic)</th>
                          <th className="pb-3 px-3 font-semibold text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-sm">
                        {filteredMenuItems.map((dish) => {
                          const cat = categories.find(c => c.id === dish.category_id)?.name || "General";
                          const llevaEntrada = dish.includes_entrada ?? categoriaIncluyeEntradaPorDefecto(dish.category_id);
                          const draftVal = draftPrices[dish.id] ?? dish.price.toFixed(2);
                          const parsedDraft = parseFloat(draftVal);
                          const isPriceDirty =
                            draftPrices[dish.id] !== undefined &&
                            !Number.isNaN(parsedDraft) &&
                            parsedDraft > 0 &&
                            Math.abs(parsedDraft - dish.price) > 0.001;
                          return (
                            <tr key={dish.id} className="hover:bg-white/5 transition-colors">
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => setPhotoPickerDish(dish)}
                                  title="Clic para cambiar foto al instante"
                                  className="w-12 h-12 rounded-2xl overflow-hidden bg-zinc-800 border border-white/10 hover:border-amber-400 flex items-center justify-center relative shadow-md group cursor-pointer"
                                >
                                  {dish.image_url ? (
                                    <img
                                      src={resolveDishImageUrl(dish.image_url)}
                                      alt={dish.name}
                                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                    />
                                  ) : (
                                    <div className="flex flex-col items-center text-amber-400">
                                      <Camera className="w-4 h-4" />
                                      <span className="text-[8px] font-bold">Foto</span>
                                    </div>
                                  )}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 max-w-[260px]">
                                <div className="font-bold text-white truncate">{dish.name}</div>
                                <div className="text-xs text-zinc-400 line-clamp-1">{dish.description}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5 flex-nowrap">
                                  <span className="px-2.5 py-1 bg-zinc-800 rounded-lg text-xs font-medium border border-white/5 whitespace-nowrap">
                                    {cat}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => quickToggleDishEntrada(dish)}
                                    title="Clic para activar o quitar Entrada incluida"
                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap transition cursor-pointer ${
                                      llevaEntrada
                                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                                        : "bg-zinc-900 text-zinc-500 border-white/10 hover:text-zinc-300"
                                    }`}
                                  >
                                    {llevaEntrada ? "✓ Entrada" : "Sin entrada"}
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="inline-flex items-center gap-1.5">
                                  <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-zinc-500">
                                      S/
                                    </span>
                                    <input
                                      type="number"
                                      step="0.50"
                                      min="0.50"
                                      value={draftVal}
                                      onChange={(e) =>
                                        setDraftPrices((prev) => ({ ...prev, [dish.id]: e.target.value }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && isPriceDirty) {
                                          e.preventDefault();
                                          void saveSingleDishPrice(dish);
                                        } else if (e.key === "Escape") {
                                          setDraftPrices((prev) => {
                                            const next = { ...prev };
                                            delete next[dish.id];
                                            return next;
                                          });
                                        }
                                      }}
                                      className={`w-24 pl-7 pr-2 py-1.5 rounded-xl text-xs font-black focus:outline-none transition ${
                                        isPriceDirty
                                          ? "bg-amber-500/15 border border-amber-400 text-amber-300"
                                          : "bg-zinc-950 border border-white/10 text-primary focus:border-primary"
                                      }`}
                                      title="Edita el precio directo y presiona Enter"
                                    />
                                  </div>
                                  {isPriceDirty && (
                                    <button
                                      type="button"
                                      disabled={savingPriceId === dish.id}
                                      onClick={() => saveSingleDishPrice(dish)}
                                      className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black transition cursor-pointer"
                                      title="Guardar nuevo precio (Enter)"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => toggleDishAvailability(dish.id, dish.is_available)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                                    dish.is_available
                                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/30"
                                      : "bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-emerald-500/15 hover:text-emerald-300 hover:border-emerald-500/30"
                                  }`}
                                  title={dish.is_available ? "Clic para marcar Agotado" : "Clic para marcar Disponible"}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  {dish.is_available ? "Disponible" : "Agotado"}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => duplicateDish(dish)}
                                    className="p-2 text-zinc-400 hover:text-amber-300 hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                                    title="Duplicar plato"
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditDish(dish)}
                                    className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                                    title="Editar completo"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteDish(dish.id)}
                                    className="p-2 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PERSONAL */}
          {activeTab === 'personal' && (
            <div className="space-y-6">
              {showAddStaff && (
                <div className="bg-zinc-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
                  <h3 className="text-lg font-bold mb-4">Agregar Nuevo Personal</h3>
                  <form onSubmit={handleAddStaff} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-zinc-400">Nombre Completo</label>
                      <input type="text" required value={newStaff.name} onChange={e => setNewStaff({ ...newStaff, name: e.target.value })} className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-zinc-400">Correo Electrónico</label>
                      <input type="email" required value={newStaff.email} onChange={e => setNewStaff({ ...newStaff, email: e.target.value })} className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-zinc-400">Contraseña</label>
                      <input type="password" required value={newStaff.password} onChange={e => setNewStaff({ ...newStaff, password: e.target.value })} className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-zinc-400">Rol</label>
                      <select value={newStaff.role_id} onChange={e => setNewStaff({ ...newStaff, role_id: Number(e.target.value) })} className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary">
                        <option value={1}>Administrador</option>
                        <option value={2}>Mesero</option>
                        <option value={3}>Cajero</option>
                        <option value={4}>Cocinero / Chef</option>
                      </select>
                    </div>
                    <div className="md:col-span-2 flex justify-end gap-3 mt-2">
                      <button type="button" onClick={() => setShowAddStaff(false)} className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white transition-colors text-xs font-bold">Cancelar</button>
                      <button type="submit" className="px-6 py-2 bg-primary text-primary-foreground rounded-xl font-bold text-xs hover:bg-primary/90 transition-all">Guardar</button>
                    </div>
                  </form>
                </div>
              )}

              <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 backdrop-blur-md">
                <div className="table-scroll">
                  <table className="w-full min-w-[720px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/5 text-xs uppercase tracking-wider text-zinc-500">
                        <th className="pb-4 px-4 font-semibold">Nombre</th>
                        <th className="pb-4 px-4 font-semibold">Correo</th>
                        <th className="pb-4 px-4 font-semibold">Rol</th>
                        <th className="pb-4 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm">
                      {staff.map((member) => (
                        <tr key={member.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-4 px-4 font-medium">{member.name}</td>
                          <td className="py-4 px-4 text-zinc-400">{member.email}</td>
                          <td className="py-4 px-4">
                            <span className="px-3 py-1 bg-zinc-800 rounded-lg text-xs font-bold border border-white/5">
                              {member.role_id === 1 ? 'Admin' : member.role_id === 2 ? 'Mesero' : member.role_id === 3 ? 'Cajero' : member.role_id === 4 ? 'Cocinero / Chef' : 'Cliente'}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-right">
                            <button onClick={() => deleteStaff(member.id)} className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: RESERVAS */}
          {activeTab === 'reservas' && (
            <div className="space-y-6">
              {/* Metric Cards para Reservas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 bg-zinc-900/60 border border-white/5 rounded-2xl backdrop-blur-md">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs uppercase font-bold text-zinc-400">Total Solicitudes</span>
                    <CalendarCheck className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-2xl font-black">{reservations.length}</div>
                </div>

                <div className="p-5 bg-zinc-900/60 border border-amber-500/20 rounded-2xl backdrop-blur-md">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs uppercase font-bold text-amber-400">Por Confirmar</span>
                    <Clock className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="text-2xl font-black text-amber-400">
                    {reservations.filter(r => r.status === 'Pendiente').length}
                  </div>
                </div>

                <div className="p-5 bg-zinc-900/60 border border-emerald-500/20 rounded-2xl backdrop-blur-md">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs uppercase font-bold text-emerald-400">Confirmadas</span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-black text-emerald-400">
                    {reservations.filter(r => r.status === 'Confirmada').length}
                  </div>
                </div>

                <div className="p-5 bg-zinc-900/60 border border-white/5 rounded-2xl backdrop-blur-md">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs uppercase font-bold text-zinc-400">Comensales Previstos</span>
                    <Users className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="text-2xl font-black text-blue-400">
                    {reservations
                      .filter(r => r.status === 'Confirmada' || r.status === 'Pendiente')
                      .reduce((sum, r) => sum + (r.guests_count || 0), 0)}
                  </div>
                </div>
              </div>

              {/* Filtros de estado */}
              <div className="flex flex-wrap gap-2 items-center bg-zinc-900/40 p-2 rounded-2xl border border-white/5">
                {['todas', 'Pendiente', 'Confirmada', 'Completada', 'Cancelada'].map(f => (
                  <button
                    key={f}
                    onClick={() => setReservationFilter(f)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${reservationFilter === f
                        ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                      }`}
                  >
                    {f === 'todas' ? 'Todas' : f}
                  </button>
                ))}
              </div>

              {/* Tabla de Reservas */}
              <div className="bg-zinc-900/40 border border-white/5 rounded-3xl p-4 sm:p-6 backdrop-blur-md">
                {reservations.filter(r => reservationFilter === 'todas' || r.status === reservationFilter).length === 0 ? (
                  <div className="text-center py-16 text-zinc-500">
                    <Calendar className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="text-base font-semibold">No hay reservas con este filtro</p>
                    <p className="text-xs text-zinc-600 mt-1">Las reservas hechas desde la página principal aparecerán aquí.</p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="w-full min-w-[720px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/5 text-xs uppercase tracking-wider text-zinc-500">
                          <th className="pb-4 px-4 font-semibold">Código / Cliente</th>
                          <th className="pb-4 px-4 font-semibold">Fecha & Hora</th>
                          <th className="pb-4 px-4 font-semibold">Personas</th>
                          <th className="pb-4 px-4 font-semibold">Contacto & WhatsApp</th>
                          <th className="pb-4 px-4 font-semibold">Petición Especial</th>
                          <th className="pb-4 px-4 font-semibold">Estado</th>
                          <th className="pb-4 px-4 font-semibold text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-sm">
                        {reservations
                          .filter(r => reservationFilter === 'todas' || r.status === reservationFilter)
                          .map((res) => {
                            const custName = res.customer_name || res.name || "Cliente";
                            const custPhone = res.customer_phone || res.phone || "";
                            const custEmail = res.customer_email || res.email || "";
                            const custNotes = res.special_requests || res.notes || "";
                            const cleanDate = (res.reservation_date || "").split("T")[0];
                            const cleanPhone = custPhone.replace(/\D/g, "");
                            const whatsappUrl = `https://wa.me/51${cleanPhone}?text=${encodeURIComponent(
                              `¡Hola ${custName}! Te saludamos de Sabor Chugurano sobre tu reserva del día ${cleanDate} a las ${res.reservation_time}.`
                            )}`;


                            return (
                              <tr key={res.id} className="hover:bg-white/5 transition-colors">
                                <td className="py-4 px-4">
                                  <div className="font-bold text-white text-sm">{custName}</div>
                                  <div className="text-xs text-primary font-mono mt-0.5">
                                    #RES-{res.id.toString().padStart(4, '0')}
                                  </div>
                                </td>

                                <td className="py-4 px-4">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                                    <Calendar className="w-3.5 h-3.5 text-primary" />
                                    {cleanDate}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-1">
                                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                                    {res.reservation_time}
                                  </div>
                                </td>

                                <td className="py-4 px-4">
                                  <span className="px-3 py-1 bg-zinc-800 rounded-lg text-xs font-bold text-zinc-200 border border-white/5 inline-flex items-center gap-1.5">
                                    <Users className="w-3.5 h-3.5 text-primary" />
                                    {res.guests_count} {res.guests_count === 1 ? 'persona' : 'personas'}
                                  </span>
                                </td>

                                <td className="py-4 px-4">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-zinc-300">{custPhone || "Sin teléfono"}</span>
                                    {cleanPhone && (
                                      <a
                                        href={whatsappUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-0.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                                        title="Contactar por WhatsApp"
                                      >
                                        <MessageSquare className="w-3 h-3" /> WhatsApp
                                      </a>
                                    )}
                                  </div>
                                  {custEmail && (
                                    <div className="text-xs text-zinc-500 mt-1 flex items-center gap-1 truncate max-w-[160px]">
                                      <Mail className="w-3 h-3 text-zinc-500" />
                                      {custEmail}
                                    </div>
                                  )}
                                </td>

                                <td className="py-4 px-4 max-w-xs">
                                  {custNotes ? (
                                    <div className="text-xs text-amber-300/90 bg-amber-500/10 px-2.5 py-1.5 rounded-lg border border-amber-500/20 line-clamp-2">
                                      "{custNotes}"
                                    </div>
                                  ) : (
                                    <span className="text-xs text-zinc-600 italic">Ninguna</span>
                                  )}
                                </td>

                                <td className="py-4 px-4">
                                  <select
                                    value={res.status}
                                    onChange={(e) => updateReservationStatus(res.id, e.target.value)}
                                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer bg-zinc-950 focus:outline-none ${res.status === 'Pendiente' ? 'text-amber-400 border-amber-500/30' :
                                        res.status === 'Confirmada' ? 'text-emerald-400 border-emerald-500/30' :
                                          res.status === 'Completada' ? 'text-blue-400 border-blue-500/30' :
                                            'text-red-400 border-red-500/30'
                                      }`}
                                  >
                                    <option value="Pendiente">Pendiente</option>
                                    <option value="Confirmada">Confirmada</option>
                                    <option value="Completada">Completada</option>
                                    <option value="Cancelada">Cancelada</option>
                                  </select>
                                </td>

                                <td className="py-4 px-4 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {res.status === 'Pendiente' && (
                                      <button
                                        onClick={() => updateReservationStatus(res.id, 'Confirmada')}
                                        className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-bold transition-all"
                                        title="Confirmar reserva"
                                      >
                                        Confirmar
                                      </button>
                                    )}
                                    <button
                                      onClick={() => deleteReservation(res.id)}
                                      className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                      title="Eliminar reserva"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: CONFIGURACIÓN */}
          {activeTab === 'configuracion' && (
            <div className="max-w-2xl bg-zinc-900/40 border border-white/5 rounded-3xl p-8 backdrop-blur-md">
              <h3 className="text-xl font-bold mb-6 border-b border-white/10 pb-4">Preferencias de Sabor Chugurano</h3>
              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-semibold mb-2 text-zinc-400">Nombre del Restaurante</label>
                  <input type="text" defaultValue="Sabor Chugurano" className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary" />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-2 text-zinc-400">R.U.C.</label>
                  <input type="text" defaultValue="20601234567" className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-2 text-zinc-400">Moneda Oficial</label>
                  <select defaultValue="PEN" className="w-full bg-zinc-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary">
                    <option value="PEN">Soles Peruanos (S/)</option>
                    <option value="USD">Dólares Americanos ($)</option>
                  </select>
                </div>
                <div className="pt-4 border-t border-white/10 flex justify-end">
                  <button onClick={() => alert("Ajustes guardados correctamente")} className="px-6 py-3 bg-primary text-primary-foreground font-bold rounded-xl text-xs hover:bg-primary/90 transition-all shadow-md shadow-primary/20">
                    Guardar Configuración
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* MODAL DETALLE DE ORDEN / PLATOS SOLICITADOS (Item 4) */}
      <AnimatePresence>
        {selectedOrderDetails && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
            >
              <div className="p-6 border-b border-white/10 flex justify-between items-center bg-zinc-950/60">
                <div>
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    Comanda #{selectedOrderDetails.id}
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                      {etiquetaMesa(selectedOrderDetails.table_number, selectedOrderDetails.customer_name)}
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Estado actual: <span className="text-white font-bold">{selectedOrderDetails.status}</span>
                  </p>
                </div>
                <button
                  onClick={() => setSelectedOrderDetails(null)}
                  className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Platos Consumidos</h4>
                {loadingDetails ? (
                  <div className="text-center py-8 text-zinc-500 text-sm flex flex-col items-center gap-3">
                    <div className="w-8 h-8 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                    Cargando desglose de la comanda...
                  </div>
                ) : selectedOrderDetails.items && selectedOrderDetails.items.length > 0 ? (
                  <div className="space-y-3">
                    {selectedOrderDetails.items.map((item, idx) => (
                      <div key={idx} className="p-4 bg-zinc-950 rounded-2xl border border-white/5 flex justify-between items-start">
                        <div>
                          <div className="font-bold text-white text-sm">
                            {item.quantity}x {item.name}
                          </div>
                          <div className="text-xs text-zinc-500 mt-0.5">
                            Precio unitario: S/ {item.unit_price.toFixed(2)}
                          </div>
                          {item.notes && (
                            <div className="text-xs text-amber-300 mt-2 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20 italic">
                              Nota: "{item.notes}"
                            </div>
                          )}
                        </div>
                        <div className="font-black text-primary text-base">
                          S/ {item.subtotal.toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-zinc-500 text-sm">Sin desglose de platos registrado</div>
                )}

                <div className="bg-primary/10 border border-primary/20 rounded-2xl p-4 flex justify-between items-center mt-4">
                  <span className="text-sm font-bold text-zinc-300">TOTAL COMANDA</span>
                  <span className="text-2xl font-black text-primary">S/ {selectedOrderDetails.total_amount.toFixed(2)}</span>
                </div>
              </div>

              <div className="p-6 border-t border-white/10 bg-zinc-950/60 flex justify-end gap-3">
                <button
                  onClick={() => setSelectedOrderDetails(null)}
                  className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-xl text-xs transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DashboardNav({ activeTab, onSelect, pendingReservations, collapsed = false }: { activeTab: string; onSelect: (tab: string) => void; pendingReservations: number; collapsed?: boolean }) {
  const tabClass = (key: string) =>
    `w-full flex items-center rounded-xl transition-all font-medium text-sm ${
      collapsed ? "justify-center px-2 py-3" : "gap-3 px-4 py-3"
    } ${
      activeTab === key
        ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
        : "text-zinc-400 hover:text-white hover:bg-white/5"
    }`;

  return (
    <>
      <button onClick={() => onSelect("resumen")} className={tabClass("resumen")} title="Resumen General">
        <LayoutDashboard className="w-5 h-5 shrink-0" /> {!collapsed && "Resumen General"}
      </button>

      <button onClick={() => onSelect("ordenes")} className={tabClass("ordenes")} title="Gestión de Órdenes">
        <ReceiptText className="w-5 h-5 shrink-0" /> {!collapsed && "Gestión de Órdenes"}
      </button>

      <button onClick={() => onSelect("mesas")} className={tabClass("mesas")} title="Mapa de Mesas">
        <Grid3X3 className="w-5 h-5 shrink-0" /> {!collapsed && "Mapa de Mesas"}
      </button>

      <button
        onClick={() => onSelect("reservas")}
        className={`w-full flex items-center rounded-xl transition-all font-medium text-sm ${
          collapsed ? "justify-center px-2 py-3" : "justify-between px-4 py-3"
        } ${
          activeTab === "reservas"
            ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
            : "text-zinc-400 hover:text-white hover:bg-white/5"
        }`}
        title="Reservaciones"
      >
        <span className={`flex items-center ${collapsed ? "" : "gap-3"}`}>
          <CalendarCheck className="w-5 h-5 shrink-0" /> {!collapsed && "Reservaciones"}
        </span>
        {!collapsed && pendingReservations > 0 && (
          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
            activeTab === 'reservas' ? 'bg-black/25 text-white' : 'bg-amber-500/20 text-amber-400'
          }`}>
            {pendingReservations}
          </span>
        )}
      </button>

      <Link
        href="/caja"
        onClick={() => onSelect("caja")}
        title="Punto de Caja"
        className={`w-full flex items-center rounded-xl transition-all font-medium text-sm text-emerald-400 hover:bg-emerald-500/10 border border-emerald-500/20 ${
          collapsed ? "justify-center px-2 py-3" : "justify-between px-4 py-3"
        }`}
      >
        <span className={`flex items-center ${collapsed ? "" : "gap-3"}`}>
          <Receipt className="w-5 h-5 shrink-0" /> {!collapsed && "Punto de Caja"}
        </span>
        {!collapsed && <span className="text-xs bg-emerald-500/20 px-2 py-0.5 rounded-full font-bold">POS</span>}
      </Link>

      <Link
        href="/facturacion"
        onClick={() => onSelect("facturacion")}
        title="Facturación"
        className={`w-full flex items-center rounded-xl transition-all font-medium text-sm text-amber-400 hover:bg-amber-500/10 border border-amber-500/20 ${
          collapsed ? "justify-center px-2 py-3" : "justify-between px-4 py-3"
        }`}
      >
        <span className={`flex items-center ${collapsed ? "" : "gap-3"}`}>
          <ReceiptText className="w-5 h-5 shrink-0" /> {!collapsed && "Facturación"}
        </span>
        {!collapsed && <span className="text-xs bg-amber-500/20 px-2 py-0.5 rounded-full font-bold">SUNAT</span>}
      </Link>

      <Link
        href="/menu-diario"
        onClick={() => onSelect("menu-diario")}
        title="Menú del Día"
        className={`w-full flex items-center rounded-xl transition-all font-medium text-sm text-amber-300 hover:bg-amber-500/10 border border-amber-500/20 ${
          collapsed ? "justify-center px-2 py-3" : "justify-between px-4 py-3"
        }`}
      >
        <span className={`flex items-center ${collapsed ? "" : "gap-3"}`}>
          <Calendar className="w-5 h-5 shrink-0" /> {!collapsed && "Menú del Día"}
        </span>
        {!collapsed && <span className="text-xs bg-amber-500/20 px-2 py-0.5 rounded-full font-bold">S/ 10</span>}
      </Link>

      <button onClick={() => onSelect("menu")} className={tabClass("menu")} title="Carta & Menú">
        <BookOpen className="w-5 h-5 shrink-0" /> {!collapsed && "Carta & Menú"}
      </button>

      <button onClick={() => onSelect("personal")} className={tabClass("personal")} title="Personal">
        <Users className="w-5 h-5 shrink-0" /> {!collapsed && "Personal"}
      </button>

      <button onClick={() => onSelect("configuracion")} className={tabClass("configuracion")} title="Configuración">
        <Settings className="w-5 h-5 shrink-0" /> {!collapsed && "Configuración"}
      </button>
    </>
  );
}

function MetricCard({ title, value, icon, trend, isWarning }: { title: string, value: string, icon: React.ReactNode, trend?: string, isWarning?: boolean }) {
  return (
    <div className={`bg-zinc-900/50 backdrop-blur-md border ${isWarning ? 'border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.1)]' : 'border-white/5'} rounded-3xl p-4 sm:p-5 relative overflow-hidden group hover:border-white/10 transition-colors`}>
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div className="p-3 bg-zinc-800 rounded-2xl">
          {icon}
        </div>
        {trend && (
          <span className="text-xs font-bold text-emerald-400 bg-emerald-400/10 px-2.5 py-1 rounded-lg">
            {trend}
          </span>
        )}
      </div>
      <div className="relative z-10">
        <h3 className="text-zinc-400 text-xs font-medium mb-1 uppercase tracking-wider">{title}</h3>
        <div className="text-xl sm:text-2xl font-black text-white break-words">{value}</div>
      </div>
      <div className="absolute -bottom-6 -right-6 w-32 h-32 bg-white/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
    </div>
  );
}
