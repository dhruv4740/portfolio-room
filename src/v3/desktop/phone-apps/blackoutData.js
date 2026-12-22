// Sample data for the Blackout demo. Everything is relative to the visitor's
// clock, so "last night" is always last night.
export const MIN = 60_000;
export const TRACK = 1500; // a 25:00 made-up lecture
export const BATTERY = 62;

export const fmtDur = (ms) => {
  const m = Math.floor(ms / MIN);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const fmtPos = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const two = (n) => String(n).padStart(2, '0');
export const fmtStamp = (t) => {
  const d = new Date(t);
  return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

const at = (base, daysAgo, h, m) => new Date(base.getFullYear(), base.getMonth(), base.getDate() - daysAgo, h, m).getTime();

export function seedState(now = Date.now()) {
  const d = new Date(now);
  const back = d.getHours() >= 7 ? 0 : 1; // the latest night that has already ended
  const night = { start: at(d, back + 1, 23, 10), end: at(d, back, 6, 52), from: 41, to: 78 };
  const older = [2, 3, 4, 5, 6].map((i) => ({ start: at(d, back + i, 23, 20 + i * 5), end: at(d, back + i - 1, 5, 40 + i * 3) }));
  const short = { start: now - 50 * MIN, end: now - 22 * MIN };
  return {
    screen: 'setup',
    pos: 312,
    playing: true,
    batteryExempt: false,
    alarmFloor: true,
    unplugAlert: true,
    sessions: [...older.reverse(), night, short],
    last: night,
  };
}

// The same rows the app's Stats.summary builds.
export function usageRows(sessions, now = Date.now()) {
  const d = new Date(now);
  const day = at(d, 0, 0, 0);
  const overlap = (from) => sessions.reduce((n, s) => n + Math.max(0, Math.min(s.end, now) - Math.max(s.start, from)), 0);
  const total = sessions.reduce((n, s) => n + s.end - s.start, 0);
  return [
    ['Today', fmtDur(overlap(day))],
    ['Last 7 days', fmtDur(overlap(at(d, 6, 0, 0)))],
    ['All time', fmtDur(total + 21 * 60 * MIN)],
    ['Sessions', String(sessions.length + 5)],
    ['Longest', fmtDur(Math.max(...sessions.map((s) => s.end - s.start)))],
  ];
}

export function lastRows(last) {
  const short = last.end - last.start < 60 * MIN;
  return [
    ['Started', fmtStamp(last.start)],
    ...(short ? [['Screen off for', fmtPos((last.end - last.start) / 1000)]] : []),
    ['Battery', `${last.from ?? BATTERY}% → ${last.to ?? BATTERY}%`],
    ['Charger', 'stayed plugged in'],
    ['Screen-offs', '0'],
    ['Cover re-raised', '0'],
    ['Ended', fmtStamp(last.end)],
  ];
}
