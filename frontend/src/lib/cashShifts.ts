"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "./api";

export type CashShift = {
  id: number;
  opened_at: string;
  opened_by: string;
  opening_cash: number;
  closed_at: string | null;
  closed_by: string;
  counted_cash: number | null;
  expected_cash: number;
  difference: number | null;
  closing_note: string;
  total: number;
  methods: Record<string, number>;
};

type CashShifts = { active: CashShift | null; history: CashShift[] };

async function shiftRequest(path: string, options?: RequestInit) {
  const res = await apiFetch(`/cash-shifts${path}`, { cache: "no-store", ...options });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "No se pudo consultar o actualizar la caja.");
  }
  return res.json();
}

export function useCashShifts() {
  const sequence = useRef(0);
  const [data, setData] = useState<CashShifts | null>(null);
  const [error, setError] = useState("");
  const invalidate = useCallback(() => { sequence.current++; }, []);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const next: CashShifts = await shiftRequest("");
      if (request === sequence.current) {
        setData(next);
        setError("");
      }
    } catch (err) {
      if (request === sequence.current) {
        setError(err instanceof Error ? err.message : "No se pudo consultar la caja.");
      }
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 8000);
    return () => {
      invalidate();
      window.clearTimeout(initial);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [invalidate, refresh]);

  return { data, error, refresh };
}

export async function abrirCaja(efectivo: number) {
  await shiftRequest("/open", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ opening_cash: efectivo }),
  });
}

export async function cerrarCaja(id: number, efectivo: number, nota: string) {
  await shiftRequest("/close", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shift_id: id, counted_cash: efectivo, note: nota }),
  });
}
