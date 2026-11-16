import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import Calendar from "../components/Calendar";
import { getToken } from "../Auth";
import { getFarmCalvings, getMe, SessionExpired, type Calving, type Me } from "../api";
import "../css/Dashboard.css";

// Page shown after the login: the farm of the user and the calvings of the next two weeks.
export default function Dashboard() {
  const navigate = useNavigate();
  const loggedIn = getToken() !== null;
  const [me, setMe] = useState<Me | null>(null);
  const [calvings, setCalvings] = useState<Calving[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const user = await getMe();
        if (cancelled) return;
        setMe(user);
        if (user.farm_id !== null) {
          const list = await getFarmCalvings(user.farm_id);
          if (!cancelled) setCalvings(list);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof SessionExpired) navigate("/login", { replace: true });
        else setError(err instanceof Error ? err.message : "Something went wrong");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn, navigate]);

  // not logged in: go to the login page
  if (!loggedIn) return <Navigate to="/login" replace />;

  const farm = me?.farm ?? null;

  return (
    <div className="fd">
      <FarmHeader farmName={farm?.name} />

      <main className="fd-main">
        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}

        {!error && !me && <p className="fd-muted">Loading your farm...</p>}

        {me && !farm && (
          <p className="fd-muted">Your account is not linked to a farm yet.</p>
        )}

        {me && farm && (
          <>
            <div className="fd-hello">
              <h1>{farm.name}</h1>
              <p className="fd-muted">
                {farm.location} · Signed in as {me.firstname} {me.lastname}
              </p>
            </div>

            {calvings ? <Calendar calvings={calvings} /> : !error && <p className="fd-muted">Loading calvings...</p>}
          </>
        )}
      </main>
    </div>
  );
}