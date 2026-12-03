import { useState } from "react";
import { Link } from "react-router-dom";
import type { Calving } from "../api";
import { calvingDate } from "../dateFormat";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Calendar of one month (the current one at first) with the calvings expected each day.
// The arrows above go to the previous / next month.
export default function Calendar({ calvings }: { calvings: Calving[] }) {
  const now = new Date();
  const todayKey = dayKey(now);

  // first day of the month shown
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const year = month.getFullYear();
  const monthIndex = month.getMonth();

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => new Date(year, monthIndex, i + 1));
  const blanks = (month.getDay() + 6) % 7; // empty cells so the weekdays line up (Monday first)
  const isCurrentMonth = year === now.getFullYear() && monthIndex === now.getMonth();

  // calvings grouped by calving date. Dates are stored at midnight UTC, so the date part is the day itself.
  const byDay = new Map<string, Calving[]>();
  for (const calving of calvings) {
    const key = calvingDate(calving).slice(0, 10);
    byDay.set(key, [...(byDay.get(key) ?? []), calving]);
  }

  const total = days.reduce((sum, d) => sum + (byDay.get(dayKey(d))?.length ?? 0), 0);
  const goToMonth = (shift: number) => setMonth(new Date(year, monthIndex + shift, 1));
  const title = month.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <section className="fd-calendar" aria-labelledby="fd-cal-title">
      <div className="fd-cal-nav">
        <button type="button" className="fd-cal-arrow" onClick={() => goToMonth(-1)} aria-label="Previous month">
          ‹
        </button>
        <h2 id="fd-cal-title" aria-live="polite">
          {title}
        </h2>
        <button type="button" className="fd-cal-arrow" onClick={() => goToMonth(1)} aria-label="Next month">
          ›
        </button>
      </div>

      <div className="fd-cal-head">
        <p className="fd-muted">{total === 0 ? "Nothing expected this month." : `${total} expected this month.`}</p>
        {!isCurrentMonth && (
          <button type="button" className="fd-cal-back" onClick={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))}>
            Back to this month
          </button>
        )}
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

        {days.map((d) => {
          const key = dayKey(d);
          const items = byDay.get(key) ?? [];
          return (
            <li key={key} className={"fd-day" + (key === todayKey ? " fd-today" : "") + (items.length ? " fd-has" : "")}>
              <div className="fd-date">
                <span className="fd-weekday">{d.toLocaleDateString("en-GB", { weekday: "short" })} </span>
                <b>{d.getDate()}</b>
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
