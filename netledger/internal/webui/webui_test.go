// Checks that the screen server sends real files, sends index.html for screen addresses,
// and never hands out anything outside the screens folder.
package webui

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestHandler(t *testing.T) {
	root := t.TempDir()
	dist := filepath.Join(root, "dist")
	write := func(name, text string) {
		t.Helper()
		if err := os.MkdirAll(filepath.Dir(name), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write(filepath.Join(dist, "index.html"), "front page")
	write(filepath.Join(dist, "assets", "app.js"), "screen code")
	write(filepath.Join(root, "secret.txt"), "outside the screens folder")

	tests := []struct {
		path, want string
		code       int
	}{
		{"/", "front page", http.StatusOK},
		{"/assets/app.js", "screen code", http.StatusOK},
		{"/ipam/sites", "front page", http.StatusOK}, // a screen address, not a file
		{"/../secret.txt", "", 0},                    // 0: any answer is fine, as long as it is not the outside file
		{"/assets/../../secret.txt", "", 0},
		{`/..\secret.txt`, "", http.StatusNotFound},      // backslash
		{"/C:/Windows/win.ini", "", http.StatusNotFound}, // a drive (refused on Windows; not a file elsewhere)
	}
	handler := Handler(dist)
	for _, tc := range tests {
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req.URL.Path = tc.path // set directly, so the test sees the address exactly as written
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		body := rec.Body.String()
		if body == "outside the screens folder" {
			t.Errorf("%s: handed out a file outside the screens folder", tc.path)
		}
		if tc.code == 0 {
			continue
		}
		if tc.code == http.StatusNotFound {
			if filepath.Separator == '\\' && rec.Code != http.StatusNotFound {
				t.Errorf("%s: got %d, want 404", tc.path, rec.Code)
			}
			continue
		}
		if rec.Code != tc.code || body != tc.want {
			t.Errorf("%s: got %d %q, want %d %q", tc.path, rec.Code, body, tc.code, tc.want)
		}
	}
}
