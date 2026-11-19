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
  calf: { cow_id: number; tag: string; sex?: string; birth_date?: string | null } | null;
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

export type Cow = {
  cow_id: number;
  farm_id: number;
  tag: string;
  birth_date: string | null;
  sex: "F" | "M" | string;
  mother_id: number | null;
  father_id: number | null;
  status: "on_farm" | "sold" | string; // "on_farm" or "sold"
};

export const COW_STATUS_LABEL: Record<string, string> = { on_farm: "On the farm", sold: "Sold" };

// the cows of one farm
export const getFarmCows = (farmId: number) => get<Cow[]>(`/cow?farm_id=${farmId}`);

// one cow
export const getCow = (cowId: number) => get<Cow>(`/cow/${cowId}`);

// the calvings of one cow (as the mother)
export const getCowCalvings = (cowId: number) => get<Calving[]>(`/calving?cow_id=${cowId}`);

// one calving, with its cow, bull and calf
export const getCalving = (calvingId: number) => get<Calving>(`/calving/${calvingId}`);

// ---- writes (add / modify / delete) ----

async function send<T>(method: "POST" | "PATCH" | "DELETE", path: string, body?: object): Promise<T> {
  const token = getToken();
  if (!token) throw new SessionExpired();
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is it running?");
  }
  if (res.status === 401) {
    logout();
    throw new SessionExpired();
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export type CowInput = {
  farm_id: number;
  tag: string;
  sex: string;
  birth_date: string; // "2024-03-15"
  mother_id: number | null;
  father_id: number | null;
  status: string; // "on_farm" or "sold"
};
export const createCow = (data: CowInput) => send<Cow>("POST", "/cow", data);
export const updateCow = (cowId: number, data: CowInput) => send<Cow>("PATCH", `/cow/${cowId}`, data);
export const deleteCow = (cowId: number) => send<void>("DELETE", `/cow/${cowId}`);

// end_date is not sent: the server computes it (start_date + 275 days)
export type CalvingInput = {
  cow_id: number;
  bull_id: number | null;
  calf_id: number | null;
  start_date: string; // start of the gestation, "2026-03-01"
  state: string;
};
export const createCalving = (data: CalvingInput) => send<Calving>("POST", "/calving", data);
export const updateCalving = (calvingId: number, data: CalvingInput) => send<Calving>("PATCH", `/calving/${calvingId}`, data);
export const deleteCalving = (calvingId: number) => send<void>("DELETE", `/calving/${calvingId}`);
