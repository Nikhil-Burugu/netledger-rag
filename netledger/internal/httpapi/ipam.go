// The IPAM part of the API:
//
//	GET  /api/blocks    every block
//	GET  /api/sites       every site
//	GET  /api/vlan-types  every VLAN type, such as Data and Voice
//	GET  /api/commits     the commit log, newest first (?limit=100)
//	POST /api/commits   save a set of changes as one commit
package httpapi

import (
	"errors"
	"net/http"
	"strconv"

	"netledger/internal/ipam"
)

func (api *API) listBlocks(w http.ResponseWriter, r *http.Request) {
	blocks, err := ipam.ListBlocks(r.Context(), api.db)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"blocks": blocks})
}

func (api *API) listSites(w http.ResponseWriter, r *http.Request) {
	sites, err := ipam.ListSites(r.Context(), api.db)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"sites": sites, "kinds": ipam.SiteKinds})
}

func (api *API) listVLANTypes(w http.ResponseWriter, r *http.Request) {
	names, err := ipam.ListVLANTypes(r.Context(), api.db)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"vlanTypes": names})
}

func (api *API) listCommits(w http.ResponseWriter, r *http.Request) {
	limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || limit < 1 || limit > 500 {
		limit = 100
	}
	commits, err := ipam.ListCommits(r.Context(), api.db, limit)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"commits": commits})
}

func (api *API) saveCommit(w http.ResponseWriter, r *http.Request) {
	var req ipam.CommitRequest
	if err := readJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "The request is not valid JSON.")
		return
	}
	commit, err := ipam.Apply(r.Context(), api.db, api.author, req)
	var problem *ipam.CommitError
	if errors.As(err, &problem) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": problem.Reason, "change": problem.Index})
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"commit": commit})
}
