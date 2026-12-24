package main

import (
	"bytes"
	"image"
	"image/jpeg"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
)

type storageTransport func(*http.Request) (*http.Response, error)

func (transport storageTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return transport(req)
}

func TestDishPhotoUpload(t *testing.T) {
	t.Setenv("SUPABASE_URL", "https://restaurant.supabase.co")
	t.Setenv("SUPABASE_SECRET_KEY", "private-test-key")
	previousClient := storageHTTPClient
	t.Cleanup(func() { storageHTTPClient = previousClient })
	storageHTTPClient = &http.Client{Transport: storageTransport(func(req *http.Request) (*http.Response, error) {
		if req.Method != http.MethodPost || !strings.HasPrefix(req.URL.String(), "https://restaurant.supabase.co/storage/v1/object/fotos-platos/platos/") {
			t.Errorf("petición inesperada: %s %s", req.Method, req.URL)
		}
		if req.Header.Get("apikey") != "private-test-key" || req.Header.Get("Content-Type") != "image/jpeg" {
			t.Error("faltan las cabeceras de almacenamiento")
		}
		if _, err := jpeg.Decode(req.Body); err != nil {
			t.Errorf("imagen no válida: %v", err)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("{}")), Header: make(http.Header)}, nil
	})}

	var photo bytes.Buffer
	if err := jpeg.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 2, 2)), nil); err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	file, err := form.CreateFormFile("image", "plato.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.Write(photo.Bytes()); err != nil {
		t.Fatal(err)
	}
	if err := form.Close(); err != nil {
		t.Fatal(err)
	}

	app := fiber.New()
	app.Post("/upload", uploadImage)
	req := httptest.NewRequest(http.MethodPost, "/upload", &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	res, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	result, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || !strings.Contains(string(result), "https://restaurant.supabase.co/storage/v1/object/public/fotos-platos/platos/") || strings.Contains(string(result), "private-test-key") {
		t.Fatalf("respuesta inesperada: %d %s", res.StatusCode, result)
	}
}

func TestDishPhotoRequiresStorageConfiguration(t *testing.T) {
	t.Setenv("SUPABASE_URL", "")
	t.Setenv("SUPABASE_SECRET_KEY", "")
	app := fiber.New()
	app.Post("/upload", uploadImage)
	res, err := app.Test(httptest.NewRequest(http.MethodPost, "/upload", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != 503 {
		t.Fatalf("código inesperado: %d", res.StatusCode)
	}
}

func TestDishPhotoRejectsMalformedSecret(t *testing.T) {
	t.Setenv("SUPABASE_URL", "https://restaurant.supabase.co")
	app := fiber.New()
	app.Post("/upload", uploadImage)
	for _, secret := range []string{"sb_secret_linea\npartida", "sb_secret_con espacio", `sb_secret_con\barra`} {
		t.Setenv("SUPABASE_SECRET_KEY", secret)
		res, err := app.Test(httptest.NewRequest(http.MethodPost, "/upload", nil))
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if res.StatusCode != 503 || !strings.Contains(string(body), "una sola línea") || strings.Contains(string(body), secret) {
			t.Fatalf("respuesta inesperada: %d %s", res.StatusCode, body)
		}
	}
}
