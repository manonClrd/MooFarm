import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import "../css/Auth.css";

// Shared frame of the Login and Sign up pages: brand on top, a card in the middle.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="af">
      <header className="af-top">
        <Link className="af-brand" to="/">
          <b>Moo</b>Farm
        </Link>
      </header>
      <main className="af-main">{children}</main>
    </div>
  );
}