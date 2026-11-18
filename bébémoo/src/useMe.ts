import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMe, SessionExpired, type Me } from "./api";

// The logged-in user, loaded once. An expired session sends the user back to the login page.
export function useMe() {
  const navigate = useNavigate();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getMe()
      .then((user) => {
        if (!cancelled) setMe(user);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        if (err instanceof SessionExpired) navigate("/login", { replace: true });
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return { me, error };
}