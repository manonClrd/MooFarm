import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { getFarmCalvings, getFarmCows, type Cow } from "../api";
import { useMe } from "../useMe";
import { formatDate } from "../dateFormat";
import "../css/Cow.css";

// List of the cows of the farm of the user. Each cow opens its page.
const FILTERS = [
  { value: "all", label: "All cows" },
  { value: "on_farm", label: "On the farm" },
  { value: "sold", label: "Sold" },
  { value: "pregnant", label: "Pregnant" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

export default function Cows() {
  const loggedIn = getToken() !== null;
  const { me, error: meError } = useMe();
  const [cows, setCows] = useState<Cow[] | null>(null);
  const [cowsError, setCowsError] = useState("");
  const [pregnantIds, setPregnantIds] = useState<Set<number>>(new Set()); // cows with a calving in state "pregnant"
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const farmId = me?.farm_id ?? null;
  useEffect(() => {
    if (farmId === null) return;
    let cancelled = false;
    Promise.all([getFarmCows(farmId), getFarmCalvings(farmId)])
      .then(([list, calvings]) => {
        if (cancelled) return;
        setCows([...list].sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true })));
        setPregnantIds(new Set(calvings.filter((c) => c.state === "pregnant").map((c) => c.cow.cow_id)));
      })
      .catch((err: Error) => {
        if (!cancelled) setCowsError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const error = meError || cowsError;
  const isSold = (cow: Cow) => cow.status === "sold";
  const isPregnant = (cow: Cow) => !isSold(cow) && pregnantIds.has(cow.cow_id); // a sold cow is no longer counted as pregnant on the farm
  const matchesFilter = (cow: Cow) =>
    filter === "all" || (filter === "sold" ? isSold(cow) : filter === "on_farm" ? !isSold(cow) : isPregnant(cow));
  const query = search.trim().toLowerCase();
  const shown = cows?.filter((c) => matchesFilter(c) && c.tag.toLowerCase().includes(query)) ?? [];

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <div className="fd-titlebar">
          <div className="fd-hello">
            <h1>Cows</h1>
            <p className="fd-muted">{cows ? `${cows.length} in ${me?.farm?.name ?? "your farm"}` : " "}</p>
          </div>
          {me && me.farm && me.role !== "visitor" && (
            <Link className="fd-btn fd-primary" to="/cows/new">
              Add a cow
            </Link>
          )}
        </div>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {me && !me.farm && <p className="fd-muted">Your account is not linked to a farm yet.</p>}
        {!error && !cows && me?.farm && <p className="fd-muted">Loading cows...</p>}

        {cows && (
          <>
            <label htmlFor="fd-search" className="fd-sr">
              Search by ear tag
            </label>
            <div className="fd-filters">
              <input
                id="fd-search"
                className="fd-search"
                type="search"
                placeholder="Search by ear tag"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />
              <label htmlFor="fd-filter" className="fd-sr">
                Show
              </label>
              <select id="fd-filter" className="fd-select" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
                {FILTERS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {shown.length === 0 ? (
              <p className="fd-muted">{cows.length === 0 ? "No cows in this farm yet." : "No cow matches."}</p>
            ) : (
              <ul className="fd-list">
                {shown.map((cow) => (
                  <li key={cow.cow_id}>
                    <Link className="fd-row" to={`/cows/${cow.cow_id}`}>
                      <span className="fd-row-tag">{cow.tag}</span>
                      <span className="fd-pill">{cow.sex === "F" ? "Female" : cow.sex === "M" ? "Male" : cow.sex}</span>
                      {isSold(cow) && <span className="fd-pill fd-pill-sold">Sold</span>}
                      {isPregnant(cow) && <span className="fd-pill fd-pill-pregnant">Pregnant</span>}
                      <span className="fd-muted fd-row-born">Born {formatDate(cow.birth_date)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
