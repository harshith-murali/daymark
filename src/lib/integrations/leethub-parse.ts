// Pure parsing helpers for LeetHub repos (kept separate so they can be unit-tested).

const REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

/** Accepts "owner/repo", "github.com/owner/repo" or a full GitHub URL. Returns "owner/repo" or null. */
export function normalizeRepo(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  s = s.replace(/^https?:\/\//i, "").replace(/^(www\.)?github\.com\//i, "");
  const parts = s.split("/").filter(Boolean).slice(0, 2);
  const repo = parts.join("/");
  return REPO_RE.test(repo) ? repo : null;
}

const DIFF: Record<string, "EASY" | "MEDIUM" | "HARD"> = { easy: "EASY", medium: "MEDIUM", hard: "HARD" };

/** Parses a LeetHub problem README: `<h2><a href=".../problems/slug">12. Title</a></h2><h3>Medium</h3>`. */
export function parseLeetHubProblemReadme(md: string): { slug?: string; number?: string; title?: string; difficulty?: "EASY" | "MEDIUM" | "HARD" } | null {
  const h2 = /<h2>\s*<a\s+href="https?:\/\/leetcode\.com\/problems\/([a-z0-9-]+)\/?"\s*>\s*(?:(\d+)\.\s*)?([^<]+?)\s*<\/a>\s*<\/h2>/i.exec(md);
  const h3 = /<h3>\s*(Easy|Medium|Hard)\s*<\/h3>/i.exec(md);
  if (!h2 && !h3) return null;
  return {
    slug: h2?.[1],
    number: h2?.[2],
    title: h2?.[3] ? decodeEntities(h2[3]) : undefined,
    difficulty: h3 ? DIFF[h3[1].toLowerCase()] : undefined,
  };
}

/** Parses the root README's "## Topic" tables into folder → LeetCode tags. */
export function parseLeetHubTopics(md: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let topic: string | null = null;
  for (const line of md.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      topic = h[1];
      continue;
    }
    if (/^#\s/.test(line)) topic = null;
    if (!topic) continue;
    for (const m of line.matchAll(/\[(\d{4,}-[a-z0-9-]+)\]\(/g)) {
      const list = out.get(m[1]) ?? [];
      if (!list.includes(topic)) list.push(topic);
      out.set(m[1], list);
    }
  }
  return out;
}

const LC_TAG_MAP: Record<string, string> = {
  Array: "Arrays",
  Matrix: "Arrays",
  String: "Strings",
  "String Matching": "Strings",
  "Hash Table": "Hashing",
  "Hash Function": "Hashing",
  "Rolling Hash": "Hashing",
  "Binary Search": "Binary Search",
  "Linked List": "Linked Lists",
  "Doubly-Linked List": "Linked Lists",
  Stack: "Stacks",
  "Monotonic Stack": "Stacks",
  Queue: "Queues",
  "Monotonic Queue": "Queues",
  Tree: "Trees",
  "Binary Tree": "Trees",
  "Binary Search Tree": "BST",
  "Heap (Priority Queue)": "Heaps",
  Graph: "Graphs",
  "Graph Theory": "Graphs",
  "Topological Sort": "Graphs",
  "Shortest Path": "Graphs",
  "Breadth-First Search": "Graphs",
  "Dynamic Programming": "Dynamic Programming",
  Memoization: "Dynamic Programming",
  Greedy: "Greedy",
  Backtracking: "Backtracking",
  "Bit Manipulation": "Bit Manipulation",
  Bitmask: "Bit Manipulation",
  Trie: "Tries",
  "Segment Tree": "Segment Trees",
  "Binary Indexed Tree": "Segment Trees",
  "Union-Find": "Disjoint Set Union",
  "Two Pointers": "Two Pointers",
  "Sliding Window": "Sliding Window",
  Math: "Math",
  Geometry: "Math",
  Sorting: "Sorting",
  "Counting Sort": "Sorting",
  "Bucket Sort": "Sorting",
  "Merge Sort": "Sorting",
  Recursion: "Recursion",
  "Divide and Conquer": "Recursion",
  "Prefix Sum": "Prefix Sums",
  "Number Theory": "Number Theory",
  "Greatest Common Divisor": "Number Theory",
  "Euclidean Algorithm": "Number Theory",
  Combinatorics: "Combinatorics",
  Simulation: "Implementation",
  Design: "Implementation",
};

export function mapLeetCodeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => LC_TAG_MAP[t]).filter((t): t is string => Boolean(t)))];
}

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}
