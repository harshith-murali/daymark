import "server-only";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ModelInfo = {
  name: string;
  sizeBytes: number;
  family: string;
  parameterSize: string;
  quantization: string;
  capabilities: string[];
  /** True for models that can generate text (embedding-only models are excluded from chat). */
  chat: boolean;
};

export type ProviderStatus = {
  provider: string;
  available: boolean;
  endpoint: string;
  version?: string;
  models: ModelInfo[];
  loaded: string[];
  selectedModel: string | null;
  error?: string;
};

export interface AIProvider {
  id: string;
  status(preferredModel: string | null): Promise<ProviderStatus>;
  /** Streams generated text. Throws if the provider is unavailable. */
  chatStream(model: string, messages: ChatMessage[], opts?: { temperature?: number; signal?: AbortSignal }): AsyncGenerator<string>;
  chat(model: string, messages: ChatMessage[], opts?: { temperature?: number; signal?: AbortSignal }): Promise<string>;
}

/** Provider that is used when AI is turned off in settings. */
export const disabledProvider: AIProvider = {
  id: "none",
  async status() {
    return { provider: "none", available: false, endpoint: "", models: [], loaded: [], selectedModel: null, error: "AI is turned off in Settings." };
  },
  async *chatStream() {
    throw new Error("AI is turned off in Settings.");
  },
  async chat() {
    throw new Error("AI is turned off in Settings.");
  },
};
