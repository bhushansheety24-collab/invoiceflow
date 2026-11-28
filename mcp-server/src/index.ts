import 'dotenv/config';
import { timingSafeEqual } from 'node:crypto';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { BackendClient } from './backend/client';
import { loadConfig } from './config/config';
import { createTools, failure } from './tools';

const config = loadConfig();
// Startup diagnostics: origin and presence flags only. Never log secret values.
console.log(
  `InvoiceFlow MCP backend: ${new URL(config.backendApiUrl).origin} (API_KEY ${config.backendApiKey ? 'set' : 'missing'})`,
);
const backend = new BackendClient(config.backendApiUrl, config.backendApiKey);
const tools = createTools(backend);

function createMcpServer(): Server {
  const server = new Server(
    { name: 'invoiceflow-mcp', version: '1.0.0' },
    {
      capabilities: { tools: {} },
      instructions:
        'Use these tools to manage real InvoiceFlow invoices and approvals. Never fabricate results; report errors returned by the tools.',
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const tool = tools.find((item) => item.name === name);
    if (!tool) {
      return failure(new Error(`Unknown tool: ${name}`));
    }
    try {
      return await tool.execute((args ?? {}) as never);
    } catch (error) {
      return failure(error);
    }
  });

  return server;
}

function requireBearer(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="invoiceflow-mcp"');
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Bearer token required.' },
      id: null,
    });
    return;
  }

  const provided = Buffer.from(header.slice(7), 'utf8');
  const expected = Buffer.from(config.mcpApiKey, 'utf8');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Invalid bearer token.' },
      id: null,
    });
    return;
  }
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  }),
);
app.use(express.json({ limit: '2mb' }));

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Mcp-Session-Id, Last-Event-ID',
    );
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'invoiceflow-mcp',
    transport: 'streamable-http',
    endpoint: '/mcp',
    tools: tools.map((tool) => tool.name),
    timestamp: new Date().toISOString(),
  });
});

app.all('/mcp', requireBearer, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).setHeader('Allow', 'POST').json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Only POST is supported in stateless mode.' },
      id: null,
    });
    return;
  }

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
  });

  const server = createMcpServer();
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error.' },
        id: null,
      });
    }
  }
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found. Use GET /health or POST /mcp.' });
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `InvoiceFlow MCP server listening on port ${config.port} (POST /mcp, stateless Streamable HTTP)`,
  );
});
