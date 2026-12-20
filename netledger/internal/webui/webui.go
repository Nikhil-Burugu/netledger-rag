// Package webui serves the screens (the built files in web/dist) to the browser.
// Any address that is not a real file gets index.html, so a link such as
// /ipam/sites still works when it is typed straight into the address bar.
package webui

import (
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// Handler serves the files in dir. Files are read through os.DirFS, which only opens names inside dir.
func Handler(dir string) http.Handler {
	screens := os.DirFS(dir)
	files := http.FileServerFS(screens)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A backslash is a folder separator on Windows, so it could reach outside the screens folder
		if strings.Contains(r.URL.Path, `\`) {
			http.NotFound(w, r)
			return
		}
		// Tidy the address ("/a/../b" becomes "b") and refuse anything that is not a plain name
		// inside the screens folder, such as a drive like "C:" or a name Windows keeps for itself, like "NUL"
		name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if name == "" {
			name = "."
		}
		if !fs.ValidPath(name) || (name != "." && !filepath.IsLocal(filepath.FromSlash(name))) {
			http.NotFound(w, r)
			return
		}
		if info, err := fs.Stat(screens, name); err != nil || info.IsDir() {
			http.ServeFileFS(w, r, screens, "index.html")
			return
		}
		files.ServeHTTP(w, r)
	})
}
