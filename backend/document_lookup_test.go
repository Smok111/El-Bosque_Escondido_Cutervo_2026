package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
)

func TestDocumentLookupDecolecta(t *testing.T) {
	t.Setenv("RENIEC_RUC_PROVIDER", "decolecta")
	t.Setenv("RENIEC_RUC_TOKEN", "token-de-prueba")
	previous := documentClient
	t.Cleanup(func() { documentClient = previous })
	documentClient = &http.Client{Transport: storageTransport(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Authorization") != "Bearer token-de-prueba" {
			t.Error("no se envió la credencial al proveedor")
		}
		body := `{"first_name":"Ana","first_last_name":"Pérez","full_name":"Ana Pérez"}`
		if strings.Contains(req.URL.Path, "/sunat/ruc") {
			body = `{"razon_social":"Restaurante de prueba","direccion":"Calle 1"}`
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
	})}
	app := fiber.New()
	app.Post("/documents/:type", lookupDocument)
	for _, tc := range []struct{ kind, number, expected string }{
		{"dni", "12345678", "Ana"}, {"ruc", "20123456789", "Restaurante de prueba"},
	} {
		req := httptest.NewRequest(http.MethodPost, "/documents/"+tc.kind, strings.NewReader(`{"numero":"`+tc.number+`"}`))
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if res.StatusCode != 200 || !strings.Contains(string(body), tc.expected) || strings.Contains(string(body), "token-de-prueba") {
			t.Fatalf("consulta %s: %d %s", tc.kind, res.StatusCode, body)
		}
	}
}

func TestDocumentLookupMissingToken(t *testing.T) {
	t.Setenv("RENIEC_RUC_TOKEN", "")
	app := fiber.New()
	app.Post("/documents/:type", lookupDocument)
	req := httptest.NewRequest(http.MethodPost, "/documents/dni", strings.NewReader(`{"numero":"12345678"}`))
	req.Header.Set("Content-Type", "application/json")
	res, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != fiber.StatusServiceUnavailable {
		t.Fatalf("estado: %d", res.StatusCode)
	}
}
