// Talks to the NetLedger server. Every screen reads and saves through these two functions.
// When the server refuses something, its plain-English message is passed on as is.

const UNREACHABLE = "Cannot reach the NetLedger server. Start it with: go run ./cmd/server";

export class ApiError extends Error {
  change: number | undefined; // which change in a commit the error is about, when the server says

  constructor(message: string, change?: number) {
    super(message);
    this.change = change;
  }
}

export async function getJSON<T>(path: string): Promise<T> {
  return send<T>(path, { method: "GET" });
}

export async function postJSON<T>(path: string, body: unknown): Promise<T> {
  return send<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(UNREACHABLE);
  }
  const data = await response.json().catch(() => null);
  if (!data) throw new ApiError(UNREACHABLE);
  if (!response.ok) throw new ApiError(data.error ?? `The server answered ${response.status}.`, data.change);
  return data as T;
}
