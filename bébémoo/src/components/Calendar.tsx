import { Link } from "react-router-dom";
import type { Calving } from "../api";
import { calvingDate } from "../dateFormat";

const DAYS = 14; // two weeks, starting today
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Calendar of the next two weeks with the calvings expected each day.
export default function Calendar({ calvings }: { calvings: Calving[] }) {
  const now = new Date();
  const days = Array.from({ length: DAYS }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));

  // calvings grouped by calving date. Dates are stored at midnight UTC, so the date part is the day itself.
  const byDay = new Map<string, Calving[]>();
  for (const calving of calvings) {
    const key = calvingDate(calving).slice(0, 10);
    byDay.set(key, [...(byDay.get(key) ?? []), calving]);
  }

  const total = days.reduce((sum, d) => sum + (byDay.get(dayKey(d))?.length ?? 0), 0);
  const blanks = (days[0].getDay() + 6) % 7; // empty cells so the weekdays line up (Monday first)

  return (
    <section className="fd-calendar" aria-labelledby="fd-cal-title">
      <div className="fd-cal-head">
        <h2 id="fd-cal-title">Calvings in the next two weeks</h2>
        <p className="fd-muted">{total === 0 ? "Nothing expected." : `${total} expected.`}</p>
      </div>

      <div className="fd-weekdays" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <ol className="fd-grid">
        {Array.from({ length: blanks }, (_, i) => (
          <li key={`blank-${i}`} className="fd-blank" aria-hidden="true" />
        ))}

        {days.map((d, i) => {
          const items = byDay.get(dayKey(d)) ?? [];
          const showMonth = i === 0 || d.getDate() === 1;
          return (
            <li key={dayKey(d)} className={"fd-day" + (i === 0 ? " fd-today" : "") + (items.length ? " fd-has" : "")}>
              <div className="fd-date">
                <span className="fd-weekday">{d.toLocaleDateString("en-GB", { weekday: "short" })} </span>
                <b>{d.getDate()}</b>
                {showMonth && <span> {d.toLocaleDateString("en-GB", { month: "short" })}</span>}
                {i === 0 && <span className="fd-badge">Today</span>}
              </div>
              {items.map((c) => (
                <Link key={c.calving_id} to={`/calvings/${c.calving_id}`} className="fd-chip" title={`${c.cow.tag} - ${c.state}`}>
                  {c.cow.tag}
                </Link>
              ))}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
