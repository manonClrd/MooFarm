import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { getFarms, register, type Farm, type FarmChoice } from "../Auth";

const MIN_PASSWORD_LENGTH = 8; // same rule as the server

type Mode = "join" | "create";

export default function Signin() {
  const navigate = useNavigate();
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [mode, setMode] = useState<Mode>("join");
  const [farms, setFarms] = useState<Farm[] | null>(null); // null while loading
  const [farmId, setFarmId] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmLocation, setFarmLocation] = useState("");

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false); // the user joined a farm: waiting for its admin

  // the farms the user can join
  useEffect(() => {
    getFarms()
      .then(setFarms)
      .catch((err: Error) => {
        setFarms([]);
        setError(err.message);
      });
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }

    let farm: FarmChoice;
    if (mode === "join") {
      if (!farmId) {
        setError("Please choose the farm you belong to");
        return;
      }
      farm = { farm_id: Number(farmId) };
    } else {
      farm = { new_farm: { name: farmName.trim(), location: farmLocation.trim() } };
    }

    setBusy(true);
    setError("");
    try {
      const result = await register(firstname.trim(), lastname.trim(), username.trim(), password, farm);
      if (result === "pending") {
        setPending(true);
        setBusy(false);
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <AuthLayout>
        <div className="af-card">
          <h1>Request sent</h1>
          <p>
            Your account has been created. The admin of the farm must accept it before you can log in. Come back
            later and try to log in.
          </p>
          <Link to="/login" className="af-submit" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
            Go to the login page
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form className="af-card" onSubmit={handleSubmit}>
        <h1>Sign up</h1>

        <div className="af-row">
          <div>
            <label htmlFor="firstname">First name</label>
            <input
              id="firstname"
              value={firstname}
              onChange={(e) => setFirstname(e.target.value)}
              autoComplete="given-name"
              required
            />
          </div>
          <div>
            <label htmlFor="lastname">Last name</label>
            <input
              id="lastname"
              value={lastname}
              onChange={(e) => setLastname(e.target.value)}
              autoComplete="family-name"
              required
            />
          </div>
        </div>

        <label htmlFor="username">Username</label>
        <input
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          required
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
        <p className="af-hint">At least {MIN_PASSWORD_LENGTH} characters.</p>

        <fieldset className="af-farm">
          <legend>Your farm</legend>

          <div className="af-choices">
            <label className={"af-choice" + (mode === "join" ? " af-on" : "")}>
              <input type="radio" name="mode" checked={mode === "join"} onChange={() => setMode("join")} />
              <span>
                <b>Join a farm</b>
                <small>I work on an existing farm</small>
              </span>
            </label>
            <label className={"af-choice" + (mode === "create" ? " af-on" : "")}>
              <input type="radio" name="mode" checked={mode === "create"} onChange={() => setMode("create")} />
              <span>
                <b>Create my farm</b>
                <small>I become its admin</small>
              </span>
            </label>
          </div>

          {mode === "join" ? (
            <>
              <label htmlFor="farm">Farm</label>
              <select id="farm" value={farmId} onChange={(e) => setFarmId(e.target.value)} disabled={farms === null}>
                <option value="">{farms === null ? "Loading..." : "Choose a farm"}</option>
                {farms?.map((f) => (
                  <option key={f.farm_id} value={f.farm_id}>
                    {f.name} ({f.location})
                  </option>
                ))}
              </select>
              {farms !== null && farms.length === 0 && (
                <p className="af-hint">No farm available yet. Create yours instead.</p>
              )}
            </>
          ) : (
            <>
              <label htmlFor="farm-name">Farm name</label>
              <input id="farm-name" value={farmName} onChange={(e) => setFarmName(e.target.value)} required />
              <label htmlFor="farm-location">Address</label>
              <input id="farm-location" value={farmLocation} onChange={(e) => setFarmLocation(e.target.value)} required />
            </>
          )}
        </fieldset>

        {error && (
          <p className="af-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="af-submit" disabled={busy}>
          {busy ? "Please wait..." : "Create my account"}
        </button>

        <p className="af-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}