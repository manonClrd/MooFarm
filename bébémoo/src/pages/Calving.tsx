import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { getFarmCalvings, type Calving } from "../api";
import { useMe } from "../useMe";
import { calvingDate, formatDate } from "../dateFormat";
import "../css/Cows.css";

// List of the calvings of the farm of the user. Each calving opens its page.
export default function Calvings() {
  const loggedIn = getToken() !== null;
  const { me, error: meError } = useMe();
  const [calvings, setCalvings] = useState<Calving[] | null>(null);
  const [calvingsError, setCalvingsError] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");

  const farmId = me?.farm_id ?? null;
  useEffect(() => {
    if (farmId === null) return;
    let cancelled = false;
    getFarmCalvings(farmId)
      .then((list) => {
        // most recent first
        if (!cancelled) setCalvings([...list].sort((a, b) => calvingDate(b).localeCompare(calvingDate(a))));
      })
      .catch((err: Error) => {
        if (!cancelled) setCalvingsError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const error = meError || calvingsError;
  const states = calvings ? [...new Set(calvings.map((c) => c.state))].sort() : [];
  const query = search.trim().toLowerCase();
  const shown = calvings?.filter((c) => (!state || c.state === state) && c.cow.tag.toLowerCase().includes(query)) ?? [];

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <div className="fd-titlebar">
          <div className="fd-hello">
            <h1>Calvings</h1>
            <p className="fd-muted">{calvings ? `${calvings.length} in ${me?.farm?.name ?? "your farm"}` : " "}</p>
          </div>
          {me && me.farm && me.role !== "visitor" && (
            <Link className="fd-btn fd-primary" to="/calvings/new">
              Add a calving
            </Link>
          )}
        </div>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {me && !me.farm && <p className="fd-muted">Your account is not linked to a farm yet.</p>}
        {!error && !calvings && me?.farm && <p className="fd-muted">Loading calvings...</p>}

        {calvings && (
          <>
            <div className="fd-filters">
              <label htmlFor="fd-search" className="fd-sr">
                Search by mother's ear tag
              </label>
              <input
                id="fd-search"
                className="fd-search"
                type="search"
                placeholder="Search by mother's ear tag"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />
              <label htmlFor="fd-state" className="fd-sr">
                Filter by state
              </label>
              <select id="fd-state" className="fd-select" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">All states</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {shown.length === 0 ? (
              <p className="fd-muted">{calvings.length === 0 ? "No calvings in this farm yet." : "No calving matches."}</p>
            ) : (
              <ul className="fd-list">
                {shown.map((c) => (
                  <li key={c.calving_id}>
                    <Link className="fd-row" to={`/calvings/${c.calving_id}`}>
                      <span className="fd-row-tag">{c.cow.tag}</span>
                      <span className="fd-pill">{c.state}</span>
                      <span className="fd-muted fd-row-born">{formatDate(calvingDate(c))}</span>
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
