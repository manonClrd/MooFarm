import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getRole, logout } from "../Auth";
import "../css/Dashboard.css";

// Top bar of the logged-in pages: brand, farm name, a drop-down menu and the log out button.
export default function FarmHeader({ farmName }: { farmName?: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // close the menu on a click outside or on Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header className="fd-top">
      <Link className="fd-brand" to="/dashboard">
        <b>Moo</b>Farm
      </Link>
      {farmName && <span className="fd-farm">{farmName}</span>}

      <div className="fd-actions">
        <div className="fd-menu" ref={menuRef}>
          <button
            type="button"
            className="fd-btn"
            aria-haspopup="true"
            aria-expanded={open}
            aria-controls="fd-menu-list"
            onClick={() => setOpen(!open)}
          >
            Menu <span aria-hidden="true">▾</span>
          </button>
          {open && (
            <ul id="fd-menu-list" className="fd-menu-list">
              <li>
                <Link to="/cows" onClick={() => setOpen(false)}>
                  Cows
                </Link>
              </li>
              <li>
                <Link to="/calvings" onClick={() => setOpen(false)}>
                  Calvings
                </Link>
              </li>
              <li>
                <Link to="/activity" onClick={() => setOpen(false)}>
                  Farm activity
                </Link>
              </li>
              {getRole() === "admin" && (
                <li>
                  <Link to="/team" onClick={() => setOpen(false)}>
                    Team
                  </Link>
                </li>
              )}
            </ul>
          )}
        </div>

        <button type="button" className="fd-btn fd-primary" onClick={handleLogout}>
          Log out
        </button>
      </div>
    </header>
  );
}
