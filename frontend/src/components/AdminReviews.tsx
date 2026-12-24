"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquare, Trash2 } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

type Review = {
  id: number;
  author: string;
  rating: number;
  comment: string;
  has_photo: boolean;
  updated_at: string;
};

export default function AdminReviews() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await apiFetch("/admin/reviews", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setReviews(await response.json());
      setError("");
    } catch {
      setError("No se pudieron cargar las reseñas. Inténtalo de nuevo.");
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function remove(review: Review) {
    if (!window.confirm(`¿Eliminar la reseña de ${review.author}? También se eliminará su foto.`)) return;
    setDeleting(review.id);
    setError("");
    try {
      const response = await apiFetch(`/admin/reviews/${review.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setReviews((current) => current?.filter((item) => item.id !== review.id) ?? null);
    } catch {
      setError("No se pudo eliminar la reseña. Inténtalo de nuevo.");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-xl border border-red-500/30 p-4 text-red-400">{error} <button onClick={() => void load()} className="underline">Actualizar</button></div>}
      {!reviews && !error && <p role="status" className="text-zinc-400">Cargando reseñas…</p>}
      {reviews?.length === 0 && <p className="rounded-2xl border border-white/10 p-8 text-zinc-400">Todavía no hay reseñas.</p>}
      {reviews?.map((review) => (
        <article key={review.id} className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="flex items-center gap-2 font-bold"><MessageSquare className="h-4 w-4 text-primary" />{review.author}</h3>
              <p className="mt-1 text-sm text-amber-400" aria-label={`${review.rating} de 5 estrellas`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
              <time className="text-xs text-zinc-400" dateTime={review.updated_at}>{new Date(review.updated_at).toLocaleDateString("es-PE")}</time>
            </div>
            <button type="button" disabled={deleting !== null} onClick={() => void remove(review)} className="flex items-center gap-2 rounded-xl border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"><Trash2 className="h-4 w-4" />{deleting === review.id ? "Eliminando…" : "Eliminar"}</button>
          </div>
          <p className="mt-4 whitespace-pre-line break-words text-sm text-zinc-200">{review.comment}</p>
          {review.has_photo && <a href={`${API_BASE}/reviews/${review.id}/photo`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-primary underline">Ver foto de la reseña</a>}
        </article>
      ))}
    </div>
  );
}
