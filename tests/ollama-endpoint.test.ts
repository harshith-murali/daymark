import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { ollamaEndpoint } = await import("@/lib/ai/ollama");

const set = (base?: string, key?: string) => {
  if (base === undefined) delete process.env.OLLAMA_BASE_URL;
  else process.env.OLLAMA_BASE_URL = base;
  if (key === undefined) delete process.env.OLLAMA_API_KEY;
  else process.env.OLLAMA_API_KEY = key;
};

describe("Ollama endpoint policy", () => {
  afterEach(() => set());
  it("allows local and private addresses without a key", () => {
    set("http://127.0.0.1:11434");
    expect(ollamaEndpoint()).toBe("http://127.0.0.1:11434");
    set("http://192.168.1.20:11434");
    expect(ollamaEndpoint()).toBe("http://192.168.1.20:11434");
  });
  it("refuses public endpoints over plain http", () => {
    set("http://203.0.113.9:11434", "x".repeat(40));
    expect(() => ollamaEndpoint()).toThrow(/https/);
  });
  it("refuses public https endpoints without a token", () => {
    set("https://203-0-113-9.nip.io");
    expect(() => ollamaEndpoint()).toThrow(/OLLAMA_API_KEY/);
  });
  it("allows your own server over https with a token", () => {
    set("https://203-0-113-9.nip.io", "x".repeat(40));
    expect(ollamaEndpoint()).toBe("https://203-0-113-9.nip.io");
  });
});
