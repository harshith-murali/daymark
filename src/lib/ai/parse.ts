// Pure parsing of assistant questions (date ranges and topics). No database access.
import { addDays, addMonths, diffDays, endOfMonth, MONTH_NAMES, startOfMonth, startOfWeek, type DateStr } from "@/lib/time";

export type Range = { from: DateStr; to: DateStr; label: string };

export type Topic = "nutrition" | "fitness" | "dsa" | "college" | "projects" | "habits" | "journal" | "plan";

/** Interprets time expressions in a question. Defaults to the last 7 days. */
export function parseRange(q: string, today: DateStr, weekStartsOn: number): { range: Range; compare?: Range } {
  const s = q.toLowerCase();
  const wantsCompare = /\b(compare|vs\.?|versus|than last|than the previous|improv|declin|progress)/.test(s);
  const prevOf = (r: Range, label: string): Range => {
    const len = diffDays(r.to, r.from) + 1;
    return { from: addDays(r.from, -len), to: addDays(r.from, -1), label };
  };
  let range: Range | null = null;
  let compare: Range | undefined;

  const nDays = s.match(/\b(?:last|past|previous)\s+(\d{1,3})\s+days?\b/);
  const nWeeks = s.match(/\b(?:last|past)\s+(\d{1,2})\s+weeks?\b/);
  const ws = startOfWeek(today, weekStartsOn);
  if (/\bcompare (my )?last two weeks\b|\blast 2 weeks\b|\blast two weeks\b/.test(s)) {
    range = { from: ws, to: today, label: "this week" };
    compare = { from: addDays(ws, -7), to: addDays(ws, -1), label: "last week" };
  } else if (nDays) {
    const n = Math.min(365, Math.max(1, Number(nDays[1])));
    range = { from: addDays(today, -(n - 1)), to: today, label: `last ${n} days` };
  } else if (nWeeks) {
    const n = Math.min(52, Number(nWeeks[1]));
    range = { from: addDays(today, -(n * 7 - 1)), to: today, label: `last ${n} weeks` };
  } else if (/\byesterday\b/.test(s)) {
    range = { from: addDays(today, -1), to: addDays(today, -1), label: "yesterday" };
  } else if (/\btoday\b|\btonight\b/.test(s) && !/\btomorrow\b/.test(s)) {
    range = { from: today, to: today, label: "today" };
  } else if (/\b(last|previous) week\b/.test(s)) {
    range = { from: addDays(ws, -7), to: addDays(ws, -1), label: "last week" };
  } else if (/\bthis week\b|\bweek\b/.test(s)) {
    range = { from: ws, to: today, label: "this week" };
  } else if (/\b(last|previous) month\b/.test(s)) {
    const m = addMonths(startOfMonth(today), -1);
    range = { from: m, to: endOfMonth(m), label: "last month" };
  } else if (/\bthis month\b|\bmonth\b/.test(s)) {
    range = { from: startOfMonth(today), to: today, label: "this month" };
  } else if (/\bthis year\b|\byear\b/.test(s)) {
    range = { from: today.slice(0, 4) + "-01-01", to: today, label: "this year" };
  } else {
    const idx = MONTH_NAMES.findIndex((m) => new RegExp(`\\b${m.toLowerCase()}\\b|\\b${m.slice(0, 3).toLowerCase()}\\b`).test(s));
    if (idx >= 0) {
      const yearMatch = s.match(/\b(20\d{2})\b/);
      let year = yearMatch ? Number(yearMatch[1]) : Number(today.slice(0, 4));
      const mm = String(idx + 1).padStart(2, "0");
      if (!yearMatch && `${year}-${mm}-01` > today) year -= 1;
      const from = `${year}-${mm}-01`;
      const end = endOfMonth(from);
      range = { from, to: end > today ? today : end, label: `${MONTH_NAMES[idx]} ${year}` };
    }
  }
  if (!range) {
    if (/\bsummar|\boverall|\blately|\brecent/.test(s)) range = { from: addDays(today, -29), to: today, label: "last 30 days" };
    else range = { from: addDays(today, -6), to: today, label: "last 7 days" };
  }
  if (wantsCompare && !compare) compare = prevOf(range, `the previous ${diffDays(range.to, range.from) + 1} days`);
  return { range, compare };
}

export function detectTopics(q: string): Set<Topic> {
  const s = q.toLowerCase();
  const t = new Set<Topic>();
  if (/eat|calor|protein|food|diet|nutri|meal|macro/.test(s)) t.add("nutrition");
  if (/gym|workout|exercis|fitness|run|walk|cardio|lift|train|strength/.test(s)) t.add("fitness");
  if (/dsa|problem|leetcode|codeforces|topic|competitive|\bcp\b|contest|rating|revis|algorithm/.test(s)) t.add("dsa");
  if (/college|class|lecture|stud|assignment|exam|attendance|semester|subject|academ/.test(s)) t.add("college");
  if (/project|develop|build|side|coding/.test(s)) t.add("projects");
  if (/habit|routine|neglect/.test(s)) t.add("habits");
  if (/journal|feel|learn|struggl|reflect|mood|distract|achiev|accomplish|win|challenge/.test(s)) t.add("journal");
  if (/tomorrow|\bplan|priorit|next week|what should i (do|focus)/.test(s)) t.add("plan");
  // Only pull every area when the question is genuinely broad; a topic-specific question
  // ("how consistent was my DSA this month?") gets only that topic's data (minimal prompts).
  const broad = /summar|how was|overall|everything|accomplish|neglect|pattern|productiv|all areas|in general/.test(s);
  if (t.size === 0 || broad || t.has("plan")) for (const x of ["nutrition", "fitness", "dsa", "college", "projects", "habits", "journal"] as Topic[]) t.add(x);
  return t;
}

