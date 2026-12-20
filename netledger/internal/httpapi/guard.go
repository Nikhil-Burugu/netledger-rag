// Guard protects NetLedger from other websites open in the same browser. It wraps every request:
//   - Requests must be addressed to this server (127.0.0.1, localhost, or the address it listens on).
//     A page that points its own web address at this laptop (DNS rebinding) is refused.
//   - Saves (anything but reading) must come from NetLedger's own screens or from a script,
//     never from another website. Go's built-in cross-origin protection checks this.
//   - Answers tell the browser not to show NetLedger inside another site's page, and not to guess file types.
package httpapi

import (
	"net"
	"net/http"
)

// contentPolicy lets the screens load only NetLedger's own files. Inline styles are allowed because
// the animations set them.
const contentPolicy = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
	"font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

// Guard wraps next. listenAddr is where the server listens, such as 127.0.0.1:8080.
func Guard(listenAddr string, next http.Handler) http.Handler {
	allowed := map[string]bool{"127.0.0.1": true, "localhost": true, "::1": true}
	if host, _, err := net.SplitHostPort(listenAddr); err == nil && host != "" {
		allowed[host] = true
	}
	crossSite := http.NewCrossOriginProtection()

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host // no port in the address
		}
		if !allowed[host] {
			http.Error(w, "NetLedger only answers requests addressed to this server.", http.StatusMisdirectedRequest)
			return
		}
		if err := crossSite.Check(r); err != nil {
			writeError(w, http.StatusForbidden, "NetLedger refused a change sent from another website.")
			return
		}
		w.Header().Set("Content-Security-Policy", contentPolicy)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}
