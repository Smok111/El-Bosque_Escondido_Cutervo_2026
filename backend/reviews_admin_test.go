package main

import (
	"net/http/httptest"
	"testing"

	"bosque-escondido/middleware"
	"github.com/gofiber/fiber/v2"
)

func TestReviewDeletionRequiresAdministrator(t *testing.T) {
	for _, tc := range []struct{ role, want int }{
		{middleware.RolCliente, fiber.StatusForbidden},
		{middleware.RolMesero, fiber.StatusForbidden},
		{middleware.RolCajero, fiber.StatusForbidden},
		{middleware.RolCocinero, fiber.StatusForbidden},
		{middleware.RolAdministrador, fiber.StatusBadRequest},
	} {
		app := fiber.New()
		app.Delete("/admin/reviews/:id", func(c *fiber.Ctx) error {
			c.Locals("role_id", tc.role)
			return c.Next()
		}, middleware.RequireRoles(middleware.RolAdministrador), deleteReview)
		response, err := app.Test(httptest.NewRequest("DELETE", "/admin/reviews/invalido", nil))
		if err != nil || response.StatusCode != tc.want {
			t.Fatalf("rol %d: respuesta %v, error %v; se esperaba %d", tc.role, response, err, tc.want)
		}
		response.Body.Close()
	}
}
