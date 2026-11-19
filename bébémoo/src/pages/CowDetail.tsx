import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { COW_STATUS_LABEL, deleteCow, getCow, getCowCalvings, type Calving, type Cow } from "../api";
import { useMe } from "../useMe";
import { calvingDate, formatDate } from "../dateFormat";
import "../css/Cow.css";

type Details = { cow: Cow; mother: Cow | null; father: Cow | null; calvings: Calving[] };

// a parent that cannot be loaded (deleted, ...) is simply shown as unknown
const loadParent = (id: number | null) => (id === null ? Promise.resolve(null) : getCow(id).catch(() => null));

function CowLink({ cow }: { cow: { cow_id: number; tag: string } | null }) {
  return cow ? <Link to={`/cows/${cow.cow_id}`}>{cow.tag}</Link> : <span className="fd-muted">Unknown</span>;
}

// The page of one cow. /cows/5 shows the sheet, /cows/5/calvings shows the sheet and the list of its calvings.
export default function CowDetail() {
  const loggedIn = getToken() !== null;
  const { id } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { me } = useMe();
  const cowId = Number(id);

  const [details, setDetails] = useState<Details | null>(null);
  const [failure, setFailure] = useState<{ id: number; message: string } | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!loggedIn || !Number.isInteger(cowId)) return;
    let cancelled = false;
    getCow(cowId)
      .then(async (cow) => {
        const [mother, father, calvings] = await Promise.all([
          loadParent(cow.mother_id),
          loadParent(cow.father_id),
          getCowCalvings(cowId),
        ]);
        if (!cancelled) setDetails({ cow, mother, father, calvings });
      })
      .catch((err: Error) => {
        if (!cancelled) setFailure({ id: cowId, message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [loggedIn, cowId]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const shown = details && details.cow.cow_id === cowId ? details : null; // ignore the previous cow while loading
  const error = !Number.isInteger(cowId) ? "Invalid cow" : failure && failure.id === cowId ? failure.message : "";
  const calvingsOpen = pathname.endsWith("/calvings");

  const handleDelete = async () => {
    if (!shown || !window.confirm(`Delete the cow ${shown.cow.tag}? This cannot be undone.`)) return;
    try {
      await deleteCow(cowId);
      navigate("/cows");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <Link className="fd-back" to="/cows">
          ← All cows
        </Link>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {!error && !shown && <p className="fd-muted">Loading...</p>}

        {shown && (
          <>
            <article className="fd-sheet">
              <div className="fd-sheet-head">
                <h1>{shown.cow.tag}</h1>
                <span className="fd-pill">
                  {shown.cow.sex === "F" ? "Female" : shown.cow.sex === "M" ? "Male" : shown.cow.sex}
                </span>
                {shown.cow.status === "sold" && <span className="fd-pill fd-pill-sold">Sold</span>}
                {shown.cow.status !== "sold" && shown.calvings.some((c) => c.state === "pregnant") && (
                  <span className="fd-pill fd-pill-pregnant">Pregnant</span>
                )}
                {me && me.role !== "visitor" && (
                  <div className="fd-sheet-actions">
                    <Link className="fd-btn" to={`/cows/${cowId}/edit`}>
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
                  <dt>Ear tag</dt>
                  <dd>{shown.cow.tag}</dd>
                </div>
                <div>
                  <dt>Birth date</dt>
                  <dd>{formatDate(shown.cow.birth_date)}</dd>
                </div>
                <div>
                  <dt>Mother</dt>
                  <dd>{shown.cow.mother_id === null ? <span className="fd-muted">Not recorded</span> : <CowLink cow={shown.mother} />}</dd>
                </div>
                <div>
                  <dt>Father</dt>
                  <dd>{shown.cow.father_id === null ? <span className="fd-muted">Not recorded</span> : <CowLink cow={shown.father} />}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{COW_STATUS_LABEL[shown.cow.status] ?? "On the farm"}</dd>
                </div>
                <div>
                  <dt>Calvings</dt>
                  <dd>
                    {shown.calvings.length === 0 ? (
                      "0"
                    ) : (
                      <Link
                        className="fd-count"
                        to={calvingsOpen ? `/cows/${cowId}` : `/cows/${cowId}/calvings`}
                        title={calvingsOpen ? "Hide the calvings" : "Show the calvings"}
                      >
                        {shown.calvings.length}
                      </Link>
                    )}
                  </dd>
                </div>
              </dl>
            </article>

            {calvingsOpen && shown.calvings.length > 0 && (
              <section className="fd-sheet fd-calvings" aria-labelledby="fd-cv-title">
                <h2 id="fd-cv-title">Calvings of {shown.cow.tag}</h2>
                <div className="fd-table-wrap">
                  <table className="fd-table">
                    <thead>
                      <tr>
                        <th>Calving date</th>
                        <th>State</th>
                        <th>Bull</th>
                        <th>Calf</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.calvings.map((c) => (
                        <tr key={c.calving_id}>
                          <td>
                            <Link to={`/calvings/${c.calving_id}`}>{formatDate(calvingDate(c))}</Link>
                          </td>
                          <td>{c.state}</td>
                          <td>{c.bull ? <CowLink cow={c.bull} /> : <span className="fd-muted">-</span>}</td>
                          <td>{c.calf ? <CowLink cow={c.calf} /> : <span className="fd-muted">-</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
