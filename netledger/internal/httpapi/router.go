// Package httpapi is NetLedger's web API: every address that starts with /api/.
// The screens use this API, and so can automation scripts (for example Terraform).
package httpapi

import (
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Version is the NetLedger version reported by the health check.
const Version = "0.2.0"

// API holds what the request handlers need: the database, and who is committing.
type API struct {
	db     *pgxpool.Pool
	author string
}

// Routes connects each API address to the function that answers it.
func Routes(db *pgxpool.Pool, author string) http.Handler {
	api := &API{db: db, author: author}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", api.health)
	mux.HandleFunc("GET /api/blocks", api.listBlocks)
	mux.HandleFunc("GET /api/sites", api.listSites)
	mux.HandleFunc("GET /api/vlan-types", api.listVLANTypes)
	mux.HandleFunc("GET /api/commits", api.listCommits)
	mux.HandleFunc("POST /api/commits", api.saveCommit)
	mux.HandleFunc("POST /api/scans/{source}", api.scan)
	mux.HandleFunc("GET /api/reconcile/{source}", api.reconcile)
	return mux
}
