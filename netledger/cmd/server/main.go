// NetLedger server: the program that starts everything.
// It reads the settings, connects to PostgreSQL and updates the tables,
// then serves the API under /api/ and the screens for every other address.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"time"

	"netledger/internal/config"
	"netledger/internal/database"
	"netledger/internal/httpapi"
	"netledger/internal/webui"
)

func main() {
	if err := run(); err != nil {
		slog.Error("NetLedger stopped", "error", err)
		os.Exit(1)
	}
}

func run() error {
	// Stop cleanly when Ctrl+C is pressed.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()

	cfg := config.Load()

	db, err := database.Connect(ctx, cfg.DatabaseURL())
	if err != nil {
		return err
	}
	defer db.Close()

	if err := database.Migrate(ctx, db); err != nil {
		return err
	}

	mux := http.NewServeMux()
	httpapi.MountIntelligence(mux, os.Getenv("INTELLIGENCE_URL"))
	mux.Handle("/api/", httpapi.Routes(db, cfg.Author))
	mux.Handle("/", webui.Handler(cfg.WebDir))

	// Guard refuses requests from other websites open in the same browser
	server := &http.Server{Addr: cfg.ListenAddr, Handler: httpapi.Guard(cfg.ListenAddr, mux), ReadHeaderTimeout: 10 * time.Second}

	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		server.Shutdown(shutdown)
	}()

	slog.Info("NetLedger is running", "address", "http://"+cfg.ListenAddr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
