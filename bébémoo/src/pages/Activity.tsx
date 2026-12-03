import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { getFarmCalvings, getFarmCows, type Calving, type Cow } from "../api";
import { calvingDate } from "../dateFormat";
import { useMe } from "../useMe";
import "../css/Dashboard.css";
import "../css/Cow.css";
import "../css/Activity.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// a calving is "pregnant" (in progress), "done" (success) or "aborted" (failed)
type Counts = { done: number; aborted: number; pregnant: number };
const empty = (): Counts => ({ done: 0, aborted: 0, pregnant: 0 });
const add = (c: Counts, state: string) => {
  if (state === "done") c.done++;
  else if (state === "aborted") c.aborted++;
  else c.pregnant++; // "pregnant" and any other state still counts as in progress
};

// Dates are stored at midnight UTC: year and month are read in UTC to stay on the right day.
const yearOf = (c: Calving) => new Date(calvingDate(c)).getUTCFullYear();
const monthOf = (c: Calving) => new Date(calvingDate(c)).getUTCMonth();

function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className={"fd-stat" + (tone ? ` fd-stat-${tone}` : "")}>
      <span className="fd-stat-label">{label}</span>
      <b className="fd-stat-value">{value}</b>
      {hint && <span className="fd-stat-hint">{hint}</span>}
    </div>
  );
}

