import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { getToken } from "../Auth";
import "../css/Home.css";

// Address of the Express server
const API_URL = "http://localhost:3000";

// Where the two buttons at the top right lead (change them if your routes are named differently)
const LOGIN_PATH = "/login";
const SIGNIN_PATH = "/signin";

type Farm = { farm_id: number; name: string; location: string };
type FarmMember = { user_id: number; firstname: string; lastname: string };
// GET /farm/:id returns the farm with its cows and its users
type FarmDetails = Farm & { cows: unknown[]; users: FarmMember[] };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(API_URL + path);
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

// lower case and no accents, so "elevage" matches "Élevage"
const norm = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// every word typed must appear in the name or the town, in any order
function matchesFor(farms: Farm[], query: string): Farm[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return farms.filter((farm) => {
    const haystack = norm(`${farm.name} ${farm.location}`);
    return words.every((word) => haystack.includes(word));
  });
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function FarmCard({ farm }: { farm: FarmDetails }) {
  return (
    <article className="mf-card">
      <h2>{farm.name}</h2>

      <dl className="mf-stats">
        <div className="mf-stat">
          <dt>Address</dt>
          <dd>{farm.location || "Not provided"}</dd>
        </div>
        <div className="mf-stat">
          <dt>Cows</dt>
          <dd className="mf-big">{farm.cows.length}</dd>
        </div>
        <div className="mf-stat">
          <dt>Team members</dt>
          <dd className="mf-big">{farm.users.length}</dd>
        </div>
      </dl>

      <h3>Team</h3>
      {farm.users.length > 0 ? (
        <ul className="mf-people">
          {farm.users.map((member) => (
            <li key={member.user_id}>
              {member.firstname} {member.lastname}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mf-muted mf-none">No team members yet.</p>
      )}
    </article>
  );
}

export default function Home() {
  const [farms, setFarms] = useState<Farm[] | null>(null); // null while loading
  const [farmsError, setFarmsError] = useState("");
  const [input, setInput] = useState("");
  const [targetId, setTargetId] = useState<number | null>(null); // farm to display
  const [farm, setFarm] = useState<FarmDetails | null>(null);
  const [farmError, setFarmError] = useState<{ id: number; message: string } | null>(null);

  // the list of farms, loaded once (used for the live search and the shortcuts)
  useEffect(() => {
    getJson<Farm[]>("/farm")
      .then(setFarms)
      .catch((err: Error) => setFarmsError(err.message));
  }, []);

  // the details of the chosen farm: address, users and cows
  useEffect(() => {
    if (targetId === null) return;
    let cancelled = false;
    getJson<FarmDetails>(`/farm/${targetId}`)
      .then((details) => {
        if (!cancelled) setFarm(details);
      })
      .catch((err: Error) => {
        if (!cancelled) setFarmError({ id: targetId, message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  const openFarm = (chosen: Farm) => {
    setInput(chosen.name);
    setTargetId(chosen.farm_id);
  };

  // Enter: open the farm if the text matches exactly one farm (or is its exact name)
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!farms || !norm(input)) return;
    const matches = matchesFor(farms, input);
    const exact = matches.find((f) => norm(f.name) === norm(input));
    const pick = exact ?? (matches.length === 1 ? matches[0] : undefined);
    if (pick) openFarm(pick);
  };

  const shownFarm = farm && farm.farm_id === targetId ? farm : null;
  const failure = farmError && farmError.id === targetId ? farmError.message : "";
  const loadingFarm = targetId !== null && !shownFarm && !failure;

  const selected = farms?.find((f) => f.farm_id === targetId);
  const farmIsOpen = selected !== undefined && norm(input) === norm(selected.name);
  const matches = farms ? matchesFor(farms, input) : [];
  const showList = matches.length > 0 && !farmIsOpen;

  let status = "";
  if (farmsError) status = `Could not load the farms: ${farmsError}`;
  else if (!farms || loadingFarm) status = "Loading...";
  else if (failure) status = `Could not load this farm: ${failure}`;
  else if (!norm(input)) status = farms.length ? `${plural(farms.length, "farm", "farms")} available.` : "No farms yet.";
  else if (farmIsOpen) status = "";
  else if (matches.length) status = `${plural(matches.length, "farm", "farms")} found.`;
  else status = `No farm found for "${input.trim()}".`;

  return (
    <div className="mf">
      <header className="mf-top">
        <Link className="mf-brand" to="/" aria-label="MooFarm home">
          <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
            <ellipse cx="5.5" cy="10" rx="4.6" ry="2.8" transform="rotate(-25 5.5 10)" fill="var(--accent)" />
            <ellipse cx="26.5" cy="10" rx="4.6" ry="2.8" transform="rotate(25 26.5 10)" fill="var(--accent)" />
            <rect x="7" y="5" width="18" height="22" rx="8" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.6" />
            <ellipse cx="11.5" cy="9.5" rx="3.2" ry="2.4" fill="var(--accent)" opacity=".85" />
            <rect x="9.5" y="17.5" width="13" height="8" rx="4" fill="var(--snout)" />
            <circle cx="13.2" cy="21.5" r="1" fill="var(--accent)" />
            <circle cx="18.8" cy="21.5" r="1" fill="var(--accent)" />
            <circle cx="19.5" cy="12.5" r="1.3" fill="var(--text)" />
            <circle cx="12.5" cy="13.5" r="1.3" fill="var(--text)" />
          </svg>
          <span>
            <b>Moo</b>Farm
          </span>
        </Link>

        <nav className="mf-account" aria-label="Account">
          {getToken() ? (
            <Link className="mf-btn mf-primary" to="/dashboard">
              My farm
            </Link>
          ) : (
            <>
              <Link className="mf-btn" to={LOGIN_PATH}>
                Log in
              </Link>
              <Link className="mf-btn mf-primary" to={SIGNIN_PATH}>
                Sign in
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mf-main">
        <section className="mf-hero">
          <h1>Find a farm</h1>
          <p className="mf-lead mf-muted">
            Search a farm to see its address, who works there and how many cows it has.
          </p>

          <form className="mf-form" role="search" onSubmit={handleSubmit}>
            <label htmlFor="mf-q" className="mf-sr">
              Search a farm
            </label>
            <input
              id="mf-q"
              type="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Search a farm by name or town"
              autoComplete="off"
            />
            <button className="mf-btn mf-primary" type="submit">
              Search
            </button>
          </form>

          <p className="mf-status mf-muted" role="status">
            {status}
          </p>

          {farms && farms.length > 0 && !norm(input) && (
            <div className="mf-chips">
              <span className="mf-muted">Try:</span>
              {farms.slice(0, 6).map((f) => (
                <button key={f.farm_id} type="button" className="mf-chip" onClick={() => openFarm(f)}>
                  {f.name}
                </button>
              ))}
            </div>
          )}

          {showList && (
            <ul className="mf-results" aria-label="Search results">
              {matches.map((match) => (
                <li key={match.farm_id}>
                  <button type="button" className="mf-result" onClick={() => openFarm(match)}>
                    <span>{match.name}</span>
                    <span>{match.location}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {shownFarm && <FarmCard farm={shownFarm} />}
      </main>
    </div>
  );
}