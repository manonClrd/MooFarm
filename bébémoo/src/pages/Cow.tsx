import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { getFarmCows, type Cow } from "../api";
import { useMe } from "../useMe";
import { formatDate } from "../dateFormat";
import "../css/Cows.css";

// List of the cows of the farm of the user. Each cow opens its page.
export default function Cows() {
  const loggedIn = getToken() !== null;
  const { me, error: meError } = useMe();
  const [cows, setCows] = useState<Cow[] | null>(null);
  const [cowsError, setCowsError] = useState("");
  const [search, setSearch] = useState("");

  const farmId = me?.farm_id ?? null;
  useEffect(() => {
    if (farmId === null) return;
    let cancelled = false;
    getFarmCows(farmId)
      .then((list) => {
        if (!cancelled) setCows([...list].sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true })));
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
  const shown = cows?.filter((c) => c.tag.toLowerCase().includes(search.trim().toLowerCase())) ?? [];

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
            <input
              id="fd-search"
              className="fd-search"
              type="search"
              placeholder="Search by ear tag"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
            />

            {shown.length === 0 ? (
              <p className="fd-muted">{cows.length === 0 ? "No cows in this farm yet." : "No cow matches this tag."}</p>
            ) : (
              <ul className="fd-list">
                {shown.map((cow) => (
                  <li key={cow.cow_id}>
                    <Link className="fd-row" to={`/cows/${cow.cow_id}`}>
                      <span className="fd-row-tag">{cow.tag}</span>
                      <span className="fd-pill">{cow.sex === "F" ? "Female" : cow.sex === "M" ? "Male" : cow.sex}</span>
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