// Everything that happened on the farm: calvings (successful / failed / in progress), calves, herd, cows sold.
export default function Activity() {
  const loggedIn = getToken() !== null;
  const { me, error: meError } = useMe();
  const [calvings, setCalvings] = useState<Calving[] | null>(null);
  const [cows, setCows] = useState<Cow[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [year, setYear] = useState<"all" | number>("all");

  const farmId = me?.farm_id ?? null;
  useEffect(() => {
    if (farmId === null) return;
    let cancelled = false;
    Promise.all([getFarmCalvings(farmId), getFarmCows(farmId)])
      .then(([c, w]) => {
        if (cancelled) return;
        setCalvings(c);
        setCows(w);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId]);

  const years = useMemo(() => {
    const set = new Set((calvings ?? []).map(yearOf));
    set.add(new Date().getFullYear());
    return [...set].sort((a, b) => b - a);
  }, [calvings]);

  const stats = useMemo(() => {
    if (!calvings || !cows) return null;
    const inPeriod = calvings.filter((c) => year === "all" || yearOf(c) === year);

    const totals = empty();
    let males = 0;
    let females = 0;
    for (const c of inPeriod) {
      add(totals, c.state);
      if (c.state === "done" && c.calf) {
        if (c.calf.sex === "M") males++;
        else if (c.calf.sex === "F") females++;
      }
    }
    const finished = totals.done + totals.aborted;
    const successRate = finished === 0 ? null : Math.round((totals.done / finished) * 100);

    // bars: the 12 months of the chosen year, or one bar per year for "all time"
    const buckets: { label: string; counts: Counts }[] =
      year === "all"
        ? [...new Set(calvings.map(yearOf))].sort().map((y) => ({ label: String(y), counts: empty() }))
        : MONTHS.map((m) => ({ label: m, counts: empty() }));
    for (const c of inPeriod) {
      const bucket = year === "all" ? buckets.find((b) => b.label === String(yearOf(c))) : buckets[monthOf(c)];
      if (bucket) add(bucket.counts, c.state);
    }

    // the herd today (not filtered by year: the server does not keep the date a cow was sold)
    const onFarm = cows.filter((c) => c.status !== "sold");
    const sold = cows.length - onFarm.length;
    const bornInPeriod = cows.filter((c) => c.birth_date && (year === "all" || new Date(c.birth_date).getUTCFullYear() === year)).length;

    return {
      total: inPeriod.length,
      totals,
      successRate,
      males,
      females,
      buckets,
      maxBar: Math.max(1, ...buckets.map((b) => b.counts.done + b.counts.aborted + b.counts.pregnant)),
      herd: {
        onFarm: onFarm.length,
        sold,
        females: onFarm.filter((c) => c.sex === "F").length,
        males: onFarm.filter((c) => c.sex === "M").length,
        bornInPeriod,
      },
    };
  }, [calvings, cows, year]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const error = meError || loadError;
  const period = year === "all" ? "all" : String(year);

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <div className="fd-hello fd-activity-head">
          <div>
            <h1>Farm activity</h1>
            <p className="fd-muted">Calvings, calves and cows of {me?.farm?.name ?? "your farm"}</p>
          </div>
          <div>
            <label htmlFor="fd-year" className="fd-sr">
              Period
            </label>
            <select
              id="fd-year"
              className="fd-select"
              value={String(year)}
              onChange={(e) => setYear(e.target.value === "all" ? "all" : Number(e.target.value))}
            >
              <option value="all">All</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {me && me.farm_id === null && <p className="fd-muted">Your account is not linked to a farm yet.</p>}
        {!error && me?.farm_id != null && !stats && <p className="fd-muted">Loading...</p>}

        {stats && (
          <>
            <section aria-labelledby="fd-act-calvings">
              <h2 id="fd-act-calvings" className="fd-act-title">
                Calvings, {period}
              </h2>
              <div className="fd-stats">
                <Stat label="Total" value={stats.total} />
                <Stat label="Successful" value={stats.totals.done} tone="good" />
                <Stat label="Failed" value={stats.totals.aborted} tone="bad" />
                <Stat label="In progress" value={stats.totals.pregnant} />
                <Stat
                  label="Success rate"
                  value={stats.successRate === null ? "-" : `${stats.successRate}%`}
                  hint="done / (done + aborted)"
                />
                <Stat
                  label="Calves born"
                  value={stats.males + stats.females}
                  hint={`${stats.females} female, ${stats.males} male`}
                />
              </div>
            </section>

            <section aria-labelledby="fd-act-chart" className="fd-act-card">
              <h2 id="fd-act-chart" className="fd-act-title">
                {year === "all" ? "Calvings per year" : `Calvings per month in ${year}`}
              </h2>
              {stats.total === 0 ? (
                <p className="fd-muted">No calving in this period.</p>
              ) : (
                <>
                  <div className="fd-bars" role="img" aria-label={`Calvings per ${year === "all" ? "year" : "month"}`}>
                    {stats.buckets.map((b) => {
                      const sum = b.counts.done + b.counts.aborted + b.counts.pregnant;
                      return (
                        <div key={b.label} className="fd-bar-col" title={`${b.label}: ${b.counts.done} successful, ${b.counts.aborted} failed, ${b.counts.pregnant} in progress`}>
                          <span className="fd-bar-total">{sum || ""}</span>
                          <div className="fd-bar" style={{ height: `${(sum / stats.maxBar) * 100}%` }}>
                            <span className="fd-seg fd-seg-pregnant" style={{ flexGrow: b.counts.pregnant }} />
                            <span className="fd-seg fd-seg-aborted" style={{ flexGrow: b.counts.aborted }} />
                            <span className="fd-seg fd-seg-done" style={{ flexGrow: b.counts.done }} />
                          </div>
                          <span className="fd-bar-label">{b.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <ul className="fd-legend">
                    <li><span className="fd-dot fd-seg-done" /> Successful</li>
                    <li><span className="fd-dot fd-seg-aborted" /> Failed</li>
                    <li><span className="fd-dot fd-seg-pregnant" /> In progress</li>
                  </ul>
                </>
              )}
            </section>

            <section aria-labelledby="fd-act-herd">
              <h2 id="fd-act-herd" className="fd-act-title">
                Herd
              </h2>
              <div className="fd-stats">
                <Stat label="On the farm" value={stats.herd.onFarm} hint={`${stats.herd.females} female, ${stats.herd.males} male`} />
                <Stat label="Sold / left the farm" value={stats.herd.sold} hint="all time" />
                <Stat label="Cows ever registered" value={stats.herd.onFarm + stats.herd.sold} />
                <Stat label={`Born, ${period}`} value={stats.herd.bornInPeriod} hint="by birth date" />
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
