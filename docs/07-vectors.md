# Searching by meaning

One record is short enough to embed as one chunk. Its searchable input is
the name followed by the description. The worker hashes that text with the
model name. It reuses saved vectors for matching hashes and batches unseen
texts in groups of 32. Pinecone receives IDs, vectors and digest metadata.
A hit is joined back to the corresponding record in the verified graph.

The worker remembers attempted IDs before sending writes. If a batch fails
partway through, the next attempt checks which IDs already arrived. Deletes
are restricted to tracked obsolete IDs in the inactive namespace. Upserts
and verification reads use batches of up to 64. Verification compares expected
IDs and digest metadata. It does not recompute every stored vector or enumerate
foreign IDs. Keep the index dedicated to this demo.

A rebuild can rewrite all vectors from cache. The first fill of each slot may
write many vectors. **New embeddings** measures model work, while **Vectors**
counts all records in the published copy. In local mode these counts describe
the lexical comparison over the graph, with no hosted embedding requests.
