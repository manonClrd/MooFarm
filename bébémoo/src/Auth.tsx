// Calls to the auth routes of the Express server + token storage.
export const API_URL = "http://localhost:3000";
const TOKEN_KEY = "farm_token";

export type User = {
  user_id: number;
  firstname: string;
  lastname: string;
  username: string;
  role: "admin" | "user" | "visitor";
  farm_id: number | null;
};

type AuthResponse = { token: string; user: User };

async function post(path: string, data: object): Promise<AuthResponse> {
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
  return body as AuthResponse;
}

function save({ token }: AuthResponse) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export async function login(username: string, password: string) {
  save(await post("/auth/login", { username, password }));
}

export type Farm = { farm_id: number; name: string; location: string };

// Where the new user goes: an existing farm (role "user") or a farm created with the account (role "admin")
export type FarmChoice = { farm_id: number } | { new_farm: { name: string; location: string } };

export async function register(
  firstname: string,
  lastname: string,
  username: string,
  password: string,
  farm: FarmChoice,
) {
  save(await post("/auth/register", { firstname, lastname, username, password, ...farm }));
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

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const logout = () => sessionStorage.removeItem(TOKEN_KEY);