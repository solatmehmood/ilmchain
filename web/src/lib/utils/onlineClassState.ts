/** Scheduled / Live / Ended for a class starting at `startHM` ("HH:MM") on `date`. Compares whole minutes, so a class that runs past midnight stays Live. */
export function ocState(date: string, startHM: string, durMin: number, today: string, nowHM: string): "Scheduled" | "Live" | "Ended" {
  const at = (d: string, hm: string) => Date.parse(`${d}T00:00:00Z`) / 60000 + +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
  const start = at(date, startHM), now = at(today, nowHM);
  if (Number.isNaN(start)) return date > today ? "Scheduled" : "Ended";
  return now < start ? "Scheduled" : now < start + durMin ? "Live" : "Ended";
}
