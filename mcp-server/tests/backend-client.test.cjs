const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '..', 'src', 'backend', 'client.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceflow-mcp-client-'));
const outFile = path.join(outDir, 'client.js');
fs.writeFileSync(outFile, compiled);
const { BackendClient, BackendError } = require(outFile);

const API_KEY_SENTINEL = 'DiagnosticsMustNeverPrintThisSentinel123';
const client = () => new BackendClient('https://backend.example.test', API_KEY_SENTINEL, 1000);

function mockFetch(responseFactory) {
  global.fetch = async (url, init) => {
    mockFetch.lastUrl = String(url);
    mockFetch.lastInit = init;
    return responseFactory(url, init);
  };
}

test('successful JSON envelope is returned unchanged', async () => {
  mockFetch(() => new Response(JSON.stringify({ success: true, data: { ok: true } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  }));
  assert.deepEqual(await client().call('/invoices?limit=1'), { ok: true });
  assert.equal(mockFetch.lastInit.headers['x-api-key'], API_KEY_SENTINEL);
});

test('HTTP 502 with non-JSON body is classified as INVALID_BACKEND_RESPONSE', async () => {
  mockFetch(() => new Response('Bad Gateway from upstream proxy', {
    status: 502,
    headers: { 'Content-Type': 'text/plain' },
  }));
  await assert.rejects(
    client().call('/dashboard/stats'),
    (error) => error instanceof BackendError && error.status === 502 && error.code === 'INVALID_BACKEND_RESPONSE',
  );
});

test('non-JSON diagnostic logging never includes the API key or a long hex token', async () => {
  const originalError = console.error;
  const logs = [];
  console.error = (...args) => { logs.push(args.join(' ')); };
  mockFetch(() => new Response(`Bad Gateway token=0123456789abcdef0123456789abcdef`, {
    status: 502,
    headers: { 'Content-Type': 'text/plain' },
  }));
  try {
    await assert.rejects(client().call('/invoices'));
  } finally {
    console.error = originalError;
  }
  const output = logs.join('\n');
  assert.ok(output.includes('INVALID_BACKEND_RESPONSE') === false || output.includes('phase'));
  assert.ok(output.includes('phase'));
  assert.ok(output.includes('origin'));
  assert.ok(!output.includes(API_KEY_SENTINEL));
  assert.ok(!output.includes('0123456789abcdef0123456789abcdef'));
  assert.ok(output.includes('<redacted>'));
});

test('backend error envelope keeps its status and code', async () => {
  mockFetch(() => new Response(JSON.stringify({
    success: false,
    error: { code: 'UNAUTHORIZED', message: 'A valid x-api-key header is required.' },
  }), { status: 401, headers: { 'Content-Type': 'application/json' } }));
  await assert.rejects(
    client().call('/invoices'),
    (error) => error instanceof BackendError && error.status === 401 && error.code === 'UNAUTHORIZED',
  );
});

test('network failure is classified as BACKEND_UNAVAILABLE', async () => {
  global.fetch = async () => { throw new Error('socket hang up'); };
  await assert.rejects(
    client().call('/invoices'),
    (error) => error instanceof BackendError && error.status === 502 && error.code === 'BACKEND_UNAVAILABLE',
  );
});
