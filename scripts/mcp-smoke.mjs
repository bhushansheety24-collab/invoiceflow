import assert from 'node:assert/strict';

const MCP_URL = process.env.MCP_URL ?? 'http://localhost:3001/mcp';
const TOKEN = (process.env.MCP_API_KEY ?? '').trim();
if (!TOKEN) {
  console.error('MCP_API_KEY must be set to run the MCP smoke test.');
  process.exit(1);
}

const EXPECTED_TOOLS = [
  'create_invoice',
  'get_invoices',
  'get_invoice_by_id',
  'update_invoice',
  'approve_invoice',
  'reject_invoice',
  'get_dashboard_stats',
];

let id = 0;
async function rpc(method, params) {
  const response = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${text}`);
  return JSON.parse(text);
}

function result(json) {
  if (json.error) throw new Error(JSON.stringify(json.error));
  return json.result;
}

const init = result(await rpc('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'invoiceflow-smoke', version: '1.0.0' },
}));
console.log('initialize:', init.serverInfo);

const tools = result(await rpc('tools/list', {}));
const names = tools.tools.map((tool) => tool.name);
for (const name of EXPECTED_TOOLS) assert.ok(names.includes(name), `Missing MCP tool: ${name}`);
console.log('tools:', names.join(', '));

const created = result(await rpc('tools/call', {
  name: 'create_invoice',
  arguments: {
    vendorName: 'ABC Technologies',
    description: 'Software development services',
    amount: '45000.00',
    currency: 'INR',
    dueDate: '2026-12-15',
  },
}));
console.log('create_invoice:', created.content[0].text);
const invoiceId = created.structuredContent.invoice.id;
assert.ok(invoiceId, 'create_invoice did not return a persisted invoice id.');

const fetched = result(await rpc('tools/call', {
  name: 'get_invoice_by_id',
  arguments: { invoiceId },
}));
assert.equal(fetched.structuredContent.invoice.id, invoiceId);

const approved = result(await rpc('tools/call', {
  name: 'approve_invoice',
  arguments: { invoiceId, comments: 'Approved via MCP smoke test.' },
}));
console.log('approve_invoice:', approved.content[0].text);
assert.equal(approved.structuredContent.invoice.status, 'APPROVED');

const duplicate = result(await rpc('tools/call', {
  name: 'approve_invoice',
  arguments: { invoiceId, comments: 'Should fail.' },
}));
assert.equal(duplicate.isError, true, 'A second approval must be reported as an error.');
console.log('invalid transition correctly reported as error:', duplicate.content[0].text);

const listed = result(await rpc('tools/call', {
  name: 'get_invoices',
  arguments: { limit: 5 },
}));
assert.ok(listed.structuredContent.invoices.length > 0);
console.log('get_invoices:', listed.content[0].text);

const updated = result(await rpc('tools/call', {
  name: 'update_invoice',
  arguments: { invoiceId, description: 'Updated via MCP smoke test.' },
}));
assert.equal(updated.structuredContent.invoice.description, 'Updated via MCP smoke test.');
console.log('update_invoice:', updated.content[0].text);

const rejectTarget = result(await rpc('tools/call', {
  name: 'create_invoice',
  arguments: {
    vendorName: 'Reject Smoke Vendor',
    description: 'Invoice created to verify rejection',
    amount: '1250.00',
    currency: 'INR',
    dueDate: '2026-12-20',
  },
}));
const rejected = result(await rpc('tools/call', {
  name: 'reject_invoice',
  arguments: {
    invoiceId: rejectTarget.structuredContent.invoice.id,
    comments: 'Rejected via MCP smoke test.',
  },
}));
assert.equal(rejected.structuredContent.invoice.status, 'REJECTED');
console.log('reject_invoice:', rejected.content[0].text);

const stats = result(await rpc('tools/call', { name: 'get_dashboard_stats', arguments: {} }));
assert.ok(stats.structuredContent.stats.totalInvoices > 0);
console.log('stats:', stats.content[0].text.slice(0, 300));
console.log('MCP smoke test passed against real backend data.');
