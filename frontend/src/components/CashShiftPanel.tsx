"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Wallet } from "lucide-react";
import { abrirCaja, cerrarCaja, type CashShift, type useCashShifts } from "@/lib/cashShifts";

const soles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const fecha = new Intl.DateTimeFormat("es-PE", { dateStyle: "short", timeStyle: "short", timeZone: "America/Lima" });

function TurnoResumen({ shift }: { shift: CashShift }) {
  const hasShortfall = shift.difference !== null && shift.difference < 0;
  const cards: readonly [string, number, boolean][] = [
    ["Fondo inicial", shift.opening_cash, false],
    ["Cobros del turno", shift.total, false],
    ["Efectivo esperado", shift.expected_cash, false],
    ...(shift.counted_cash === null ? [] : [["Efectivo contado", shift.counted_cash, hasShortfall] as [string, number, boolean]]),
  ];

  return (
    <div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, amount, highlightRed]) => (
          <div
            key={label}
            className={`rounded-xl p-3 ${
              highlightRed ? "border border-rose-500/40 bg-rose-500/10" : "bg-black/20"
            }`}
          >
            <dt className={`text-xs ${highlightRed ? "text-rose-300" : "text-zinc-400"}`}>{label}</dt>
            <dd className={`mt-1 text-lg font-bold tabular-nums ${highlightRed ? "text-rose-400" : ""}`}>
              {soles.format(Number(amount))}
            </dd>
          </div>
        ))}
      </dl>
      {Object.keys(shift.methods).length > 0 && (
        <ul aria-label="Totales por método" className="mt-3 flex flex-wrap gap-2 text-sm">
          {Object.entries(shift.methods).map(([method, amount]) => (
            <li key={method} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-zinc-200">{method} · {soles.format(amount)}</li>
          ))}
        </ul>
      )}
      {shift.difference !== null && (
        hasShortfall ? (
          <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-sm font-bold text-rose-400">
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            <span>Faltante de {soles.format(Math.abs(shift.difference))}</span>
          </div>
        ) : (
          <p className={`mt-3 text-sm font-semibold ${shift.difference === 0 ? "text-emerald-300" : "text-amber-300"}`}>
            {shift.difference === 0 ? "Caja cuadrada" : `Sobrante de ${soles.format(Math.abs(shift.difference))}`}
          </p>
        )
      )}
    </div>
  );
}

