package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"bosque-escondido/middleware"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
)

var documentClient = &http.Client{
	Timeout: 8 * time.Second,
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

func documentLookupLimiter() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        20,
		Expiration: time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			return strconv.Itoa(middleware.UserID(c))
		},
		LimitReached: func(c *fiber.Ctx) error {
			return c.Status(429).JSON(fiber.Map{"error": "Demasiadas consultas de documentos. Espera un momento."})
		},
	})
}

func lookupDocument(c *fiber.Ctx) error {
	c.Set("Cache-Control", "no-store")
	kind := c.Params("type")
	path, length := "reniec/dni", 8
	switch kind {
	case "dni":
	case "ruc":
		path, length = "sunat/ruc", 11
	default:
		return c.Status(400).JSON(fiber.Map{"error": "Tipo de documento no soportado"})
	}
	var req struct {
		Number string `json:"numero"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Número de documento inválido"})
	}
	number := strings.TrimSpace(req.Number)
	if len(number) != length || strings.Trim(number, "0123456789") != "" {
		return c.Status(422).JSON(fiber.Map{"error": "El documento no tiene el formato correcto"})
	}

	token := strings.TrimSpace(os.Getenv("RENIEC_RUC_TOKEN"))
	if token == "" {
		return c.Status(503).JSON(fiber.Map{"error": "Falta configurar RENIEC_RUC_TOKEN en Render. Puedes ingresar los datos manualmente."})
	}
	if strings.ContainsAny(token, " \t\r\n\\") {
		return c.Status(503).JSON(fiber.Map{"error": "El token de consultas en Render es inválido. Cópialo en una sola línea, sin espacios ni barras invertidas."})
	}
	base := "https://api.decolecta.com/v1"
	switch strings.ToLower(strings.TrimSpace(os.Getenv("RENIEC_RUC_PROVIDER"))) {
	case "", "decolecta":
	case "apisnet":
		base = "https://api.apis.net.pe/v2"
	default:
		return c.Status(503).JSON(fiber.Map{"error": "El proveedor de consultas no está configurado correctamente."})
	}

	request, err := http.NewRequestWithContext(c.UserContext(), http.MethodGet, base+"/"+path+"?numero="+number, nil)
	if err != nil {
		return documentUnavailable(c)
	}
	request.Header.Set("Authorization", "Bearer "+token)
	request.Header.Set("Accept", "application/json")
	res, err := documentClient.Do(request)
	if err != nil {
		return documentUnavailable(c)
	}
	defer res.Body.Close()

	switch res.StatusCode {
	case http.StatusOK:
	case http.StatusNotFound:
		return c.Status(404).JSON(fiber.Map{"error": "No se encontró el documento."})
	case http.StatusBadRequest, http.StatusUnprocessableEntity:
		return c.Status(422).JSON(fiber.Map{"error": "El proveedor no pudo consultar ese documento."})
	case http.StatusUnauthorized, http.StatusForbidden:
		return c.Status(503).JSON(fiber.Map{"error": "El proveedor rechazó la credencial de consulta. Revisa el token o registra los datos manualmente."})
	case http.StatusTooManyRequests:
		return c.Status(429).JSON(fiber.Map{"error": "Se alcanzó el límite de consultas del proveedor."})
	default:
		return documentUnavailable(c)
	}

	var data map[string]any
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&data); err != nil {
		return documentUnavailable(c)
	}
	if kind == "dni" {
		names := documentField(data, "first_name", "nombres")
		paternal := documentField(data, "first_last_name", "apellidoPaterno")
		maternal := documentField(data, "second_last_name", "apellidoMaterno")
		fullName := documentField(data, "full_name", "nombreCompleto")
		if fullName == "" {
			fullName = strings.Join(strings.Fields(names+" "+paternal+" "+maternal), " ")
		}
		if fullName == "" {
			return documentUnavailable(c)
		}
		return c.JSON(fiber.Map{
			"dni": number, "nombres": names, "apellidoPaterno": paternal,
			"apellidoMaterno": maternal, "nombreCompleto": fullName,
		})
	}
	name := documentField(data, "razon_social", "razonSocial", "nombre")
	if name == "" {
		return documentUnavailable(c)
	}
	return c.JSON(fiber.Map{
		"ruc": number, "razonSocial": name, "direccion": documentField(data, "direccion"),
		"estado": documentField(data, "estado"), "condicion": documentField(data, "condicion"),
		"departamento": documentField(data, "departamento"), "provincia": documentField(data, "provincia"),
		"distrito": documentField(data, "distrito"),
	})
}

func documentField(data map[string]any, keys ...string) string {
	for _, key := range keys {
		if value, ok := data[key].(string); ok && strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func documentUnavailable(c *fiber.Ctx) error {
	return c.Status(502).JSON(fiber.Map{"error": "No se pudo obtener la consulta de SUNAT o RENIEC. Puedes ingresar los datos manualmente."})
}
