// Calls that need the logged-in user (or the data of his farm).
import { API_URL, getToken, logout } from "./Auth";
import type { User } from "./Auth";

export type Me = User & { farm: { farm_id: number; name: string; location: string } | null };

export type Calving = {
  calving_id: number;
  start_date: string; // ISO date, e.g. "2026-11-20T00:00:00.000Z"
  end_date: string | null;
  state: string;
  cow: { cow_id: number; tag: string };
  bull: { cow_id: number; tag: string } | null;
  calf: { cow_id: number; tag: string } | null;
};

// thrown when the token is missing, expired or refused
export class SessionExpired extends Error {
  constructor() {
    super("Your session has expired. Please log in again.");
  }
}

async function get<T>(path: string): Promise<T> {
  const token = getToken();
  if (!token) throw new SessionExpired();
  let res: Response;
  try {
    res = await fetch(API_URL + path, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error("Cannot reach the server. Is it running?");
  }
  if (res.status === 401) {
    logout();
    throw new SessionExpired();
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

// the logged-in user, with his farm
export const getMe = () => get<Me>("/auth/me");

// every calving of the cows of one farm
export const getFarmCalvings = (farmId: number) => get<Calving[]>(`/calving?farm_id=${farmId}`);