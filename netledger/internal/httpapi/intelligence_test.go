package httpapi

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestIntelligenceBoundary(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if r.Header.Get("Cookie") != "" || r.Header.Get("Authorization") != "" || r.URL.RawQuery != "" {
			t.Error("Unexpected credentials or query")
		}
		if r.Method == "POST" && string(body) != "{\"question\":\"demo\"}" {
			t.Error("Only a question may reach Intelligence")
		}
		w.Write([]byte("{}"))
	}))
	defer upstream.Close()
	mux := http.NewServeMux()
	MountIntelligence(mux, upstream.URL)
	for _, c := range []struct {
		method, path, body string
		want               int
	}{
		{"GET", "health", "", 200},
		{"GET", "graph", "", 200},
		{"GET", "scenarios", "", 200},
		{"GET", "sync", "", 200},
		{"POST", "sync/rebuild", "", 415},
		{"POST", "sync/delete", "", 404},
		{"POST", "inspect", "{\"question\":\"demo\",\"extra\":\"private\"}", 200},
		{"POST", "investigate", "{\"question\":\"demo\"}", 200},
		{"POST", "investigate", "{}", 400},
		{"GET", "investigate", "", 405},
		{"POST", "seed", "", 404},
	} {
		req := httptest.NewRequest(c.method, "/api/intelligence/"+c.path+"?drop=yes", strings.NewReader(c.body))
		req.Header.Set("Cookie", "private")
		req.Header.Set("Authorization", "private")
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != c.want {
			t.Errorf("%s returned %d, expected %d", c.path, res.Code, c.want)
		}
	}
}
