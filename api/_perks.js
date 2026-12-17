// 1.1.37: free Pro weeks (the 7-day trial and invite rewards). Kept in the account's app_metadata, which only the
// server key can change, so no new table is needed and no payment is involved. Not a route.
export const WEEK_MS = 7 * 86400e3;
export const MAX_REF_WEEKS = 4;          // an inviter earns at most 4 free weeks
export const NEW_ACCOUNT_MS = 14 * 86400e3;  // only accounts made in the last 14 days can say who invited them

export function proUntil(app) {
  const t = app && app.pro_until ? Date.parse(app.pro_until) : NaN;
  return isFinite(t) ? t : 0;
}
export function perkPro(u) { return !!u && proUntil(u.app) > Date.now(); }
// A new end date one week later than whichever is later: now or the current end.
export function plusWeek(app, now = Date.now()) { return new Date(Math.max(now, proUntil(app)) + WEEK_MS).toISOString(); }
