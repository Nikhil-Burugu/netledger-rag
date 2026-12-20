// Helpers that read requests and send JSON answers back to the screens or to scripts.
package httpapi

import (
	"encoding/json"
	"log/slog"
	"net/http"
)

// writeJSON sends a value as JSON with the given HTTP status code.
func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		slog.Error("could not send the answer", "error", err)
	}
}

// writeError sends an error message people can read, e.g. {"error": "172.20.64.0/20 already exists."}.
func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

// serverError logs what went wrong and tells the caller to look in the server log.
func serverError(w http.ResponseWriter, err error) {
	slog.Error("request failed", "error", err)
	writeError(w, http.StatusInternalServerError, "Something went wrong on the server. The details are in the server log.")
}

// readJSON reads a JSON request body (up to 1 MB) into value.
func readJSON(r *http.Request, value any) error {
	return json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<20)).Decode(value)
}
