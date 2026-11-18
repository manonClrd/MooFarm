// Dates are stored at midnight UTC, so they are shown in UTC to stay on the right day.
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Unknown";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// A calving starts at the beginning of the gestation (start_date); the calving date (end_date) is start_date + 275 days.
export const GESTATION_DAYS = 275;

// "2026-03-01" + 275 days -> ISO date
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date.slice(0, 10) + "T00:00:00Z") + days * 86_400_000).toISOString();
}

// the day the calf is (or was) born
export const calvingDate = (c: { start_date: string; end_date: string | null }) => c.end_date ?? c.start_date;
