"use client";

import Image from "next/image";
import Link from "next/link";
import { ImagePlus, MessageSquareText, Star } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { API_BASE, apiFetch } from "@/lib/api";
import { compressImageFile } from "@/lib/menuDiario";

type ReviewDraft = { rating: number; comment: string };
type ReviewRecord = ReviewDraft & { id: number; has_photo: boolean; updated_at: string };
type Review = ReviewRecord & { author: string };

const ratings = [1, 2, 3, 4, 5];
const dateFormat = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" });
const cardClass = "rounded-2xl border border-brand-500/20 bg-[#17251c] p-5 sm:p-6";
const supportedPhotoTypes = ["image/jpeg", "image/png", "image/webp"];

function reviewPhotoUrl(review: ReviewRecord) {
  return `${API_BASE}/reviews/${review.id}/photo?v=${encodeURIComponent(review.updated_at)}`;
}

function ReviewLogin() {
  return (
    <>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Inicia sesión con tu cuenta de cliente para calificar tu visita y compartir tu experiencia.
      </p>
      <Link href="/login?next=%2F%23resenas" className="visit-action visit-action-primary mt-5">
        Iniciar sesión
      </Link>
    </>
  );
}

function ReviewForm({ onSaved }: { onSaved: () => void }) {
  const [status, setStatus] = useState<"loading" | "ready" | "signed-out" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<ReviewDraft>({ rating: 0, comment: "" });
  const [hasReview, setHasReview] = useState(false);
  const [savedPhoto, setSavedPhoto] = useState("");
  const [photoEdit, setPhotoEdit] = useState<string>();
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const preview = photoEdit ?? savedPhoto;

  useEffect(() => {
    const controller = new AbortController();

    async function loadReview() {
      try {
        const response = await apiFetch("/reviews/mine", { signal: controller.signal, cache: "no-store" });
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          setStatus("signed-out");
          return;
        }
        if (!response.ok) throw new Error("No se pudo cargar la reseña");
        const review: ReviewRecord | null = await response.json();
        if (controller.signal.aborted) return;
        if (review) {
          setDraft({ rating: review.rating, comment: review.comment });
          setSavedPhoto(review.has_photo ? reviewPhotoUrl(review) : "");
          setHasReview(true);
        }
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    void loadReview();
    return () => controller.abort();
  }, [retry]);

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setMessage("");
    setPhotoError("");
    const supported = file.type ? supportedPhotoTypes.includes(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!supported || file.size > 15 * 1024 * 1024) {
      setPhotoError("Elige una foto JPG, PNG o WebP de hasta 15 MB.");
      return;
    }

    setPreparingPhoto(true);
    try {
      const image = await compressImageFile(file, 960, 0.8);
      if (!image.startsWith("data:image/jpeg;base64,")) throw new Error("Formato de foto inválido");
      setPhotoEdit(image);
    } catch {
      setPhotoError("No pudimos preparar la foto. Intenta con otra imagen.");
    } finally {
      setPreparingPhoto(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparingPhoto || saving) return;
    setError("");
    setMessage("");
    const comment = draft.comment.trim();
    if (!draft.rating || comment.length < 10) {
      setError("Elige una calificación y escribe al menos 10 caracteres.");
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch("/reviews/mine", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: draft.rating, comment, photo: photoEdit }),
      });
      if (response.status === 401 || response.status === 403) {
        setStatus("signed-out");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error || "No se pudo guardar la reseña. Inténtalo otra vez.");
        return;
      }
      setDraft({ rating: draft.rating, comment });
      if (photoEdit !== undefined) {
        setSavedPhoto(photoEdit);
        setPhotoEdit(undefined);
      }
      setMessage(hasReview ? "Tu reseña se actualizó." : "Tu reseña ya está publicada.");
      setHasReview(true);
      onSaved();
    } catch {
      setError("No pudimos conectarnos. Inténtalo otra vez.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteReview() {
    if (saving || deleting || preparingPhoto || !window.confirm("¿Quieres eliminar tu reseña y su foto?")) return;
    setDeleting(true);
    setError("");
    setMessage("");
    try {
      const response = await apiFetch("/reviews/mine", { method: "DELETE" });
      if (response.status === 401 || response.status === 403) {
        setStatus("signed-out");
        return;
      }
      if (!response.ok) throw new Error();
      setDraft({ rating: 0, comment: "" });
      setSavedPhoto("");
      setPhotoEdit(undefined);
      setPhotoError("");
      setHasReview(false);
      setMessage("Tu reseña se eliminó.");
      onSaved();
    } catch {
      setError("No se pudo eliminar tu reseña. Inténtalo otra vez.");
    } finally {
      setDeleting(false);
    }
  }

  if (status === "loading") return <p className="mt-3 text-sm text-muted-foreground" role="status">Cargando tu reseña…</p>;
  if (status === "signed-out") return <ReviewLogin />;
  if (status === "error") {
    return (
      <>
        <p className="mt-3 text-sm text-muted-foreground">No pudimos cargar tu reseña.</p>
        <button type="button" className="visit-action visit-action-secondary mt-4" onClick={() => {
          setStatus("loading");
          setRetry((value) => value + 1);
        }}>
          Volver a intentar
        </button>
      </>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4">
      {hasReview && <p className="mb-4 text-sm text-muted-foreground">Puedes corregir tu comentario, cambiar o quitar la foto y pulsar «Actualizar reseña» para guardar.</p>}
      <fieldset disabled={saving || deleting}>
        <legend className="text-sm font-semibold text-brand-100">Tu calificación</legend>
        <div className="mt-1 flex flex-wrap gap-1">
          {ratings.map((rating) => (
            <label key={rating} className="cursor-pointer">
              <input
                type="radio"
                name="review-rating"
                value={rating}
                checked={draft.rating === rating}
                onChange={() => setDraft({ ...draft, rating })}
                className="peer sr-only"
                required
              />
              <span className="sr-only">{rating} {rating === 1 ? "estrella" : "estrellas"}</span>
              <span className="flex size-10 items-center justify-center rounded-md hover:bg-white/10 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-300">
                <Star aria-hidden="true" className={`size-6 ${rating <= draft.rating ? "fill-amber-300 text-amber-300" : "text-muted-foreground"}`} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-comment" className="mt-4 block text-sm font-semibold text-brand-100">Tu comentario</label>
      <textarea
        id="review-comment"
        rows={4}
        value={draft.comment}
        onChange={(event) => setDraft({ ...draft, comment: event.target.value })}
        placeholder="Cuéntanos cómo fue tu visita"
        minLength={10}
        maxLength={500}
        required
        disabled={saving || deleting}
        aria-describedby="review-help"
        className="mt-2 block w-full resize-y rounded-xl border border-brand-500/25 bg-[#111b15] p-3 text-base leading-relaxed text-brand-100 placeholder:text-muted-foreground"
      />
      <p id="review-help" className="mt-2 text-xs text-muted-foreground">De 10 a 500 caracteres. Se publicará con tu primer nombre.</p>
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="review-photo"
            type="file"
            accept={supportedPhotoTypes.join(",")}
            className="peer sr-only"
            onChange={selectPhoto}
            disabled={preparingPhoto || saving || deleting}
            aria-describedby="review-photo-help"
          />
          <label htmlFor="review-photo" className="visit-action visit-action-secondary cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-300 peer-disabled:opacity-60">
            <ImagePlus aria-hidden="true" className="size-4" />
            {preview ? "Cambiar foto" : "Adjuntar foto"}
          </label>
          {preview && (
            <button type="button" disabled={preparingPhoto || saving || deleting} className="visit-action visit-action-secondary disabled:opacity-60" onClick={() => {
              setPhotoEdit("");
              setPhotoError("");
              setMessage("");
            }}>
              Quitar foto
            </button>
          )}
        </div>
        <p id="review-photo-help" className="mt-2 text-xs text-muted-foreground">Opcional. JPG, PNG o WebP de hasta 15 MB.</p>
        {preparingPhoto && <p role="status" className="mt-2 text-sm text-muted-foreground">Preparando la foto…</p>}
        {photoError && <p role="alert" className="mt-2 text-sm text-red-300">{photoError}</p>}
        {preview && (
          <div className="relative mt-3 aspect-[4/3] w-full max-w-48 overflow-hidden rounded-xl border border-brand-500/20 bg-[#111b15]">
            <Image src={preview} alt="Vista previa de tu foto" fill unoptimized className="object-contain" />
          </div>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={saving || deleting || preparingPhoto} className="visit-action visit-action-primary mt-4 disabled:opacity-60">
        {saving ? "Guardando…" : hasReview ? "Actualizar reseña" : "Publicar reseña"}
      </button>
      {hasReview && <button type="button" onClick={() => void deleteReview()} disabled={saving || deleting || preparingPhoto} className="visit-action visit-action-secondary ml-2 mt-4 disabled:opacity-60">{deleting ? "Eliminando…" : "Eliminar mi reseña"}</button>}
      {message && <p role="status" className="mt-3 text-sm text-brand-200">{message}</p>}
    </form>
  );
}

export default function RestaurantReviews({ customerId }: { customerId?: number }) {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  function reloadReviews() {
    setLoadError(false);
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadReviews() {
      try {
        const response = await fetch(`${API_BASE}/reviews`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("No se pudieron cargar las reseñas");
        const data: Review[] = await response.json();
        if (!controller.signal.aborted) setReviews(data);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      }
    }

    void loadReviews();
    return () => controller.abort();
  }, [revision]);

  return (
    <section id="resenas" aria-labelledby="reviews-title" className="scroll-mt-24 px-4 pb-16 sm:px-8 lg:pb-24">
      <div className="mx-auto max-w-7xl border-t border-brand-500/20 pt-8 sm:pt-12">
        <h2 id="reviews-title" className="mb-6 font-display text-5xl leading-none text-brand-100 sm:mb-8 sm:text-6xl">Reseñas</h2>
        <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr] lg:gap-6">
          <div className={cardClass}>
            <h3 className="font-display text-3xl text-brand-100">Reseñas recientes</h3>
            {loadError && (
              <div className="mt-4">
                <p role="status" className="text-sm text-muted-foreground">No pudimos cargar las reseñas.</p>
                <button type="button" onClick={reloadReviews} className="visit-action visit-action-secondary mt-3">Volver a intentar</button>
              </div>
            )}
            {!loadError && reviews === null && <p role="status" className="mt-4 text-sm text-muted-foreground">Cargando reseñas…</p>}
            {!loadError && reviews?.length === 0 && (
              <p className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-brand-500/30 px-4 py-5 text-sm text-muted-foreground">
                <MessageSquareText aria-hidden="true" className="size-5 shrink-0 text-brand-300" />
                Todavía no hay reseñas. Comparte tu experiencia y sé la primera persona en opinar.
              </p>
            )}
            {!!reviews?.length && (
              <ul className="mt-3 divide-y divide-brand-500/20">
                {reviews.map((review) => (
                  <li key={review.id} className="py-4 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="font-semibold wrap-anywhere text-brand-100">{review.author}</p>
                      <time dateTime={review.updated_at} className="text-xs text-muted-foreground">{dateFormat.format(new Date(review.updated_at))}</time>
                    </div>
                    <div role="img" aria-label={`${review.rating} de 5 estrellas`} className="mt-2 flex gap-1 text-amber-300">
                      {ratings.map((rating) => <Star key={rating} aria-hidden="true" className={`size-4 ${rating <= review.rating ? "fill-current" : "text-muted-foreground"}`} />)}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-brand-100">{review.comment}</p>
                    {review.has_photo && (
                      <a href={reviewPhotoUrl(review)} target="_blank" rel="noreferrer" className="relative mt-3 block aspect-[4/3] w-full max-w-56 overflow-hidden rounded-xl border border-brand-500/20 bg-[#111b15] hover:border-brand-300">
                        <Image src={reviewPhotoUrl(review)} alt={`Ver la foto de la reseña de ${review.author}`} fill unoptimized className="object-contain" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className={cardClass}>
            <h3 className="font-display text-3xl text-brand-100">Deja tu reseña</h3>
            {customerId ? <ReviewForm key={customerId} onSaved={reloadReviews} /> : <ReviewLogin />}
          </div>
        </div>
      </div>
    </section>
  );
}
