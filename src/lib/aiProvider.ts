// Centralized provider derivation. Used as fallback when intranet_agents.provider is null.
export type AgentProvider = "anthropic" | "google" | "openai" | "perplexity" | null;

export function deriveProvider(model: string | null | undefined): AgentProvider {
  if (!model) return null;
  if (model.startsWith("claude-")) return "anthropic";
  if (model.startsWith("google/") || model.startsWith("gemini-")) return "google";
  if (model.startsWith("openai/") || model.startsWith("gpt-")) return "openai";
  if (model.startsWith("perplexity/") || model.startsWith("sonar")) return "perplexity";
  return null;
}

export function providerSupportsImages(provider: AgentProvider, model?: string | null): boolean {
  if (provider === "anthropic" || provider === "google") return true;
  // GPT-5 family also supports image_url through the gateway
  if (provider === "openai") return true;
  if (!provider && model) return providerSupportsImages(deriveProvider(model), model);
  return false;
}
