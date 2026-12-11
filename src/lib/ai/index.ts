import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { disabledProvider, type AIProvider } from "./provider";
import { ollamaProvider } from "./ollama";

export function providerFor(user: CurrentUser): AIProvider {
  return user.settings.aiProvider === "ollama" ? ollamaProvider : disabledProvider;
}

export async function resolveModel(user: CurrentUser) {
  const provider = providerFor(user);
  const status = await provider.status(user.settings.aiModel);
  return { provider, status, model: status.available ? status.selectedModel : null };
}

export const SYSTEM_PROMPT = `You are Daymark, a private personal-progress assistant running entirely on the user's own computer.

Rules you must follow:
- Use ONLY the facts in the DATA block. It was computed directly from the user's database.
- Never invent numbers, dates, activities or achievements. If the data doesn't contain something, say it wasn't logged.
- Quote numbers exactly as given. Don't recompute totals unless asked.
- "0" or a missing value means nothing was logged — don't assume it happened.
- Be concise, warm and direct. Prefer short paragraphs and bullet points. Use markdown.
- When giving recommendations, tie them to specific numbers in the data.`;
