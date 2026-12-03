// Calls to the auth routes of the Express server + token storage.
export const API_URL = "http://localhost:3000";
const TOKEN_KEY = "farm_token"; // access token: short lived, sent with every request
const REFRESH_KEY = "farm_refresh_token"; // refresh token: long lived, only used to get a new access token

export type User = {
  user_id: number;
  firstname: string;
  lastname: string;
  username: string;
  role: "admin" | "user" | "visitor";
  farm_id: number | null;
};

type AuthResponse = { token: string; refresh_token: string; user: User };

// answer of /auth/register when the user joins an existing farm: no tokens until the admin accepts the account
type PendingResponse = { pending: true; message: string };

async function post(path: string, data: object): Promise<AuthResponse | PendingResponse> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch {
    throw new Error("Cannot reach the server. Is it running?");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return body as AuthResponse | PendingResponse;
}

function save({ token, refresh_token }: AuthResponse) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(REFRESH_KEY, refresh_token);
}

export async function login(username: string, password: string) {
  save((await post("/auth/login", { username, password })) as AuthResponse);
}

export type Farm = { farm_id: number; name: string; location: string };

// Where the new user goes: an existing farm (role "user") or a farm created with the account (role "admin")
export type FarmChoice = { farm_id: number } | { new_farm: { name: string; location: string } };

// "logged_in": the account is ready (the user created his farm). "pending": he joined a farm and must wait for its admin.
export async function register(
  firstname: string,
  lastname: string,
  username: string,
  password: string,
  farm: FarmChoice,
): Promise<"logged_in" | "pending"> {
  const result = await post("/auth/register", { firstname, lastname, username, password, ...farm });
  if ("pending" in result) return "pending";
  save(result);
  return "logged_in";
}

// public route, used to fill the list of farms on the sign up page
export async function getFarms(): Promise<Farm[]> {
  let res: Response;
  try {
    res = await fetch(API_URL + "/farm");
  } catch {
    throw new Error("Cannot reach the server. Is it running?");
  }
  if (!res.ok) throw new Error(`Could not load the farms (${res.status})`);
  return (await res.json()) as Farm[];
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);

// The role written in the access token. Only used to show or hide buttons: the server is the one that checks it.
export function getRole(): User["role"] | null {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { role?: User["role"] };
    return payload.role ?? null;
  } catch {
    return null;
  }
}

// Logs out: forgets both tokens here and tells the server to revoke the refresh token.
export function logout() {
  const refreshToken = getRefreshToken();
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  if (refreshToken) {
    fetch(API_URL + "/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    }).catch(() => {}); // if the server is unreachable, the token will simply expire
  }
}

// Asks the server for a new pair of tokens with the refresh token.
// Returns false when the session is really over (no refresh token, or the server refuses it).
async function requestNewTokens(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  let res: Response;
  try {
    res = await fetch(API_URL + "/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch {
    throw new Error("Cannot reach the server. Is it running?"); // not a logout: the user can try again
  }
  if (res.status === 400 || res.status === 401) return false;
  if (!res.ok) throw new Error(`Request failed (${res.status})`);

  save((await res.json()) as AuthResponse);
  return true;
}

// A refresh token works only once. So the requests that fail together must share ONE refresh,
// and two browser tabs must not refresh at the same moment (the "Web Locks" below).
let refreshing: Promise<boolean> | null = null;

function withTabLock<T>(job: () => Promise<T>): Promise<T> {
  return "locks" in navigator ? navigator.locks.request("farm-refresh", job) : job();
}

// expiredToken = the access token that was just refused
export function refreshSession(expiredToken: string): Promise<boolean> {
  refreshing ??= withTabLock(async () => {
    const current = getToken();
    if (current !== null && current !== expiredToken) return true; // another request or tab already renewed it
    return requestNewTokens();
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}
