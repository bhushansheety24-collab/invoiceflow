export interface McpConfig {
  backendApiUrl: string;
  backendApiKey: string;
  mcpApiKey: string;
  port: number;
  allowedOrigins: string[];
}

export function loadConfig(): McpConfig {
  const backendApiUrl = (process.env.BACKEND_API_URL ?? '').trim().replace(/\/$/, '');
  const backendApiKey = (process.env.API_KEY ?? '').trim();
  const mcpApiKey = (process.env.MCP_API_KEY ?? '').trim();

  if (!/^https?:\/\//.test(backendApiUrl)) {
    throw new Error('BACKEND_API_URL must be a full http(s) URL, e.g. http://localhost:4000.');
  }
  if (!backendApiKey) {
    throw new Error('API_KEY (the NestJS backend key) is required.');
  }
  if (!mcpApiKey || mcpApiKey.length < 16) {
    throw new Error(
      'MCP_API_KEY is required and must be at least 16 characters. Generate one with: ' +
        "node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }

  const port = Number(process.env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    backendApiUrl,
    backendApiKey,
    mcpApiKey,
    port,
    allowedOrigins: (process.env.MCP_CORS_ORIGIN ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  };
}
