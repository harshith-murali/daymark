// LeetCode tracking through LeetHub.
//
// LeetCode has no official public API for profile data. LeetHub (a browser extension) pushes every
// accepted LeetCode submission to a GitHub repo you own. Daymark reads that repo over the standard
// git protocol (no GitHub API quota, no token needed for public repos), so every solved problem is
// imported with its real first-accepted time, difficulty, topics and language.
import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import git from "isomorphic-git";
import type { ImportedProblem } from "./index";
import { mapLeetCodeTags, parseLeetHubProblemReadme, parseLeetHubTopics } from "./leethub-parse";

export { normalizeRepo } from "./leethub-parse";

const DIR_RE = /^(\d{4,})-([a-z0-9][a-z0-9-]*)$/;

const LANG: Record<string, string> = {
  cpp: "C++", cc: "C++", c: "C", py: "Python", java: "Java", js: "JavaScript", ts: "TypeScript", go: "Go", rs: "Rust",
  kt: "Kotlin", swift: "Swift", rb: "Ruby", cs: "C#", scala: "Scala", php: "PHP", sql: "SQL", sh: "Bash", dart: "Dart",
};

type GitHttpRequest = { url: string; method?: string; headers?: Record<string, string>; body?: AsyncIterable<Uint8Array> | Uint8Array[] };

/** Minimal isomorphic-git HTTP client on top of fetch (works on Vercel and behind proxies that patch fetch). */
const http = {
  async request({ url, method = "GET", headers = {}, body }: GitHttpRequest) {
    let payload: Buffer | undefined;
    if (body) {
      const parts: Uint8Array[] = [];
      for await (const p of body as AsyncIterable<Uint8Array>) parts.push(p);
      payload = Buffer.concat(parts);
    }
    const res = await fetch(url, { method, headers, body: payload ? new Uint8Array(payload) : undefined, cache: "no-store", signal: AbortSignal.timeout(45000) });
    const buf = new Uint8Array(await res.arrayBuffer());
    const outHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => (outHeaders[k] = v));
    return {
      url: res.url || url,
      method,
      statusCode: res.status,
      statusMessage: res.statusText,
      headers: outHeaders,
      body: (async function* () {
        yield buf;
      })(),
    };
  },
};

export type LeetHubResult = { problems: ImportedProblem[]; scanned: number; commits: number };

/**
 * Reads a LeetHub repo and returns every solved problem (first accepted time = the commit that first
 * added the problem's folder). `gitdir` lets tests point at an existing local clone.
 */
export async function fetchLeetHub(repo: string, opts: { gitdir?: string } = {}): Promise<LeetHubResult> {
  let tmp: string | null = null;
  let gitdir = opts.gitdir;
  try {
    if (!gitdir) {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), "leethub-"));
      gitdir = tmp;
      const token = process.env.GITHUB_TOKEN;
      await git.clone({
        fs,
        http,
        dir: tmp,
        url: `https://github.com/${repo}.git`,
        singleBranch: true,
        noCheckout: true,
        noTags: true,
        onAuth: token ? () => ({ username: "x-access-token", password: token }) : undefined,
      });
    }
    return await readRepo(gitdir);
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    if (/401|403|404|not found|could not read/i.test(msg)) throw new Error(`Couldn't read github.com/${repo}. Check the repo name and that it's public (or set GITHUB_TOKEN for a private repo).`);
    throw e;
  } finally {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function readRepo(dir: string): Promise<LeetHubResult> {
  const commits = await git.log({ fs, dir });
  if (!commits.length) return { problems: [], scanned: 0, commits: 0 };

  // First commit (oldest → newest) whose root tree contains each problem folder.
  const firstSeen = new Map<string, number>();
  const seenTrees = new Set<string>();
  for (let i = commits.length - 1; i >= 0; i--) {
    const c = commits[i].commit;
    if (seenTrees.has(c.tree)) continue;
    seenTrees.add(c.tree);
    const { tree } = await git.readTree({ fs, dir, oid: c.tree });
    for (const e of tree) if (e.type === "tree" && DIR_RE.test(e.path) && !firstSeen.has(e.path)) firstSeen.set(e.path, c.author.timestamp);
  }

  const head = await git.readTree({ fs, dir, oid: commits[0].commit.tree });
  const rootReadme = head.tree.find((e) => e.type === "blob" && e.path.toLowerCase() === "readme.md");
  const topicsByDir = rootReadme ? parseLeetHubTopics(await readText(dir, rootReadme.oid)) : new Map<string, string[]>();

  const problems: ImportedProblem[] = [];
  for (const e of head.tree) {
    const m = e.type === "tree" ? DIR_RE.exec(e.path) : null;
    if (!m) continue;
    const { tree } = await git.readTree({ fs, dir, oid: e.oid });
    const readme = tree.find((f) => f.path.toLowerCase() === "readme.md");
    const solution = tree.find((f) => f.type === "blob" && f.path.toLowerCase() !== "readme.md" && f.path.toLowerCase() !== "notes.md");
    const info = readme ? parseLeetHubProblemReadme(await readText(dir, readme.oid)) : null;
    const slug = info?.slug ?? m[2];
    const ext = solution?.path.split(".").pop()?.toLowerCase() ?? "";
    const solvedAt = new Date((firstSeen.get(e.path) ?? commits[0].commit.author.timestamp) * 1000);
    problems.push({
      externalId: slug,
      name: info?.title ?? titleFromSlug(slug),
      url: `https://leetcode.com/problems/${slug}/`,
      problemIndex: info?.number ?? String(Number(m[1])),
      difficulty: info?.difficulty,
      language: LANG[ext],
      topics: mapLeetCodeTags(topicsByDir.get(e.path) ?? []),
      solvedAt,
    });
  }
  problems.sort((a, b) => a.solvedAt.getTime() - b.solvedAt.getTime());
  return { problems, scanned: problems.length, commits: commits.length };
}

async function readText(dir: string, oid: string) {
  const { blob } = await git.readBlob({ fs, dir, oid });
  return Buffer.from(blob).toString("utf8");
}

function titleFromSlug(slug: string) {
  return slug.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}
