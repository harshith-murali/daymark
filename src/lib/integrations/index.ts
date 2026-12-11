// Integration layer for competitive-programming platforms.
// Codeforces: official API. LeetCode: your own LeetHub GitHub repo (see leethub.ts).
// Manual entry is always available.
import "server-only";

export type ImportedProblem = {
  externalId: string;
  name: string;
  url: string;
  problemIndex?: string;
  rating?: number;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  /** Solution language, when known (LeetHub). */
  language?: string;
  topics: string[];
  solvedAt: Date;
};

export type ImportedContest = {
  externalId: string;
  name: string;
  rank: number;
  oldRating: number;
  newRating: number;
  heldAt: Date;
};

export interface PlatformIntegration {
  platform: "LEETCODE" | "CODEFORCES";
  supported: boolean;
  /** Human-readable explanation shown in the UI. */
  description: string;
  fetchContests?(handle: string): Promise<ImportedContest[]>;
  fetchSolvedProblems?(handle: string): Promise<ImportedProblem[]>;
}

const TAG_MAP: Record<string, string> = {
  dp: "Dynamic Programming",
  greedy: "Greedy",
  graphs: "Graphs",
  trees: "Trees",
  strings: "Strings",
  "binary search": "Binary Search",
  "bitmasks": "Bit Manipulation",
  "dsu": "Disjoint Set Union",
  "data structures": "Segment Trees",
  "two pointers": "Two Pointers",
  "sortings": "Sorting",
  "math": "Math",
  "number theory": "Number Theory",
  "combinatorics": "Combinatorics",
  "implementation": "Implementation",
  "constructive algorithms": "Constructive",
  "brute force": "Implementation",
  "hashing": "Hashing",
  "dfs and similar": "Graphs",
  "shortest paths": "Graphs",
};

async function cfApi<T>(method: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`https://codeforces.com/api/${method}?${qs}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Codeforces API returned ${res.status}`);
  const body = (await res.json()) as { status: string; comment?: string; result: T };
  if (body.status !== "OK") throw new Error(body.comment ?? "Codeforces API error");
  return body.result;
}

/** Codeforces publishes an official public API: https://codeforces.com/apiHelp */
export const codeforces: PlatformIntegration = {
  platform: "CODEFORCES",
  supported: true,
  description: "Imports rated contests and accepted submissions from the official Codeforces API using only your public handle.",
  async fetchContests(handle) {
    const rows = await cfApi<{ contestId: number; contestName: string; rank: number; ratingUpdateTimeSeconds: number; oldRating: number; newRating: number }[]>("user.rating", { handle });
    return rows.map((r) => ({
      externalId: String(r.contestId),
      name: r.contestName,
      rank: r.rank,
      oldRating: r.oldRating,
      newRating: r.newRating,
      heldAt: new Date(r.ratingUpdateTimeSeconds * 1000),
    }));
  },
  async fetchSolvedProblems(handle) {
    const subs = await cfApi<
      { verdict?: string; creationTimeSeconds: number; problem: { contestId?: number; index: string; name: string; rating?: number; tags: string[] } }[]
    >("user.status", { handle, from: "1", count: "10000" });
    const firstAc = new Map<string, ImportedProblem>();
    for (const s of subs) {
      if (s.verdict !== "OK" || !s.problem.contestId) continue;
      const id = `${s.problem.contestId}${s.problem.index}`;
      const at = new Date(s.creationTimeSeconds * 1000);
      const prev = firstAc.get(id);
      if (prev && prev.solvedAt <= at) continue;
      firstAc.set(id, {
        externalId: id,
        name: s.problem.name,
        url: `https://codeforces.com/problemset/problem/${s.problem.contestId}/${s.problem.index}`,
        problemIndex: s.problem.index,
        rating: s.problem.rating,
        topics: [...new Set(s.problem.tags.map((t) => TAG_MAP[t]).filter(Boolean))],
        solvedAt: at,
      });
    }
    return [...firstAc.values()];
  },
};

/** LeetCode is tracked through a LeetHub GitHub repo (official git protocol, no scraping of leetcode.com). */
export const leetcode: PlatformIntegration = {
  platform: "LEETCODE",
  supported: true,
  description: "Imports every accepted submission LeetHub pushes to your GitHub repo — first-accepted time, difficulty, topics and language.",
};

export const integrations = { CODEFORCES: codeforces, LEETCODE: leetcode } as const;
