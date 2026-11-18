import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { deleteCalving, getCalving, type Calving } from "../api";
import { useMe } from "../useMe";
import { formatDate } from "../dateFormat";
import "../css/Cows.css";

function CowLink({ cow }: { cow: { cow_id: number; tag: string } | null }) {
  return cow ? <Link to={`/cows/${cow.cow_id}`}>{cow.tag}</Link> : <span className="fd-muted">Not recorded</span>;
}

// The page of one calving: mother, bull, calf, dates and state.
export default function CalvingDetail() {
  const loggedIn = getToken() !== null;
  const { id } = useParams();
  const { me } = useMe();
  const navigate = useNavigate();
  const calvingId = Number(id);

  const [calving, setCalving] = useState<Calving | null>(null);
  const [failure, setFailure] = useState<{ id: number; message: string } | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!loggedIn || !Number.isInteger(calvingId)) return;
    let cancelled = false;
    getCalving(calvingId)
      .then((c) => {
        if (!cancelled) setCalving(c);
      })
      .catch((err: Error) => {
        if (!cancelled) setFailure({ id: calvingId, message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [loggedIn, calvingId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const shown = calving && calving.calving_id === calvingId ? calving : null; // ignore the previous one while loading
  const error = !Number.isInteger(calvingId) ? "Invalid calving" : failure && failure.id === calvingId ? failure.message : "";

  const handleDelete = async () => {
    if (!shown || !window.confirm("Delete this calving? This cannot be undone.")) return;
    try {
      await deleteCalving(calvingId);
      navigate("/calvings");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <Link className="fd-back" to="/calvings">
          ← All calvings
        </Link>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {!error && !shown && <p className="fd-muted">Loading...</p>}

        {shown && (
          <article className="fd-sheet">
            <div className="fd-sheet-head">
              <h1>Calving of {shown.cow.tag}</h1>
              <span className="fd-pill">{shown.state}</span>
              {me && me.role !== "visitor" && (
                <div className="fd-sheet-actions">
                  <Link className="fd-btn" to={`/calvings/${calvingId}/edit`}>
                    Edit
                  </Link>
                  <button type="button" className="fd-btn fd-danger" onClick={handleDelete}>
                    Delete
                  </button>
                </div>
              )}
            </div>

            {actionError && (
              <p className="fd-error" role="alert">
                {actionError}
              </p>
            )}

            <dl className="fd-facts">
              <div>
                <dt>Mother (cow)</dt>
                <dd>
                  <CowLink cow={shown.cow} />
                </dd>
              </div>
              <div>
                <dt>Bull (father)</dt>
                <dd>
                  <CowLink cow={shown.bull} />
                </dd>
              </div>
              <div>
                <dt>Calf</dt>
                <dd>
                  <CowLink cow={shown.calf} />
                </dd>
              </div>
              {shown.calf && (
                <>
                  <div>
                    <dt>Calf sex</dt>
                    <dd>{shown.calf.sex === "F" ? "Female" : shown.calf.sex === "M" ? "Male" : (shown.calf.sex ?? "Unknown")}</dd>
                  </div>
                  <div>
                    <dt>Calf birth date</dt>
                    <dd>{formatDate(shown.calf.birth_date)}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>Gestation start</dt>
                <dd>{formatDate(shown.start_date)}</dd>
              </div>
              <div>
                <dt>Calving date</dt>
                <dd>{shown.end_date ? formatDate(shown.end_date) : <span className="fd-muted">Not set</span>}</dd>
              </div>
              <div>
                <dt>State</dt>
                <dd>{shown.state}</dd>
              </div>
            </dl>
          </article>
        )}
      </main>
    </div>
  );
}
