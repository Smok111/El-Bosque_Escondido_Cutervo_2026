package auth

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestRestaurantSessionRoundTrip(t *testing.T) {
	t.Setenv("JWT_SECRET", "local-test-key-used-only-for-session-tests")
	const email = "mesero@bosqueescondido.example"
	token, err := GenerateToken(2, "Mesero de prueba", email, 2, "Mesero", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	claims, err := ParseToken(token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.Email != email || claims.UserID != 2 || claims.RoleID != 2 || claims.Issuer != "el-bosque-escondido-cutervo" {
		t.Fatalf("sesión inesperada: %+v", claims)
	}
}

func TestSessionRequiresConfiguredSecret(t *testing.T) {
	t.Setenv("JWT_SECRET", "")
	if _, err := GenerateToken(1, "Administrador", "admin@bosqueescondido.example", 1, "Administrador", time.Hour); err == nil {
		t.Fatal("se emitió una sesión sin secreto configurado")
	}
	if _, err := ParseToken("invalid"); err == nil {
		t.Fatal("se aceptó una sesión sin secreto configurado")
	}
}

func TestExistingSessionRemainsValid(t *testing.T) {
	const signingKey = "local-test-key-used-only-for-session-tests"
	t.Setenv("JWT_SECRET", signingKey)
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: 2,
		RoleID: 2,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    "previous-issuer",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	}).SignedString([]byte(signingKey))
	if err != nil {
		t.Fatal(err)
	}
	claims, err := ParseToken(token)
	if err != nil || claims.UserID != 2 || claims.RoleID != 2 {
		t.Fatalf("no se conservó la sesión existente: claims=%+v error=%v", claims, err)
	}
}
