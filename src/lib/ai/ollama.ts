import "server-only";
import type { AIProvider, ChatMessage, ModelInfo, ProviderStatus } from "./provider";

/**
 * Where Ollama lives. Local/private addresses are always allowed. A remote server (e.g. your own
 * Oracle Cloud VM) is allowed only over HTTPS *and* with OLLAMA_API_KEY set, which is sent as a
 * bearer token that the server's reverse proxy checks. Plain-HTTP or unauthenticated public
 * endpoints are refused so personal data never travels unencrypted or to an open server.
 */
export function ollamaEndpoint() {
  const raw = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
  const url = new URL(raw);
  const host = url.hostname;
  const local =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host === "host.docker.internal" ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (!local) {
    if (url.protocol !== "https:") throw new Error(`A remote OLLAMA_BASE_URL must use https:// (got ${url.protocol}//${host}).`);
    if (!process.env.OLLAMA_API_KEY) throw new Error("A remote OLLAMA_BASE_URL needs OLLAMA_API_KEY (the bearer token your AI server checks).");
  }
  return url.origin;
}

/** Remote servers are slower (CPU inference, network), so allow more time for status checks. */
const isRemote = () => !!process.env.OLLAMA_API_KEY;

function authHeaders(): Record<string, string> {
  const key = process.env.OLLAMA_API_KEY;
  return key ? { authorization: `Bearer ${key}` } : {};
}

type TagsResponse = {
  models: {
    name: string;
    size: number;
    details?: { family?: string; parameter_size?: string; quantization_level?: string };
    capabilities?: string[];
  }[];
};

const EMBEDDING_FAMILIES = ["bert", "nomic-bert", "xlm-roberta"];

function toModelInfo(m: TagsResponse["models"][number]): ModelInfo {
  const caps = m.capabilities ?? [];
  const family = m.details?.family ?? "";
  const chat = caps.length ? caps.includes("completion") : !EMBEDDING_FAMILIES.includes(family) && !/embed/i.test(m.name);
  return {
    name: m.name,
    sizeBytes: m.size,
    family,
    parameterSize: m.details?.parameter_size ?? "",
    quantization: m.details?.quantization_level ?? "",
    capabilities: caps,
    chat,
  };
}

/** Picks the preferred model, else the default from env, else the smallest llama, else the smallest chat model. */
export function chooseModel(models: ModelInfo[], preferred: string | null): string | null {
  const chat = models.filter((m) => m.chat);
  if (preferred && chat.some((m) => m.name === preferred)) return preferred;
  const env = process.env.OLLAMA_DEFAULT_MODEL;
  if (env && chat.some((m) => m.name === env)) return env;
  const bySize = [...chat].sort((a, b) => a.sizeBytes - b.sizeBytes);
  return bySize.find((m) => m.family === "llama")?.name ?? bySize[0]?.name ?? null;
}

async function* parseNdjson(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line) yield JSON.parse(line);
    }
  }
  if (buf.trim()) yield JSON.parse(buf);
}

export const ollamaProvider: AIProvider = {
  id: "ollama",
  async status(preferredModel): Promise<ProviderStatus> {
    let endpoint = "";
    try {
      endpoint = ollamaEndpoint();
      const [tags, ps, ver] = await Promise.all([
        fetch(`${endpoint}/api/tags`, { cache: "no-store", headers: authHeaders(), signal: AbortSignal.timeout(isRemote() ? 8000 : 3000) }),
        fetch(`${endpoint}/api/ps`, { cache: "no-store", headers: authHeaders(), signal: AbortSignal.timeout(isRemote() ? 8000 : 3000) }).catch(() => null),
        fetch(`${endpoint}/api/version`, { cache: "no-store", headers: authHeaders(), signal: AbortSignal.timeout(isRemote() ? 8000 : 3000) }).catch(() => null),
      ]);
      if (tags.status === 401) throw new Error("The AI server rejected Daymark's token (check OLLAMA_API_KEY)");
      if (!tags.ok) throw new Error(`Ollama responded with ${tags.status}`);
      const models = ((await tags.json()) as TagsResponse).models.map(toModelInfo);
      const loaded = ps?.ok ? ((await ps.json()) as { models: { name: string }[] }).models.map((m) => m.name) : [];
      const version = ver?.ok ? ((await ver.json()) as { version: string }).version : undefined;
      return { provider: "ollama", available: true, endpoint, version, models, loaded, selectedModel: chooseModel(models, preferredModel) };
    } catch (e) {
      // On the hosted (Vercel) deployment there is no Ollama next to the server, and Daymark never
      // calls a public AI endpoint. Say so plainly instead of suggesting `ollama serve`.
      if (process.env.VERCEL && !process.env.OLLAMA_BASE_URL) {
        return { provider: "ollama", available: false, endpoint, models: [], loaded: [], selectedModel: null, error: "AI is off on the hosted site: your Ollama runs on your Mac, and Daymark doesn't send your data to cloud AI. Run Daymark locally (npm run dev) to use the assistant — it shares the same Supabase data" };
      }
      return {
        provider: "ollama",
        available: false,
        endpoint,
        models: [],
        loaded: [],
        selectedModel: null,
        error: (e as Error).name === "TimeoutError" ? "Ollama did not respond. Is `ollama serve` running?" : (e as Error).message.includes("fetch failed") ? "Can't reach Ollama. Start it with `ollama serve`." : (e as Error).message,
      };
    }
  },
  async *chatStream(model: string, messages: ChatMessage[], opts) {
    const res = await fetch(`${ollamaEndpoint()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ model, messages, stream: true, keep_alive: isRemote() ? "24h" : "10m", options: { temperature: opts?.temperature ?? 0.3, num_ctx: 8192 } }),
      signal: opts?.signal,
    });
    if (!res.ok || !res.body) throw new Error(`Ollama error ${res.status}: ${await res.text().catch(() => "")}`);
    for await (const chunk of parseNdjson(res.body)) {
      if (chunk.error) throw new Error(chunk.error);
      const text = chunk.message?.content;
      if (text) yield text as string;
      if (chunk.done) break;
    }
  },
  async chat(model, messages, opts) {
    let out = "";
    for await (const t of this.chatStream(model, messages, opts)) out += t;
    return out.trim();
  },
};
