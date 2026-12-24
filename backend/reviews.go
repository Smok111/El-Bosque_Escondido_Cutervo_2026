package main

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"errors"
	"image/jpeg"
	"log"
	"strings"
	"time"

	"bosque-escondido/database"
	"bosque-escondido/middleware"
	"bosque-escondido/validation"

	"github.com/gofiber/fiber/v2"
)

type reviewInput struct {
	Rating  int    `json:"rating" validate:"min=1,max=5"`
	Comment string `json:"comment" validate:"min=10,max=500"`
}

type reviewRecord struct {
	ID int `json:"id"`
	reviewInput
	HasPhoto  bool      `json:"has_photo"`
	UpdatedAt time.Time `json:"updated_at"`
}

type publicReview struct {
	reviewRecord
	Author string `json:"author"`
}

const (
	maxReviewPhotoBytes = 512 * 1024
	maxReviewPhotoSide  = 1200
)

func getReviews(c *fiber.Ctx) error {
	return listReviews(c, false)
}

func getAdminReviews(c *fiber.Ctx) error {
	return listReviews(c, true)
}

func listReviews(c *fiber.Ctx, all bool) error {
	limit := " LIMIT 6"
	if all {
		limit = ""
	}
	rows, err := database.DB.Query(`
		SELECT r.id, u.name, r.rating, r.comment, r.photo_jpeg IS NOT NULL, r.updated_at
		FROM restaurant_reviews r JOIN users u ON u.id = r.user_id
		ORDER BY r.updated_at DESC, r.id DESC` + limit)
	if err != nil {
		log.Printf("Error al consultar reseñas: %v", err)
		return jsonError(c)
	}
	defer rows.Close()

	reviews := make([]publicReview, 0)
	for rows.Next() {
		var review publicReview
		var fullName string
		if err := rows.Scan(&review.ID, &fullName, &review.Rating, &review.Comment, &review.HasPhoto, &review.UpdatedAt); err != nil {
			return jsonError(c)
		}
		review.Author = "Cliente"
		if names := strings.Fields(fullName); len(names) > 0 {
			review.Author = names[0]
		}
		reviews = append(reviews, review)
	}
	if err := rows.Err(); err != nil {
		return jsonError(c)
	}
	return c.JSON(reviews)
}

func deleteReview(c *fiber.Ctx) error {
	id, err := c.ParamsInt("id")
	if err != nil || id <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Identificador de reseña inválido."})
	}
	result, err := database.DB.Exec("DELETE FROM restaurant_reviews WHERE id = $1", id)
	if err != nil {
		log.Printf("Error al eliminar reseña: %v", err)
		return jsonError(c)
	}
	count, err := result.RowsAffected()
	if err != nil {
		return jsonError(c)
	}
	if count == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "La reseña ya no existe."})
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func getReviewPhoto(c *fiber.Ctx) error {
	id, err := c.ParamsInt("id")
	if err != nil || id <= 0 {
		return c.SendStatus(fiber.StatusNotFound)
	}
	var photo []byte
	err = database.DB.QueryRow(`
		SELECT photo_jpeg FROM restaurant_reviews WHERE id = $1 AND photo_jpeg IS NOT NULL`, id,
	).Scan(&photo)
	if errors.Is(err, sql.ErrNoRows) {
		return c.SendStatus(fiber.StatusNotFound)
	}
	if err != nil {
		return jsonError(c)
	}
	c.Type("jpeg")
	c.Set(fiber.HeaderCacheControl, "no-store")
	c.Set(fiber.HeaderCrossOriginResourcePolicy, "cross-origin")
	return c.Send(photo)
}

func getMyReview(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "no-store")
	var review reviewRecord
	err := database.DB.QueryRow(`
		SELECT id, rating, comment, photo_jpeg IS NOT NULL, updated_at FROM restaurant_reviews WHERE user_id = $1`,
		middleware.UserID(c),
	).Scan(&review.ID, &review.Rating, &review.Comment, &review.HasPhoto, &review.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return c.JSON(nil)
	}
	if err != nil {
		return jsonError(c)
	}
	return c.JSON(review)
}

func deleteMyReview(c *fiber.Ctx) error {
	_, err := database.DB.Exec("DELETE FROM restaurant_reviews WHERE user_id = $1", middleware.UserID(c))
	if err != nil {
		log.Printf("Error al eliminar la reseña del cliente: %v", err)
		return jsonError(c)
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func encodeReviewPhoto(photo string) ([]byte, error) {
	encoded, ok := strings.CutPrefix(photo, "data:image/jpeg;base64,")
	if !ok || len(encoded) > base64.StdEncoding.EncodedLen(maxReviewPhotoBytes) {
		return nil, errors.New("formato o tamaño de imagen inválido")
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(data) > maxReviewPhotoBytes {
		return nil, errors.New("datos de imagen inválidos")
	}
	config, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width > maxReviewPhotoSide || config.Height > maxReviewPhotoSide {
		return nil, errors.New("dimensiones de imagen inválidas")
	}
	image, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	var clean bytes.Buffer
	if err := jpeg.Encode(&clean, image, &jpeg.Options{Quality: 82}); err != nil {
		return nil, err
	}
	if clean.Len() > maxReviewPhotoBytes {
		return nil, errors.New("imagen demasiado grande")
	}
	return clean.Bytes(), nil
}

func saveMyReview(c *fiber.Ctx) error {
	var review struct {
		reviewInput
		Photo *string `json:"photo"`
	}
	if err := c.BodyParser(&review); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Reseña inválida."})
	}
	review.Comment = strings.TrimSpace(review.Comment)
	if fields := validation.ValidateStruct(review.reviewInput); fields != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Elige de 1 a 5 estrellas y escribe un comentario de 10 a 500 caracteres.",
		})
	}

	var photo []byte
	if review.Photo != nil && *review.Photo != "" {
		var err error
		photo, err = encodeReviewPhoto(*review.Photo)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "La foto no se pudo guardar. Elige otra imagen."})
		}
	}

	if _, err := database.DB.Exec(`
		INSERT INTO restaurant_reviews (user_id, rating, comment, photo_jpeg) VALUES ($1, $2, $3, $4)
		ON CONFLICT (user_id) DO UPDATE
		SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = CURRENT_TIMESTAMP,
		    photo_jpeg = CASE WHEN $5 THEN EXCLUDED.photo_jpeg ELSE restaurant_reviews.photo_jpeg END`,
		middleware.UserID(c), review.Rating, review.Comment, photo, review.Photo != nil,
	); err != nil {
		log.Printf("Error al guardar reseña: %v", err)
		return jsonError(c)
	}
	return c.SendStatus(fiber.StatusNoContent)
}
