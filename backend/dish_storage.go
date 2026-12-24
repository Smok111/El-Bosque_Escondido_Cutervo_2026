package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"image/jpeg"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

const dishPhotoLimit = 3 * 1024 * 1024

var storageHTTPClient = &http.Client{
	Timeout: 30 * time.Second,
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

func uploadImage(c *fiber.Ctx) error {
	projectURL := strings.TrimRight(strings.TrimSpace(os.Getenv("SUPABASE_URL")), "/")
	secret := strings.TrimSpace(os.Getenv("SUPABASE_SECRET_KEY"))
	project, err := url.Parse(projectURL)
	if err != nil || project.Scheme != "https" || project.User != nil || project.Port() != "" || project.Path != "" || project.RawQuery != "" || project.Fragment != "" || !strings.HasSuffix(project.Hostname(), ".supabase.co") || secret == "" {
		return c.Status(503).JSON(fiber.Map{"error": "El almacenamiento de fotos todavía no está configurado."})
	}
	if strings.IndexFunc(secret, func(r rune) bool {
		return !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.')
	}) >= 0 {
		return c.Status(503).JSON(fiber.Map{"error": "La clave de Supabase Storage tiene caracteres inválidos. Cópiala en Render en una sola línea, sin espacios ni barras invertidas."})
	}

	file, err := c.FormFile("image")
	if err != nil || file.Size == 0 || file.Size > dishPhotoLimit {
		return c.Status(400).JSON(fiber.Map{"error": "Selecciona una imagen válida de hasta 3 MB."})
	}
	input, err := file.Open()
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "No se pudo leer la imagen."})
	}
	defer input.Close()
	image, err := io.ReadAll(io.LimitReader(input, dishPhotoLimit+1))
	if err != nil || len(image) == 0 || len(image) > dishPhotoLimit {
		return c.Status(400).JSON(fiber.Map{"error": "No se pudo leer la imagen o supera los 3 MB."})
	}
	if _, err := jpeg.DecodeConfig(bytes.NewReader(image)); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "La imagen debe tener un formato JPEG válido."})
	}

	random := make([]byte, 16)
	if _, err := rand.Read(random); err != nil {
		return jsonError(c)
	}
	objectPath := "platos/" + hex.EncodeToString(random) + ".jpg"
	objectURL := projectURL + "/storage/v1/object/fotos-platos/" + objectPath
	req, err := http.NewRequestWithContext(c.UserContext(), http.MethodPost, objectURL, bytes.NewReader(image))
	if err != nil {
		return jsonError(c)
	}
	req.Header.Set("apikey", secret)
	req.Header.Set("Content-Type", "image/jpeg")
	req.Header.Set("Cache-Control", "max-age=31536000")
	res, err := storageHTTPClient.Do(req)
	if err != nil {
		log.Printf("Error de conexión con Supabase Storage: %v", err)
		return c.Status(502).JSON(fiber.Map{"error": "No se pudo conectar con el almacenamiento de fotos."})
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		log.Printf("Supabase Storage rechazó la subida: HTTP %d", res.StatusCode)
		return c.Status(502).JSON(fiber.Map{"error": "No se pudo guardar la foto. Revisa la configuración del almacenamiento."})
	}
	return c.JSON(fiber.Map{"url": projectURL + "/storage/v1/object/public/fotos-platos/" + objectPath})
}