export default function CashShiftPanel({ state }: { state: ReturnType<typeof useCashShifts> }) {
  const [closeId, setCloseId] = useState<number | null>(null);
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = state.data?.active;
  const closing = Boolean(active && active.id === closeId);
  const canOpen = Boolean(state.data && !active);
  const amount = closing ? counted : opening;

  const parsedCounted = closing && counted.trim() !== "" ? Number(counted) : null;
  const countedValid = parsedCounted !== null && Number.isFinite(parsedCounted) && parsedCounted >= 0;
  const diffCents =
    active && countedValid
      ? Math.round(parsedCounted * 100) - Math.round(active.expected_cash * 100)
      : null;
  const hasShortfall = diffCents !== null && diffCents < 0;
  const shortfallAmount = hasShortfall ? Math.abs(diffCents) / 100 : 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || amount.trim() === "" || (!canOpen && !closing)) return;
    if (active && closing && hasShortfall && note.trim() === "") {
      setError("Hay un faltante en caja. Debes justificar el motivo antes de confirmar el cierre.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (active && closing) await cerrarCaja(active.id, Number(amount), note.trim());
      else await abrirCaja(Number(amount));
      setCounted("");
      setOpening("");
      setNote("");
      setCloseId(null);
      await state.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la caja.");
      await state.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="cash-shift-title" className="mb-7 rounded-2xl border border-white/10 bg-zinc-900/65 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Wallet aria-hidden="true" className="mt-1 size-5 text-brand-300" />
          <div>
            <h2 id="cash-shift-title" className="text-lg font-bold">
              {active ? `Caja abierta · Turno #${active.id}` : state.data ? "Caja cerrada" : "Turno de caja"}
            </h2>
            {active && <p className="text-xs text-zinc-400">{active.opened_by} · {fecha.format(new Date(active.opened_at))}</p>}
            {canOpen && <p className="text-sm text-zinc-400">Ingresa el fondo inicial para empezar a cobrar.</p>}
          </div>
        </div>
        {active && !closing && (
          <button type="button" onClick={() => { setCloseId(active.id); setCounted(""); setNote(""); setError(""); }} className="rounded-xl border border-brand-500/40 px-4 py-2 text-sm font-bold text-brand-200 hover:bg-brand-500/10">
            Cerrar caja
          </button>
        )}
      </div>

      {state.error && <p role="alert" className="mt-3 text-sm text-amber-300">{state.error}</p>}
      {active && <div className="mt-4"><TurnoResumen shift={active} /></div>}
      {(canOpen || closing) && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          {closing && diffCents !== null && (
            hasShortfall ? (
              <div role="status" className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-200">
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-rose-400" />
                <div>
                  <p className="font-bold text-rose-400">
                    Faltante detectado: -{soles.format(shortfallAmount)}
                  </p>
                  <p className="text-xs text-rose-200/90">
                    Esperado: {soles.format(active?.expected_cash ?? 0)} · Contado: {soles.format(parsedCounted ?? 0)}. Justifica el motivo para cerrar caja.
                  </p>
                </div>
              </div>
            ) : diffCents === 0 ? (
              <p role="status" className="text-xs font-semibold text-emerald-300">
                Caja cuadrada: coincide con el efectivo esperado ({soles.format(active?.expected_cash ?? 0)}).
              </p>
            ) : (
              <p role="status" className="text-xs font-semibold text-amber-300">
                Sobrante detectado: +{soles.format(diffCents / 100)} sobre lo esperado ({soles.format(active?.expected_cash ?? 0)}).
              </p>
            )
          )}

          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold text-zinc-200">
              {closing ? "Efectivo contado (S/)" : "Fondo inicial (S/)"}
              <input
                type="number"
                min="0"
                max="9999999999.99"
                step="0.01"
                inputMode="decimal"
                required
                value={amount}
                onChange={(event) => {
                  (closing ? setCounted : setOpening)(event.target.value);
                  if (error) setError("");
                }}
                className={`w-44 rounded-xl border bg-zinc-950 px-3 py-2 text-white ${
                  hasShortfall ? "border-rose-500/60 text-rose-300 focus:border-rose-400" : "border-white/10"
                }`}
              />
            </label>
            {closing && (
              <label className={`grid min-w-48 flex-1 gap-1 text-sm font-semibold ${hasShortfall ? "text-rose-300" : "text-zinc-200"}`}>
                {hasShortfall ? "Justificación del faltante (obligatoria) *" : "Nota de cierre (opcional)"}
                <input
                  value={note}
                  maxLength={300}
                  required={hasShortfall}
                  placeholder={hasShortfall ? "Explica por qué falta dinero (vuelto, gasto, error de conteo...)" : "Observaciones del cierre"}
                  onChange={(event) => {
                    setNote(event.target.value);
                    if (error) setError("");
                  }}
                  className={`w-full rounded-xl border bg-zinc-950 px-3 py-2 text-white ${
                    hasShortfall && note.trim() === ""
                      ? "border-rose-500/70 focus:border-rose-400"
                      : "border-white/10"
                  }`}
                />
              </label>
            )}
            <button type="submit" disabled={busy} className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
              {closing ? "Confirmar cierre" : "Abrir caja"}
            </button>
            {closing && (
              <button type="button" disabled={busy} onClick={() => setCloseId(null)} className="rounded-xl border border-white/10 px-3 py-2 text-sm text-zinc-300">
                Cancelar
              </button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-400">{error}</p>}

      {Boolean(state.data?.history.length) && (
        <details className="mt-5 border-t border-white/10 pt-3">
          <summary className="cursor-pointer text-sm font-bold text-brand-200">Historial de cierres</summary>
          <div className="mt-3 space-y-3">
            {state.data?.history.map((shift) => {
              const shiftShortfall = shift.difference !== null && shift.difference < 0;
              return (
                <details
                  key={shift.id}
                  className={`rounded-xl border p-3 ${
                    shiftShortfall ? "border-rose-500/35 bg-rose-950/10" : "border-white/10"
                  }`}
                >
                  <summary className="cursor-pointer text-sm font-semibold flex flex-wrap items-center gap-2">
                    <span>
                      Turno #{shift.id} · {shift.closed_at && fecha.format(new Date(shift.closed_at))} · {shift.closed_by || "Personal"} · {soles.format(shift.total)}
                    </span>
                    {shiftShortfall && shift.difference !== null && (
                      <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-xs font-bold text-rose-400">
                        Faltante: -{soles.format(Math.abs(shift.difference))}
                      </span>
                    )}
                  </summary>
                  <div className="mt-3">
                    <p className="mb-2 text-xs text-zinc-400">Apertura de {shift.opened_by} · {fecha.format(new Date(shift.opened_at))}</p>
                    <TurnoResumen shift={shift} />
                    {shift.closing_note && (
                      <p className={`mt-2 rounded-lg px-3 py-2 text-sm ${
                        shiftShortfall
                          ? "border border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "text-zinc-300"
                      }`}>
                        <span className="font-bold">
                          {shiftShortfall ? "Justificación del faltante: " : "Nota de cierre: "}
                        </span>
                        {shift.closing_note}
                      </p>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </details>
      )}
    </section>
  );
}
