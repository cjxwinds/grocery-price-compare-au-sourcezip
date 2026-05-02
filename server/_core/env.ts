export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl:
    process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ??
    process.env.BUILT_IN_FORGE_API_URL ??
    "",
  forgeApiKey:
    process.env.AI_INTEGRATIONS_OPENAI_API_KEY ??
    process.env.OPENAI_API_KEY ??
    process.env.BUILT_IN_FORGE_API_KEY ??
    "",
  llmModel: process.env.LLM_MODEL ?? "gpt-5-mini",
};
