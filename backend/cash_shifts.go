package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"bosque-escondido/database"
	"bosque-escondido/middleware"

	"github.com/gofiber/fiber/v2"
)

type cashShift struct {
	ID           int64              `json:"id"`
	OpenedAt     time.Time          `json:"opened_at"`
	OpenedBy     string             `json:"opened_by"`
	OpeningCash  float64            `json:"opening_cash"`
	ClosedAt     *time.Time         `json:"closed_at"`
	ClosedBy     string             `json:"closed_by"`
	CountedCash  *float64           `json:"counted_cash"`
	ExpectedCash float64            `json:"expected_cash"`
	Difference   *float64           `json:"difference"`
	ClosingNote  string             `json:"closing_note"`
	Total        float64            `json:"total"`
	Methods      map[string]float64 `json:"methods"`
}

const cashShiftAmounts = `
	SELECT payment_method, amount FROM payments WHERE cash_shift_id = s.id AND status = 'Completado'
	UNION ALL
	SELECT payment_method, amount FROM venta_payments WHERE cash_shift_id = s.id`

func getCashShifts(c *fiber.Ctx) error {
	rows, err := database.DB.Query(`
		WITH recent AS (
			SELECT * FROM cash_shifts ORDER BY (closed_at IS NULL) DESC, id DESC LIMIT 31
		)
		SELECT s.id, s.opened_at, COALESCE(opener.name, 'Personal'), s.opening_cash::float8,
			s.closed_at, COALESCE(closer.name, ''), s.counted_cash::float8,
			COALESCE(s.expected_cash_at_close, s.opening_cash + totals.cash)::float8,
			(s.counted_cash - s.expected_cash_at_close)::float8, s.closing_note,
			totals.total::float8, totals.methods
		FROM recent s
		LEFT JOIN users opener ON opener.id = s.opened_by
		LEFT JOIN users closer ON closer.id = s.closed_by
		CROSS JOIN LATERAL (
			SELECT COALESCE(SUM(amount), 0) AS total,
				COALESCE(SUM(amount) FILTER (WHERE payment_method = 'Efectivo'), 0) AS cash,
				COALESCE(jsonb_object_agg(payment_method, amount), '{}'::jsonb) AS methods
			FROM (SELECT payment_method, SUM(amount) AS amount FROM (` + cashShiftAmounts + `) movements
				GROUP BY payment_method) grouped
		) totals
		ORDER BY (s.closed_at IS NULL) DESC, s.id DESC`)
	if err != nil {
		return cashShiftFailure(c)
	}
	defer rows.Close()

	var active *cashShift
	history := []cashShift{}
	for rows.Next() {
		var shift cashShift
		var methods []byte
		if err := rows.Scan(&shift.ID, &shift.OpenedAt, &shift.OpenedBy, &shift.OpeningCash,
			&shift.ClosedAt, &shift.ClosedBy, &shift.CountedCash, &shift.ExpectedCash,
			&shift.Difference, &shift.ClosingNote, &shift.Total, &methods); err != nil {
			return cashShiftFailure(c)
		}
		if err := json.Unmarshal(methods, &shift.Methods); err != nil {
			return cashShiftFailure(c)
		}
		if shift.ClosedAt == nil {
			active = &shift
		} else if len(history) < 30 {
			history = append(history, shift)
		}
	}
	if rows.Err() != nil {
		return cashShiftFailure(c)
	}
	return c.JSON(fiber.Map{"active": active, "history": history})
}

func openCashShift(c *fiber.Ctx) error {
	var req struct {
		OpeningCash *float64 `json:"opening_cash"`
	}
	if err := c.BodyParser(&req); err != nil || req.OpeningCash == nil {
		return c.Status(400).JSON(fiber.Map{"error": "Ingresa el efectivo inicial"})
	}
	if _, ok := moneyCents(*req.OpeningCash); !ok {
		return c.Status(400).JSON(fiber.Map{"error": "El efectivo inicial debe ser un monto válido con hasta dos decimales"})
	}
	var id int64
	err := database.DB.QueryRow(`
		INSERT INTO cash_shifts (opened_by, opening_cash) VALUES ($1, $2)
		ON CONFLICT DO NOTHING RETURNING id`, middleware.UserID(c), *req.OpeningCash).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return c.Status(409).JSON(fiber.Map{"error": "Ya hay una caja abierta"})
	}
	if err != nil {
		return cashShiftFailure(c)
	}
	return c.Status(201).JSON(fiber.Map{"id": id})
}

