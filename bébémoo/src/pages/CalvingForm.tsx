import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { createCalving, getCalving, getFarmCows, updateCalving, type Cow } from "../api";
import { useMe } from "../useMe";
import { addDays, formatDate, GESTATION_DAYS } from "../dateFormat";
import "../css/Cows.css";

const STATES = ["pregnant", "done", "aborted"]; // change this list if you use other states

// Add a calving (/calvings/new) or modify one (/calvings/:id/edit).
export default function CalvingForm() {
  const loggedIn = getToken() !== null;
  const navigate = useNavigate();
  const { id } = useParams();
  const editing = id !== undefined;
  const calvingId = Number(id);
  const { me, error: meError } = useMe();

  const [farmCows, setFarmCows] = useState<Cow[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [cowId, setCowId] = useState("");
  const [bullId, setBullId] = useState("");
  const [calfId, setCalfId] = useState("");
  const [start, setStart] = useState("");
  const [state, setState] = useState("pregnant");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const farmId = me?.farm_id ?? null;
  useEffect(() => {
    if (!loggedIn || farmId === null) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await getFarmCows(farmId);
        if (editing) {
          const c = await getCalving(calvingId);
          if (cancelled) return;
          setCowId(String(c.cow.cow_id));
          setBullId(c.bull ? String(c.bull.cow_id) : "");
          setCalfId(c.calf ? String(c.calf.cow_id) : "");
          setStart(c.start_date.slice(0, 10));
          setState(c.state);
        }
        if (!cancelled) setFarmCows(list);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Something went wrong");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn, farmId, editing, calvingId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const sorted = [...(farmCows ?? [])].sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true }));
  const females = sorted.filter((c) => c.sex === "F");
  const males = sorted.filter((c) => c.sex === "M");
  const states = STATES.includes(state) ? STATES : [...STATES, state];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = {
      cow_id: Number(cowId),
      bull_id: bullId ? Number(bullId) : null,
      calf_id: calfId ? Number(calfId) : null,
      start_date: start,
      state,
    };
    try {
      const calving = editing ? await updateCalving(calvingId, data) : await createCalving(data);
      navigate(`/calvings/${calving.calving_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  const fail = meError || loadError;
  const ready = farmCows !== null;
  const back = editing ? `/calvings/${calvingId}` : "/calvings";

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <Link className="fd-back" to={back}>
          ← Back
        </Link>

        {fail && (
          <p className="fd-error" role="alert">
            {fail}
          </p>
        )}
        {me && !me.farm && <p className="fd-muted">Your account is not linked to a farm yet.</p>}
        {!fail && !ready && me?.farm && <p className="fd-muted">Loading...</p>}

        {ready && (
          <form className="fd-sheet fd-form" onSubmit={handleSubmit}>
            <h1>{editing ? "Edit calving" : "Add a calving"}</h1>

            <label htmlFor="cow">Mother (cow)</label>
            <select id="cow" value={cowId} onChange={(e) => setCowId(e.target.value)} required>
              <option value="">Choose a cow</option>
              {females.map((c) => (
                <option key={c.cow_id} value={c.cow_id}>
                  {c.tag}
                </option>
              ))}
            </select>

            <label htmlFor="bull">Bull (optional)</label>
            <select id="bull" value={bullId} onChange={(e) => setBullId(e.target.value)}>
              <option value="">Not recorded</option>
              {males.map((c) => (
                <option key={c.cow_id} value={c.cow_id}>
                  {c.tag}
                </option>
              ))}
            </select>

            <label htmlFor="calf">Calf (optional, once it is born and registered)</label>
            <select id="calf" value={calfId} onChange={(e) => setCalfId(e.target.value)}>
              <option value="">Not recorded</option>
              {sorted.map((c) => (
                <option key={c.cow_id} value={c.cow_id}>
                  {c.tag}
                </option>
              ))}
            </select>

            <div className="fd-form-row">
              <div>
                <label htmlFor="start">Gestation start</label>
                <input id="start" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="state">State</label>
                <select id="state" value={state} onChange={(e) => setState(e.target.value)}>
                  {states.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="fd-calc">
              Calving date: <b>{start ? formatDate(addDays(start, GESTATION_DAYS)) : "-"}</b>
              <span className="fd-muted"> (gestation start + {GESTATION_DAYS} days, computed by the server)</span>
            </p>

            {error && (
              <p className="fd-error" role="alert">
                {error}
              </p>
            )}

            <div className="fd-form-actions">
              <button type="submit" className="fd-btn fd-primary" disabled={busy}>
                {busy ? "Saving..." : editing ? "Save changes" : "Add the calving"}
              </button>
              <Link className="fd-btn" to={back}>
                Cancel
              </Link>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
