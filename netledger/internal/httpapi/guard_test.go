// Checks that Guard lets NetLedger's own requests through and refuses other websites.
package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGuard(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) })
	guard := Guard("127.0.0.1:8080", ok)

	cases := []struct {
		name, method, host, origin, fetchSite string
		want                                  int
	}{
		{"screens read", "GET", "127.0.0.1:8080", "", "same-origin", 200},
		{"screens save", "POST", "127.0.0.1:8080", "http://127.0.0.1:8080", "same-origin", 200},
		{"dev server save", "POST", "localhost:5173", "http://localhost:5173", "same-origin", 200},
		{"script save (no browser headers)", "POST", "127.0.0.1:8080", "", "", 200},
		{"other website save", "POST", "127.0.0.1:8080", "https://evil.example", "cross-site", 403},
		{"other website save, old browser", "POST", "127.0.0.1:8080", "https://evil.example", "", 403},
		{"DNS rebinding read", "GET", "attacker.example:8080", "", "", 421},
	}
	for _, c := range cases {
		r := httptest.NewRequest(c.method, "/api/commits", nil)
		r.Host = c.host
		if c.origin != "" {
			r.Header.Set("Origin", c.origin)
		}
		if c.fetchSite != "" {
			r.Header.Set("Sec-Fetch-Site", c.fetchSite)
		}
		w := httptest.NewRecorder()
		guard.ServeHTTP(w, r)
		if w.Code != c.want {
			t.Errorf("%s: got %d, want %d", c.name, w.Code, c.want)
		}
	}
}
