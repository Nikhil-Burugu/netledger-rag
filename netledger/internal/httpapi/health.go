// The health check answers one question: is NetLedger up, and can it reach the database?
// The screens use it, and later Kubernetes will too.
package httpapi

import (
	"context"
	"net/http"
	"time"
)

func (api *API) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	if err := api.db.Ping(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]any{"ok": false, "database": "not reachable", "version": Version})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "database": "ok", "version": Version})
}
