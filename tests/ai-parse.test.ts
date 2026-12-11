import { describe, expect, it } from "vitest";
import { detectTopics, parseRange } from "@/lib/ai/parse";

describe("assistant question parsing", () => {
  const today = "2026-12-11"; // Friday

  it("keeps topic-specific questions narrow (no unrelated data in the prompt)", () => {
    const t = detectTopics("Did I meet my protein target this week?");
    expect([...t]).toEqual(["nutrition"]);
    expect(detectTopics("Which topics should I revise next?").has("journal")).toBe(false);
  });

  it("pulls every area for broad questions", () => {
    const t = detectTopics("Summarize my last 30 days.");
    for (const k of ["nutrition", "fitness", "dsa", "college", "projects", "habits", "journal"]) expect(t.has(k as never)).toBe(true);
    expect(detectTopics("Compare this week with last week.").size).toBeGreaterThan(5);
  });

  it("parses common ranges", () => {
    expect(parseRange("what did I do this week", today, 1).range).toMatchObject({ from: "2026-12-07", to: today });
    expect(parseRange("last 30 days", today, 1).range).toMatchObject({ from: "2026-11-12", to: today });
    const cmp = parseRange("compare this week with last week", today, 1);
    expect(cmp.compare).toBeDefined();
  });
});
