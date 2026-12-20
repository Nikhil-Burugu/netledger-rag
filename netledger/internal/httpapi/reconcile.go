// The Reconcile part of the API: compare what is live in production with IPAM.
//
//	POST /api/scans/azure      look at Azure now (read-only) and keep what was found
//	GET  /api/reconcile/azure  the differences between the last scan and IPAM
//
// On-prem uses the same addresses with "on-prem" once its scan is built.
// Reconciling is a normal commit: send the proposed changes to POST /api/commits.
package httpapi

import (
	"context"
	"net/http"
	"time"

	"netledger/internal/discovery"
	"netledger/internal/discovery/azure"
	"netledger/internal/ipam"
	"netledger/internal/reconcile"
)

// knownSource checks the {source} part of the address, and answers for the caller when it is wrong.
func knownSource(w http.ResponseWriter, r *http.Request) (string, bool) {
	source := r.PathValue("source")
	if source != "azure" && source != "on-prem" {
		writeError(w, http.StatusNotFound, "Scans are for azure or on-prem.")
		return "", false
	}
	return source, true
}

func (api *API) scan(w http.ResponseWriter, r *http.Request) {
	source, ok := knownSource(w, r)
	if !ok {
		return
	}
	if source == "on-prem" {
		writeError(w, http.StatusNotImplemented, "On-prem scans are not built yet.")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
	defer cancel()
	networks, err := azure.Scan(ctx)
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	if err := discovery.Save(ctx, api.db, source, networks); err != nil {
		serverError(w, err)
		return
	}
	api.reconcile(w, r)
}

func (api *API) reconcile(w http.ResponseWriter, r *http.Request) {
	source, ok := knownSource(w, r)
	if !ok {
		return
	}
	scan, err := discovery.Latest(r.Context(), api.db, source)
	if err != nil {
		serverError(w, err)
		return
	}
	if scan == nil {
		writeJSON(w, http.StatusOK, map[string]any{"scannedAt": nil, "found": 0, "matches": 0, "differences": []reconcile.Difference{}})
		return
	}
	blocks, err := ipam.ListBlocks(r.Context(), api.db)
	if err != nil {
		serverError(w, err)
		return
	}
	matches, differences := reconcile.Compare(blocks, scan.Networks, source)
	writeJSON(w, http.StatusOK, map[string]any{
		"scannedAt": scan.ScannedAt, "found": len(scan.Networks), "matches": matches, "differences": differences,
	})
}
