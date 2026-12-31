const CAIRO_TZ = "Africa/Cairo";

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CAIRO_TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Offset of Cairo from UTC at the given instant, in milliseconds (it changes with DST). */
function cairoOffsetMs(instant: number): number {
  const p = Object.fromEntries(
    partsFormatter.formatToParts(new Date(instant)).map((x) => [x.type, x.value])
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** Current calendar month in Cairo, as `YYYY-MM`. */
export function getCairoMonth(date: Date = new Date()): string {
  const local = new Date(date.getTime() + cairoOffsetMs(date.getTime()));
  return local.toISOString().slice(0, 7);
}

function cairoMidnightEpoch(year: number, monthIndex: number, day: number): number {
  const localMidnight = Date.UTC(year, monthIndex, day);
  const guess = localMidnight - cairoOffsetMs(localMidnight);
  return Math.floor((localMidnight - cairoOffsetMs(guess)) / 1000);
}

/** Unix seconds of a Cairo month: `start` is included, `end` is excluded. */
export function cairoMonthRange(month: string): { start: number; end: number } {
  const [year, monthNumber] = month.split("-").map(Number);
  return {
    start: cairoMidnightEpoch(year, monthNumber - 1, 1),
    end: cairoMidnightEpoch(year, monthNumber, 1),
  };
}
