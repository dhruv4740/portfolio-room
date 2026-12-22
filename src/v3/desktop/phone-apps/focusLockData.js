// Sample data for the FocusLock demo. One source for every screen, so the
// numbers agree. Nothing is measured: a browser cannot see your apps.
const APPS = [
  { name: 'Instagram', phone: 23, pc: 6 },
  { name: 'YouTube', phone: 14, pc: 18 },
  { name: 'TikTok', phone: 9, pc: 0 },
];
const WEEK = [52, 44, 61, 38, 57, 71]; // the six days before today

export function usageToday(now = new Date()) {
  // Just after midnight there is less day to have used.
  const share = Math.min(1, Math.max(0.2, (now.getHours() * 60 + now.getMinutes()) / 720));
  const apps = APPS.map((a) => ({ name: a.name, phone: Math.round(a.phone * share), pc: Math.round(a.pc * share) }));
  const phone = apps.reduce((n, a) => n + a.phone, 0);
  const pc = apps.reduce((n, a) => n + a.pc, 0);
  const week = [...WEEK, phone].map((mins, i) => ({
    day: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i).toLocaleDateString('en-US', { weekday: 'short' }),
    mins,
  }));
  return { apps, phone, pc, week, opens: Math.round(9 * share), reels: Math.round(18 * share), shorts: Math.round(7 * share) };
}

// Minutes of target-app use by hour of day, for the Insights heatmap.
export const HOURS = [6, 2, 0, 0, 0, 0, 1, 4, 9, 5, 3, 4, 12, 14, 6, 3, 5, 8, 11, 9, 14, 22, 27, 18];

export const PRESETS = {
  Chill: { steps: ['breathing', 'delay'], hardBlockAfterLimit: false, mode: 'off' },
  Focus: { steps: ['breathing', 'delay', 'intention', 'stats'], hardBlockAfterLimit: false, mode: 'one_at_a_time', limit: 60 },
  Strict: { steps: ['breathing', 'delay', 'intention', 'shake', 'reflection', 'stats', 'math'], hardBlockAfterLimit: true, mode: 'block', limit: 30 },
};

export const PARTNER = 'Aarav (sample friend)';

export const SEED = {
  seedVersion: 2,
  dailyLimitMinutes: 60,
  todos: [
    { id: 'seed-1', text: 'Finish the OS assignment', completed: false },
    { id: 'seed-2', text: 'Revise DBMS joins', completed: true },
  ],
  syncCode: 'sample-01',
  pairedCode: 'sample-01',
  partner: '',
  loosenDelayHours: 24,
  pending: null,
  preset: '',
  budgets: { social: 60, games: 30, cap: 240 },
};
