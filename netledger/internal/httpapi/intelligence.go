package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

// MountIntelligence exposes fixed, same-origin operations. Only the
// explicitly submitted question crosses this boundary, never IPAM state,
// database credentials, cookies, client tokens or arbitrary request headers.
func MountIntelligence(mux *http.ServeMux, base string) {
	client := &http.Client{
		Timeout:       100 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	for _, op := range []struct{ method, path string }{
		{"GET", "/health"}, {"POST", "/inspect"}, {"POST", "/investigate"},
		{"GET", "/scenarios"}, {"GET", "/graph"}, {"GET", "/sync"}, {"POST", "/sync/retry"},
		{"POST", "/sync/reconcile"}, {"POST", "/sync/rebuild"},
	} {
		mux.HandleFunc(op.method+" /api/intelligence"+op.path, func(w http.ResponseWriter, r *http.Request) {
			const unavailable = "Intelligence is unavailable. Check the Week 2 API and try again."
			if base == "" {
				writeError(w, http.StatusServiceUnavailable, unavailable)
				return
			}
			var payload []byte
			if op.method == "POST" && strings.HasPrefix(op.path, "/sync/") && !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
				writeError(w, http.StatusUnsupportedMediaType, "Use JSON for synchronization controls.")
				return
			}
			if op.method == "POST" && !strings.HasPrefix(op.path, "/sync/") {
				var q struct {
					Question string `json:"question"`
				}
				if readJSON(r, &q) != nil || strings.TrimSpace(q.Question) == "" || len([]rune(q.Question)) > 2000 {
					writeError(w, http.StatusBadRequest, "Enter a question of 1 to 2,000 characters.")
					return
				}
				payload, _ = json.Marshal(q)
			}
			req, err := http.NewRequestWithContext(r.Context(), op.method, strings.TrimRight(base, "/")+op.path, bytes.NewReader(payload))
			if err != nil {
				writeError(w, http.StatusServiceUnavailable, unavailable)
				return
			}
			req.Header.Set("Content-Type", "application/json")
			resp, err := client.Do(req)
			if err != nil {
				writeError(w, http.StatusBadGateway, unavailable)
				return
			}
			defer resp.Body.Close()
			raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
			if err != nil || resp.StatusCode != http.StatusOK || !json.Valid(raw) {
				writeError(w, http.StatusBadGateway, unavailable)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "no-store")
			w.Write(raw)
		})
	}
}
