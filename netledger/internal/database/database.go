// Package database connects NetLedger to PostgreSQL and keeps its tables up to date.
package database

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Connect opens a pool of connections to PostgreSQL and checks that it answers.
func Connect(ctx context.Context, url string) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, fmt.Errorf("database settings are not valid: %w", err)
	}

	ping, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(ping); err != nil {
		pool.Close()
		return nil, fmt.Errorf("cannot reach the database (is it running? try: docker compose up -d): %w", err)
	}
	return pool, nil
}
