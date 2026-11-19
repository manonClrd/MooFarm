import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { COW_STATUS_LABEL, createCow, getCow, getFarmCows, updateCow, type Cow } from "../api";
import { useMe } from "../useMe";
import "../css/Cow.css";

// Add a cow (/cows/new) or modify one (/cows/:id/edit).
export default function CowForm() {
  const loggedIn = getToken() !== null;
  const navigate = useNavigate();
  const { id } = useParams();
  const editing = id !== undefined;
  const cowId = Number(id);
  const { me, error: meError } = useMe();

  const [farmCows, setFarmCows] = useState<Cow[] | null>(null); // for the mother / father lists
  const [loadError, setLoadError] = useState("");
  const [tag, setTag] = useState("");
  const [sex, setSex] = useState("F");
  const [birth, setBirth] = useState("");
  const [status, setStatus] = useState("on_farm");
  const [motherId, setMotherId] = useState("");
  const [fatherId, setFatherId] = useState("");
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
          const cow = await getCow(cowId);
          if (cancelled) return;
          setTag(cow.tag);
          setSex(cow.sex);
          setBirth(cow.birth_date ? cow.birth_date.slice(0, 10) : "");
          setStatus(cow.status ?? "on_farm");
          setMotherId(cow.mother_id === null ? "" : String(cow.mother_id));
          setFatherId(cow.father_id === null ? "" : String(cow.father_id));
        }
        if (!cancelled) setFarmCows(list);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Something went wrong");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn, farmId, editing, cowId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const sorted = (farmCows ?? []).filter((c) => c.cow_id !== cowId).sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true }));
  const mothers = sorted.filter((c) => c.sex === "F");
  const fathers = sorted.filter((c) => c.sex === "M");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (farmId === null) return;
    setBusy(true);
    setError("");
    const data = {
      farm_id: farmId,
      tag: tag.trim(),
      sex,
      birth_date: birth,
      status,
      mother_id: motherId ? Number(motherId) : null,
      father_id: fatherId ? Number(fatherId) : null,
    };
    try {
      const cow = editing ? await updateCow(cowId, data) : await createCow(data);
      navigate(`/cows/${cow.cow_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  const fail = meError || loadError;
  const ready = farmCows !== null;

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <Link className="fd-back" to={editing ? `/cows/${cowId}` : "/cows"}>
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
            <h1>{editing ? "Edit cow" : "Add a cow"}</h1>

            <label htmlFor="tag">Ear tag</label>
            <input id="tag" value={tag} onChange={(e) => setTag(e.target.value)} required />

            <div className="fd-form-row">
              <div>
                <label htmlFor="sex">Sex</label>
                <select id="sex" value={sex} onChange={(e) => setSex(e.target.value)}>
                  <option value="F">Female</option>
                  <option value="M">Male</option>
                </select>
              </div>
              <div>
                <label htmlFor="birth">Birth date</label>
                <input id="birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} required />
              </div>
            </div>

            <label htmlFor="status">Status</label>
            <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(COW_STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <label htmlFor="mother">Mother (optional)</label>
            <select id="mother" value={motherId} onChange={(e) => setMotherId(e.target.value)}>
              <option value="">Not recorded</option>
              {motherId && !mothers.some((c) => String(c.cow_id) === motherId) && <option value={motherId}>#{motherId} (other farm)</option>}
              {mothers.map((c) => (
                <option key={c.cow_id} value={c.cow_id}>
                  {c.tag}
                </option>
              ))}
            </select>

            <label htmlFor="father">Father (optional)</label>
            <select id="father" value={fatherId} onChange={(e) => setFatherId(e.target.value)}>
              <option value="">Not recorded</option>
              {fatherId && !fathers.some((c) => String(c.cow_id) === fatherId) && <option value={fatherId}>#{fatherId} (other farm)</option>}
              {fathers.map((c) => (
                <option key={c.cow_id} value={c.cow_id}>
                  {c.tag}
                </option>
              ))}
            </select>

            {error && (
              <p className="fd-error" role="alert">
                {error}
              </p>
            )}

            <div className="fd-form-actions">
              <button type="submit" className="fd-btn fd-primary" disabled={busy}>
                {busy ? "Saving..." : editing ? "Save changes" : "Add the cow"}
              </button>
              <Link className="fd-btn" to={editing ? `/cows/${cowId}` : "/cows"}>
                Cancel
              </Link>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
