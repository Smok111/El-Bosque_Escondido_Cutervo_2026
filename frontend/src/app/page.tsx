"use client";

import { apiFetch, clearSession } from "@/lib/api";
import { hoyLimaISO } from "@/lib/menuDiario";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { 
  ArrowRight, 
  Calendar, 
  Clock, 
  Users, 
  Phone, 
  User, 
  Mail, 
  CheckCircle2, 
  CalendarCheck2,
  Lock,
  LogOut,
  Menu,
  X,
  MapPin
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import RestaurantReviews from "@/components/RestaurantReviews";
import PublicMenu from "@/components/PublicMenu";
import VisitDetails from "@/components/VisitDetails";
import VisitGallery from "@/components/VisitGallery";
import { RESTAURANT_HOURS, RESTAURANT_NAME } from "@/lib/branding";
import restaurantLogo from "../../public/images/logo-fondo-oscuro.webp";
import terracePhoto from "../../public/images/terraza-cutervo.webp";
import balconyPhoto from "../../public/images/balcon-cutervo.webp";

const visitLinks = [
  { href: "#nosotros", label: "Sobre nosotros" },
  { href: "#carta", label: "Carta" },
  { href: "#fotos", label: "Fotos" },
  { href: "#resenas", label: "Reseñas" },
  { href: "#como-llegar", label: "Cómo llegar" },
];

const reservationTimes = [
  { label: "9:00 a. m.", value: "09:00" },
  { label: "10:00 a. m.", value: "10:00" },
  { label: "11:00 a. m.", value: "11:00" },
  { label: "12:00 p. m.", value: "12:00" },
  { label: "12:30 p. m.", value: "12:30" },
  { label: "1:00 p. m.", value: "13:00" },
  { label: "1:30 p. m.", value: "13:30" },
  { label: "2:00 p. m.", value: "14:00" },
  { label: "3:00 p. m.", value: "15:00" },
  { label: "4:00 p. m.", value: "16:00" },
  { label: "5:00 p. m.", value: "17:00" },
];

export default function Home() {
  // Formulario de Reserva
  const [resForm, setResForm] = useState({
    name: "",
    phone: "",
    email: "",
    date: "",
    time: "13:00",
    guests: 2,
    notes: ""
  });
  const [isSubmittingRes, setIsSubmittingRes] = useState(false);
  const [confirmedReservation, setConfirmedReservation] = useState<{
    id: number;
    name: string;
    date: string;
    time: string;
    guests: number;
  } | null>(null);
  const [loggedUser, setLoggedUser] = useState<{
    id?: number;
    name?: string;
    email?: string;
    phone?: string;
    role_id?: number;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const stored = localStorage.getItem("user");
        if (!stored) return;
        const parsed = JSON.parse(stored);
        setLoggedUser(parsed);
        setResForm((prev) => ({
          ...prev,
          name: prev.name || parsed.name || "",
          email: prev.email || parsed.email || "",
          phone: prev.phone || parsed.phone || ""
        }));
      } catch {
        setLoggedUser(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedUser) {
      window.location.href = "/login?next=/#reservas";
      return;
    }
    setIsSubmittingRes(true);

    try {
      const res = await apiFetch("/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: resForm.name,
          phone: resForm.phone,
          email: resForm.email,
          reservation_date: resForm.date,
          reservation_time: resForm.time,
          guests_count: Number(resForm.guests),
          notes: resForm.notes
        })
      });

      if (res.ok) {
        const data = await res.json();
        setConfirmedReservation({
          id: data.reservation_id,
          name: resForm.name,
          date: resForm.date,
          time: resForm.time,
          guests: Number(resForm.guests)
        });
        setResForm((prev) => ({
          ...prev,
          date: "",
          time: "13:00",
          guests: 2,
          notes: ""
        }));
      } else {
        if (res.status === 401) {
          clearSession();
          setLoggedUser(null);
          window.location.href = "/login?next=%2F%23reservas";
          return;
        }
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Error al registrar la reserva. Por favor, verifica tus datos.");
      }
    } catch (err) {
      console.error(err);
      alert("Error de conexión al registrar la reserva.");
    } finally {
      setIsSubmittingRes(false);
    }
  };

  const handleLogout = () => {
    clearSession();
    setLoggedUser(null);
    setConfirmedReservation(null);
  };

  const panelHref =
    loggedUser?.role_id === 1 ? "/dashboard" :
    loggedUser?.role_id === 2 ? "/pedidos" :
    loggedUser?.role_id === 3 ? "/caja" :
    loggedUser?.role_id === 4 ? "/cocina" : "";

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/30">
      
      {/* NAVBAR PÚBLICA PARA CLIENTES */}
      <nav aria-label="Navegación principal" className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-[#101711]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="group flex items-center shrink-0" aria-label={`${RESTAURANT_NAME} - Inicio`}>
            <span className="sm:hidden">
              <Logo size={42} variant="badge" />
            </span>
            <span className="hidden sm:flex">
              <Logo size={46} />
            </span>
          </Link>

          {/* Enlaces de Navegación del Cliente */}
          <div className="hidden xl:flex items-center gap-2 2xl:gap-5 text-sm font-semibold tracking-wide text-zinc-300 whitespace-nowrap">
            {visitLinks.map(({ href, label }) => (
              <a key={href} href={href} className="rounded-full px-3 py-2 transition-colors hover:bg-white/5 hover:text-primary">{label}</a>
            ))}
          </div>

          {/* Acciones */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {loggedUser ? (
              <>
                <Link
                  href="/mis-reservas"
                  className="px-3 sm:px-4 py-2 rounded-full border border-white/10 hover:border-primary/40 text-xs font-semibold text-zinc-300 hover:text-white transition-all flex items-center gap-1.5"
                  title="Ver mis reservas"
                >
                  <CalendarCheck2 className="w-3.5 h-3.5 text-brand-400" />
                  <span className="hidden sm:inline">Mis reservas</span>
                </Link>
                {panelHref && (
                  <Link
                    href={panelHref}
                    className="hidden sm:inline-flex px-4 py-2 rounded-full border border-white/10 hover:border-primary/40 text-xs font-semibold text-zinc-300 hover:text-white transition-all"
                  >
                    Panel
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="p-2 sm:p-2.5 rounded-full border border-white/10 text-zinc-400 hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
                  title={`Cerrar sesión${loggedUser.name ? ` de ${loggedUser.name}` : ""}`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="px-3 sm:px-4 py-2 rounded-full border border-white/10 hover:border-primary/40 text-xs font-semibold text-zinc-300 hover:text-white transition-all flex items-center gap-1.5 group"
                title="Iniciar sesión o crear cuenta"
              >
                <User className="w-3.5 h-3.5 text-zinc-400 group-hover:text-primary transition-colors" />
                <span className="hidden sm:inline">Ingresar</span>
              </Link>
            )}

            <a
              href="#reservas"
              className="visit-action visit-action-primary min-h-10 whitespace-nowrap px-4 py-2 text-xs sm:px-5"
            >
              Reservar mesa <ArrowRight aria-hidden="true" className="hidden h-3.5 w-3.5 sm:block" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="visit-action visit-action-secondary min-h-10 p-2 xl:hidden"
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-controls={mobileMenuOpen ? "visit-mobile-navigation" : undefined}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="visit-mobile-navigation"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="xl:hidden border-t border-white/5 bg-background/95 backdrop-blur-xl px-4 pb-4 pt-2 space-y-1"
          >
            {visitLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-white/5 hover:text-brand-400 transition-colors"
              >
                {item.label}
              </a>
            ))}

            {loggedUser ? (
              <>
                <Link
                  href="/mis-reservas"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-white/5 hover:text-brand-400 transition-colors"
                >
                  Mis reservas
                </Link>
                {panelHref && (
                  <Link
                    href={panelHref}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-white/5 hover:text-brand-400 transition-colors"
                  >
                    Panel
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  Cerrar sesión
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-white/5 hover:text-brand-400 transition-colors"
              >
                Ingresar
              </Link>
            )}
          </motion.div>
        )}
        </AnimatePresence>
      </nav>

      <main>
        <section aria-labelledby="visit-title" className="relative isolate overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-[30rem] sm:h-[34rem] md:inset-y-0 md:left-[18%] md:h-auto">
            <Image
              src={terracePhoto}
              alt=""
              fill
              sizes="(min-width: 768px) 82vw, 100vw"
              className="object-cover object-[center_48%]"
              fetchPriority="high"
              loading="eager"
            />
            <div className="visit-hero-shade absolute inset-0" />
          </div>

          <div className="relative mx-auto grid max-w-7xl items-center gap-4 px-4 pb-14 pt-26 sm:px-8 md:min-h-[min(90svh,54rem)] md:grid-cols-[1.15fr_0.85fr] md:gap-6 md:pb-20 md:pt-32">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="order-2 max-w-2xl md:order-1"
            >
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-brand-200">Restaurante campestre</p>
              <h1 id="visit-title" className="font-display text-[clamp(3.8rem,9vw,8.6rem)] leading-[0.85] tracking-[-0.02em] text-[#f6f0de]">
                <span className="block">El Bosque</span>{" "}
                <span className="block">Escondido</span>{" "}
                <em className="mt-4 block text-[0.54em] leading-none text-brand-300">Cutervo</em>
              </h1>
              <p className="mt-5 font-display text-3xl leading-tight text-[#f6f0de] sm:text-[2rem]">
                Cocina tradicional de Cutervo a la carta.
              </p>
              <p className="mt-4 flex max-w-md items-start gap-2.5 text-sm leading-relaxed text-brand-100 sm:text-base">
                <Clock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-brand-300" />
                <span className="text-pretty">{RESTAURANT_HOURS}</span>
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#reservas" className="visit-action visit-action-primary">Reservar mesa <ArrowRight aria-hidden="true" className="h-4 w-4" /></a>
                <a href="#carta" className="visit-action visit-action-secondary">Ver carta</a>
                <a href="#como-llegar" className="visit-action visit-action-secondary"><MapPin aria-hidden="true" className="h-4 w-4" /> Cómo llegar</a>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.12, ease: "easeOut" }}
              className="relative order-1 my-1 flex justify-end pr-3 sm:pr-8 md:order-2 md:justify-center md:self-end md:pb-8 md:pr-0 lg:pb-4"
            >
              <div className="relative isolate w-32 sm:w-44 md:w-52 lg:w-64">
                <div aria-hidden="true" className="absolute inset-0 -z-10 rounded-full bg-background/60 blur-2xl" />
                <Image
                  src={restaurantLogo}
                  alt=""
                  loading="eager"
                  sizes="(min-width: 1024px) 256px, (min-width: 768px) 208px, (min-width: 640px) 176px, 128px"
                  className="visit-emblem h-auto w-full"
                />
              </div>
            </motion.div>
          </div>
        </section>

        <section id="nosotros" aria-labelledby="about-title" className="scroll-mt-24 px-4 py-14 sm:px-8 lg:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-8 md:grid-cols-2 lg:gap-16">
            <div className="relative aspect-[5/4] overflow-hidden rounded-3xl border border-white/10 md:aspect-[6/5]">
              <Image
                src={balconyPhoto}
                alt="La luz de la tarde desde el balcón de El Bosque Escondido Cutervo"
                fill
                sizes="(min-width: 768px) 48vw, 100vw"
                className="object-cover object-[center_57%]"
              />
            </div>
            <div>
              <h2 id="about-title" className="mb-5 font-display text-5xl leading-none text-brand-100 sm:text-6xl">
                Sobre nosotros
              </h2>
              <p className="max-w-lg leading-relaxed text-brand-100">
                <strong className="font-semibold">{RESTAURANT_NAME}</strong> está en el camino a La Culluna. En nuestro comedor y en la terraza hay espacio para juntarse con la familia, ponerse al día con los amigos y quedarse a conversar después de comer.
              </p>
              <p className="mt-4 max-w-lg leading-relaxed text-muted-foreground">
                Desde tu cuenta puedes reservar una mesa, consultar la fecha y la hora de tu visita o cancelar si cambian tus planes.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#reservas" className="visit-action visit-action-primary">
                  Reservar mesa <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </a>
                <Link href="/mis-reservas" className="visit-action visit-action-secondary">
                  <CalendarCheck2 aria-hidden="true" className="h-4 w-4" /> Mis reservas
                </Link>
              </div>
            </div>
          </div>
        </section>

        <PublicMenu />
        <VisitGallery />
        <RestaurantReviews customerId={loggedUser?.role_id === 5 ? loggedUser.id : undefined} />
        <VisitDetails />

      {/* SECCIÓN RESERVAS */}
      <section className="relative z-10 scroll-mt-20 border-t border-brand-500/15 bg-[#121d16] py-16 lg:py-24" id="reservas">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center max-w-2xl mx-auto mb-16"
          >
            <h2 className="mb-4 font-display text-5xl leading-none text-brand-100 sm:text-6xl">Reserva tu mesa</h2>
            <p className="text-zinc-300">Elige una fecha de atención y la hora de llegada. {RESTAURANT_HOURS}</p>
          </motion.div>

          <div className="max-w-4xl mx-auto">
            <AnimatePresence mode="wait">
              {confirmedReservation ? (
                /* Tarjeta de Confirmación de Reserva */
                <motion.div
                  key="confirmation"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-zinc-900/80 border border-emerald-500/40 rounded-3xl p-8 lg:p-12 text-center shadow-[0_0_50px_rgba(16,185,129,0.15)] relative overflow-hidden backdrop-blur-xl"
                >
                  <div className="w-20 h-20 bg-emerald-500/20 text-emerald-400 rounded-3xl flex items-center justify-center mx-auto mb-6 border border-emerald-500/30">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-black text-white mb-2">¡Reserva confirmada con éxito!</h3>
                  <p className="text-zinc-400 text-sm max-w-md mx-auto mb-8">
                    Te esperamos en <strong className="text-white">{RESTAURANT_NAME}</strong>. Hemos separado tu mesa para la fecha y la hora seleccionadas.
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-zinc-950 p-6 rounded-2xl border border-white/5 text-left mb-8">
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block">Código de reserva</span>
                      <span className="text-base font-black text-brand-400">#RES-{confirmedReservation.id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block">Titular</span>
                      <span className="text-base font-bold text-white truncate block">{confirmedReservation.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block">Fecha y hora</span>
                      <span className="text-base font-bold text-white">{confirmedReservation.date} • {confirmedReservation.time}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block">Comensales</span>
                      <span className="text-base font-bold text-emerald-400">{confirmedReservation.guests} {confirmedReservation.guests === 1 ? "persona" : "personas"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-center gap-4">
                    <Link
                      href="/mis-reservas"
                      className="px-8 py-3 bg-primary text-primary-foreground font-black rounded-xl text-xs hover:bg-primary/90 transition-all shadow-md shadow-primary/20 inline-flex items-center gap-2"
                    >
                      <CalendarCheck2 className="w-4 h-4" /> Ver mis reservas
                    </Link>
                    <button
                      onClick={() => setConfirmedReservation(null)}
                      className="px-8 py-3 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Realizar otra reserva
                    </button>
                  </div>
                </motion.div>
              ) : (
                /* Formulario de Reserva */
                <motion.div
                  key="form"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-zinc-900/60 border border-white/10 rounded-3xl p-5 sm:p-8 lg:p-12 shadow-2xl backdrop-blur-md"
                >
                  {!loggedUser ? (
                    <div className="text-center py-8">
                      <div className="w-20 h-20 bg-primary/15 text-primary rounded-3xl flex items-center justify-center mx-auto mb-6 border border-primary/30">
                        <Lock className="w-9 h-9" />
                      </div>
                      <h3 className="text-2xl font-black text-white mb-3">Ingresa o crea tu cuenta para reservar</h3>
                      <p className="text-zinc-400 text-sm max-w-md mx-auto mb-8">
                        Regístrate gratis para reservar tu mesa, revisar tus reservas y cancelarlas cuando lo necesites.
                      </p>
                      <div className="flex flex-col sm:flex-row justify-center gap-3">
                        <Link
                          href="/registro?next=%2F%23reservas"
                          className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-primary text-primary-foreground font-black rounded-2xl text-sm hover:bg-primary/90 transition-all shadow-[0_0_25px_rgba(114,183,88,0.3)]"
                        >
                          Crear Cuenta <ArrowRight className="w-4 h-4" />
                        </Link>
                        <Link
                          href="/login?next=%2F%23reservas"
                          className="inline-flex items-center justify-center gap-2 px-8 py-3.5 border border-white/15 text-white font-bold rounded-2xl text-sm hover:bg-white/5 transition-all"
                        >
                          Iniciar Sesión
                        </Link>
                      </div>
                    </div>
                  ) : (
                  <form onSubmit={handleReservationSubmit} className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-2 border-b border-white/10">
                      <p className="text-sm text-zinc-400">
                        Reservando como <strong className="text-white">{loggedUser.name || "cliente"}</strong>
                      </p>
                      <Link
                        href="/mis-reservas"
                        className="text-xs font-semibold text-brand-400 hover:text-brand-300 inline-flex items-center gap-1.5"
                      >
                        <CalendarCheck2 className="w-3.5 h-3.5" /> Ver mis reservas
                      </Link>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-primary" /> Nombre y Apellidos *
                        </label>
                        <input
                          type="text"
                          required
                          value={resForm.name}
                          onChange={(e) => setResForm({ ...resForm, name: e.target.value })}
                          placeholder="Ej. Juan Pérez"
                          className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-primary" /> Teléfono / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          required
                          value={resForm.phone}
                          onChange={(e) => setResForm({ ...resForm, phone: e.target.value })}
                          placeholder="Ej. 987654321"
                          className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-6">
                      <div>
                        <label htmlFor="reservation-date" className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-primary" /> Fecha *
                        </label>
                        <input
                          id="reservation-date"
                          type="date"
                          required
                          value={resForm.date}
                          min={hoyLimaISO()}
                          onChange={(e) => setResForm({ ...resForm, date: e.target.value })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors [color-scheme:dark]"
                        />
                      </div>

                      <div>
                        <label htmlFor="reservation-time" className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-primary" /> Horario Preferido *
                        </label>
                        <select
                          id="reservation-time"
                          value={resForm.time}
                          onChange={(e) => setResForm({ ...resForm, time: e.target.value })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors"
                        >
                          {reservationTimes.map(t => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-primary" /> Comensales *
                        </label>
                        <select
                          value={resForm.guests}
                          onChange={(e) => setResForm({ ...resForm, guests: Number(e.target.value) })}
                          className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].map(n => (
                            <option key={n} value={n}>{n} {n === 1 ? 'Persona' : 'Personas'}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-2 text-zinc-300 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-primary" /> Correo Electrónico (Opcional)
                      </label>
                      <input
                        type="email"
                        value={resForm.email}
                        onChange={(e) => setResForm({ ...resForm, email: e.target.value })}
                        placeholder="tu-email@ejemplo.com (para enviarte confirmación)"
                        className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-primary transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-2 text-zinc-300">
                        Notas especiales (cumpleaños, ubicación en terraza, etc.)
                      </label>
                      <textarea
                        rows={2}
                        value={resForm.notes}
                        onChange={(e) => setResForm({ ...resForm, notes: e.target.value })}
                        placeholder="Escribe cualquier detalle que nos ayude a darte la mejor atención..."
                        className="w-full bg-zinc-950 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary transition-colors resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingRes}
                      className="visit-action visit-action-primary w-full cursor-pointer disabled:cursor-wait disabled:opacity-50"
                    >
                      {isSubmittingRes ? "Confirmando tu reserva…" : "Confirmar reserva"} <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </form>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>
      </main>

      {/* FOOTER */}
      <footer className="py-12 border-t border-white/5 bg-zinc-950 text-zinc-400 text-xs relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <Logo size={40} />
            <span className="text-zinc-600 hidden sm:inline">•</span>
            <span className="hidden sm:inline">© {new Date().getFullYear()} Todos los derechos reservados.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:gap-6">
            <a href="#carta" className="hover:text-brand-400 transition-colors">Carta</a>
            <a href="#resenas" className="hover:text-brand-400 transition-colors">Reseñas</a>
            <a href="#como-llegar" className="hover:text-brand-400 transition-colors">Ubicación y horario</a>
            <a href="#reservas" className="hover:text-white transition-colors">Reservas</a>
            <Link
              href="/mis-reservas"
              className="text-zinc-400 hover:text-brand-400 transition-colors flex items-center gap-1 font-semibold"
            >
              <CalendarCheck2 className="w-3.5 h-3.5" /> Mis reservas
            </Link>
            {!loggedUser && (
              <Link
                href="/login"
                className="text-zinc-400 hover:text-brand-400 transition-colors flex items-center gap-1 font-semibold"
              >
                <User className="w-3.5 h-3.5" /> Acceso Personal
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
