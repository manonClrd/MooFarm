// Calls that need the logged-in user (or the data of his farm).
import { API_URL, getToken, logout, refreshSession } from "./Auth";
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

// One request with the access token. If the server answers 401 (token expired), the refresh token is used
// to get a new one and the request is sent again once, so the user never notices. If that fails too,
// the session is over: the user is logged out and sent to the login page.
async function request<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: object): Promise<T> {
  const attempt = async (token: string) => {
    try {
      return await fetch(API_URL + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error("Cannot reach the server. Is it running?");
    }
  };

  const token = getToken();
  if (!token) throw new SessionExpired();

  let res = await attempt(token);
  if (res.status === 401) {
    const renewed = await refreshSession(token);
    const fresh = getToken();
    if (!renewed || !fresh) {
      logout();
      throw new SessionExpired();
    }
    res = await attempt(fresh);
    if (res.status === 401) {
      logout();
      throw new SessionExpired();
    }
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

const get = <T>(path: string) => request<T>("GET", path);

// ---- team (admins only) ----

export type TeamMember = {
  user_id: number;
  firstname: string;
  lastname: string;
  username: string;
  role: "admin" | "user" | "visitor";
  active: boolean;
  approved: boolean; // false = asked to join the farm, waiting for the admin
};

// the users of the farm of the admin
export const getTeam = () => get<TeamMember[]>("/team");

// deactivate (false) or reactivate (true) an account
export const setMemberActive = (userId: number, active: boolean) =>
  request<TeamMember>("PATCH", `/team/${userId}`, { active });

// accept a request to join the farm (to refuse it, delete the member)
export const approveMember = (userId: number) => request<TeamMember>("PATCH", `/team/${userId}`, { approved: true });

export const deleteMember = (userId: number) => request<void>("DELETE", `/team/${userId}`);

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

const send = <T>(method: "POST" | "PATCH" | "DELETE", path: string, body?: object) => request<T>(method, path, body);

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
