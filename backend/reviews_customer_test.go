package main

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"bosque-escondido/database"
	"github.com/gofiber/fiber/v2"
)

var reviewDeleteQuery string
var reviewDeleteArgs []driver.NamedValue

type reviewTestDriver struct{}
type reviewTestConn struct{}

func (reviewTestDriver) Open(string) (driver.Conn, error)  { return reviewTestConn{}, nil }
func (reviewTestConn) Prepare(string) (driver.Stmt, error) { return nil, driver.ErrSkip }
func (reviewTestConn) Close() error                        { return nil }
func (reviewTestConn) Begin() (driver.Tx, error)           { return nil, driver.ErrSkip }
func (reviewTestConn) ExecContext(_ context.Context, query string, args []driver.NamedValue) (driver.Result, error) {
	reviewDeleteQuery, reviewDeleteArgs = query, args
	return driver.RowsAffected(1), nil
}

func TestDeleteMyReviewUsesAuthenticatedUser(t *testing.T) {
	sql.Register("review-delete-test", reviewTestDriver{})
	db, err := sql.Open("review-delete-test", "")
	if err != nil {
		t.Fatal(err)
	}
	previous := database.DB
	database.DB = db
	t.Cleanup(func() { database.DB = previous; db.Close() })
	app := fiber.New()
	app.Delete("/reviews/mine", func(c *fiber.Ctx) error { c.Locals("user_id", 42); return c.Next() }, deleteMyReview)
	res, err := app.Test(httptest.NewRequest("DELETE", "/reviews/mine?user_id=99", nil))
	if err != nil {
		t.Fatal(err)
	}
	io.Copy(io.Discard, res.Body)
	res.Body.Close()
	if res.StatusCode != fiber.StatusNoContent || !strings.Contains(reviewDeleteQuery, "WHERE user_id = $1") || len(reviewDeleteArgs) != 1 || reviewDeleteArgs[0].Value != int64(42) {
		t.Fatalf("eliminación inesperada: estado=%d consulta=%q argumentos=%v", res.StatusCode, reviewDeleteQuery, reviewDeleteArgs)
	}
}