func closeCashShift(c *fiber.Ctx) error {
	var req struct {
		ShiftID     int64    `json:"shift_id"`
		CountedCash *float64 `json:"counted_cash"`
		Note        string   `json:"note"`
	}
	if err := c.BodyParser(&req); err != nil || req.ShiftID <= 0 || req.CountedCash == nil {
		return c.Status(400).JSON(fiber.Map{"error": "Ingresa el efectivo contado para cerrar el turno"})
	}
	note := strings.TrimSpace(req.Note)
	countedCents, ok := moneyCents(*req.CountedCash)
	if !ok || len([]rune(note)) > 300 {
		return c.Status(400).JSON(fiber.Map{"error": "Revisa el importe contado y la nota de cierre"})
	}
	tx, err := database.DB.Begin()
	if err != nil {
		return cashShiftFailure(c)
	}
	defer tx.Rollback()
	id, err := lockCashShift(tx, req.ShiftID)
	if err != nil {
		return respondCashShiftError(c, err)
	}
	var expectedCents int64
	err = tx.QueryRow(`
		SELECT ROUND((opening_cash + COALESCE((
			SELECT SUM(amount) FROM (`+cashShiftAmounts+`) movements
			WHERE payment_method = 'Efectivo'
		), 0)) * 100)::bigint
		FROM cash_shifts s WHERE s.id = $1`, id).Scan(&expectedCents)
	if err != nil {
		return cashShiftFailure(c)
	}
	if countedCents < expectedCents && note == "" {
		return c.Status(400).JSON(fiber.Map{"error": "Hay un faltante en caja. Debes justificar el motivo en la nota de cierre."})
	}
	expectedCash := float64(expectedCents) / 100.0
	_, err = tx.Exec(`
		UPDATE cash_shifts s
		SET closed_at = clock_timestamp(), closed_by = $1, counted_cash = $2, closing_note = $3,
			expected_cash_at_close = $4
		WHERE s.id = $5`, middleware.UserID(c), *req.CountedCash, note, expectedCash, id)
	if err != nil || tx.Commit() != nil {
		return cashShiftFailure(c)
	}
	return c.JSON(fiber.Map{"id": id})
}

var errCashShiftChanged = errors.New("La caja cambió de turno. Actualiza la pantalla antes de continuar")

func lockCashShift(tx *sql.Tx, expectedID int64) (int64, error) {
	var id int64
	err := tx.QueryRow("SELECT id FROM cash_shifts WHERE closed_at IS NULL FOR UPDATE").Scan(&id)
	if err == nil && expectedID != 0 && id != expectedID {
		return 0, errCashShiftChanged
	}
	return id, err
}

func respondCashShiftError(c *fiber.Ctx, err error) error {
	if errors.Is(err, sql.ErrNoRows) {
		return c.Status(409).JSON(fiber.Map{"error": "Abre caja antes de continuar"})
	}
	if errors.Is(err, errCashShiftChanged) {
		return c.Status(409).JSON(fiber.Map{"error": err.Error()})
	}
	return cashShiftFailure(c)
}

func cashShiftFailure(c *fiber.Ctx) error {
	return c.Status(500).JSON(fiber.Map{"error": "No se pudo actualizar o consultar el turno de caja"})
}

func moneyCents(amount float64) (int64, bool) {
	scaled := amount * 100
	rounded := math.Round(scaled)
	if math.IsNaN(scaled) || amount < 0 || rounded > 999999999999 || math.Abs(scaled-rounded) > 0.0001 {
		return 0, false
	}
	return int64(rounded), true
}

type cashPayment struct {
	method string
	cents  int64
}

func validateCashPayments(splits []PaymentSplitRequest) ([]cashPayment, int64, error) {
	payments := make([]cashPayment, 0, len(splits))
	var total int64
	for _, split := range splits {
		method := strings.TrimSpace(split.Method)
		switch method {
		case "Efectivo", "Tarjeta", "Yape", "Plin", "Transferencia":
		default:
			return nil, 0, fmt.Errorf("Método de pago inválido: %s", method)
		}
		cents, ok := moneyCents(toFloat(split.Amount))
		if !ok || cents == 0 {
			return nil, 0, errors.New("Cada pago debe ser mayor a cero y tener como máximo dos decimales")
		}
		payments = append(payments, cashPayment{method: method, cents: cents})
		total += cents
	}
	return payments, total, nil
}
