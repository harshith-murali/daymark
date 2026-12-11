import { describe, expect, it } from "vitest";
import { mapLeetCodeTags, normalizeRepo, parseLeetHubProblemReadme, parseLeetHubTopics } from "@/lib/integrations/leethub-parse";

describe("normalizeRepo", () => {
  it("accepts owner/repo and GitHub URLs", () => {
    expect(normalizeRepo("harshith-murali/leetcode-submissions")).toBe("harshith-murali/leetcode-submissions");
    expect(normalizeRepo("https://github.com/harshith-murali/leetcode-submissions/")).toBe("harshith-murali/leetcode-submissions");
    expect(normalizeRepo("github.com/a/b.git")).toBe("a/b");
    expect(normalizeRepo("https://github.com/a/b/tree/main/0001-two-sum")).toBe("a/b");
  });
  it("rejects junk", () => {
    expect(normalizeRepo("")).toBeNull();
    expect(normalizeRepo("just-a-name")).toBeNull();
    expect(normalizeRepo("a/b c")).toBeNull();
    expect(normalizeRepo("../../etc/passwd")).toBeNull();
  });
});

describe("LeetHub README parsing", () => {
  it("reads slug, number, title and difficulty", () => {
    const md = '<h2><a href="https://leetcode.com/problems/two-sum">1. Two Sum</a></h2><h3>Easy</h3><hr><p>Given…</p>';
    expect(parseLeetHubProblemReadme(md)).toEqual({ slug: "two-sum", number: "1", title: "Two Sum", difficulty: "EASY" });
  });
  it("decodes entities", () => {
    const md = '<h2><a href="https://leetcode.com/problems/x-y/">9. Pow(x, n) &amp; more</a></h2><h3>Hard</h3>';
    expect(parseLeetHubProblemReadme(md)?.title).toBe("Pow(x, n) & more");
  });
  it("returns null for non-LeetHub files", () => {
    expect(parseLeetHubProblemReadme("# hello")).toBeNull();
  });
  it("maps topics from the root README", () => {
    const md = ["# LeetCode Topics", "## Array", "| [0001-two-sum](u) |", "| [0015-3sum](u) |", "## Hash Table", "| [0001-two-sum](u) |"].join("\n");
    const t = parseLeetHubTopics(md);
    expect(t.get("0001-two-sum")).toEqual(["Array", "Hash Table"]);
    expect(mapLeetCodeTags(t.get("0001-two-sum")!)).toEqual(["Arrays", "Hashing"]);
    expect(mapLeetCodeTags(["Brainteaser"])).toEqual([]);
  });
});
