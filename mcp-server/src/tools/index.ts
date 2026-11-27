import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { BackendClient, BackendError } from '../backend/client';

const money = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/, 'Use a decimal string with at most 2 fractional digits, e.g. "45000.00".')
  .refine((value) => {
    const [whole, fraction = ''] = value.split('.');
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    // Match the backend DECIMAL(14,2) column.
    return cents > 0n && BigInt(whole) <= 999_999_999_999n;
  }, 'Amount must be greater than zero and fit DECIMAL(14,2) (max 999999999999.99).');

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Date is not a real calendar date.');

const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code such as INR or USD.');

const invoiceId = z.string().trim().min(1, 'invoiceId is required.');

const createSchema = z
  .object({
    vendorName: z.string().trim().min(1).max(255),
    description: z.string().trim().min(1).max(2000),
    amount: money,
    currency: currency.default('INR'),
    dueDate: isoDate,
  })
  .strict();

const listSchema = z
  .object({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAID']).optional(),
    vendorName: z.string().trim().max(255).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const byIdSchema = z.object({ invoiceId }).strict();

const updateSchema = z
  .object({
    invoiceId,
    vendorName: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    amount: money.optional(),
    dueDate: isoDate.optional(),
  })
  .strict();

const decisionSchema = z
  .object({
    invoiceId,
    comments: z.string().trim().max(1000).optional(),
  })
  .strict();

const emptySchema = z.object({}).strict();

interface JsonSchemaObject {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties: false;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: JsonSchemaObject;
  schema: z.ZodTypeAny;
  execute: (args: never) => Promise<CallToolResult>;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  vendorName: string;
  description: string;
  amount: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: string;
  isDemo: boolean;
}

interface PaginatedInvoices {
  items: Invoice[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

function success(payload: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

export function failure(error: unknown): CallToolResult {
  const detail =
    error instanceof BackendError
      ? {
          code: error.code,
          message: error.message,
          status: error.status,
          ...(error.details === undefined ? {} : { details: error.details }),
        }
      : error instanceof z.ZodError
        ? {
            code: 'VALIDATION_ERROR',
            message: 'Invalid tool arguments.',
            details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
          }
        : {
            code: 'TOOL_ERROR',
            message: error instanceof Error ? error.message : String(error),
          };
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: detail }, null, 2) }],
    structuredContent: { error: detail },
  };
}

function invoiceText(invoice: Invoice): string {
  return `${invoice.vendorName} · ${invoice.currency} ${invoice.amount} · due ${invoice.dueDate} · ${invoice.status} (${invoice.invoiceNumber})`;
}

export function createTools(client: BackendClient): ToolDefinition[] {
  return [
    {
      name: 'create_invoice',
      description:
        'Create a real vendor invoice in InvoiceFlow. Amount must be a decimal string, never a floating-point number. Returns the saved invoice with its ID and PENDING status.',
      inputSchema: {
        type: 'object',
        properties: {
          vendorName: { type: 'string', minLength: 1, maxLength: 255 },
          description: { type: 'string', minLength: 1, maxLength: 2000 },
          amount: { type: 'string', pattern: '^(?:0|[1-9]\\d*)(?:\\.\\d{1,2})?$' },
          currency: { type: 'string', pattern: '^[A-Z]{3}$', default: 'INR' },
          dueDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        },
        required: ['vendorName', 'description', 'amount', 'dueDate'],
        additionalProperties: false,
      },
      schema: createSchema,
      execute: (async (raw: never) => {
        const args = createSchema.parse(raw);
        const invoice = await client.call<Invoice>('/invoices', {
          method: 'POST',
          body: {
            vendorName: args.vendorName,
            description: args.description,
            amount: args.amount,
            currency: args.currency,
            dueDate: args.dueDate,
          },
        });
        return success({
          message: `Created invoice ${invoice.invoiceNumber}: ${invoiceText(invoice)}`,
          invoice,
        });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'get_invoices',
      description:
        'List real invoices from InvoiceFlow with optional status/vendor filters and a result limit. Returns the invoices and pagination metadata.',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['PENDING', 'APPROVED', 'REJECTED', 'PAID'] },
          vendorName: { type: 'string', maxLength: 255 },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
        additionalProperties: false,
      },
      schema: listSchema,
      execute: (async (raw: never) => {
        const args = listSchema.parse(raw);
        const result = await client.call<PaginatedInvoices>('/invoices', {
          query: { status: args.status, vendorName: args.vendorName, limit: args.limit },
        });
        return success({
          message:
            result.items.length === 0
              ? 'No invoices matched those filters.'
              : `Found ${result.meta.total} invoice(s); showing ${result.items.length}.`,
          invoices: result.items,
          pagination: result.meta,
        });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'get_invoice_by_id',
      description: 'Retrieve one real invoice and its approval history by InvoiceFlow invoice ID.',
      inputSchema: {
        type: 'object',
        properties: { invoiceId: { type: 'string', minLength: 1 } },
        required: ['invoiceId'],
        additionalProperties: false,
      },
      schema: byIdSchema,
      execute: (async (raw: never) => {
        const args = byIdSchema.parse(raw);
        const invoice = await client.call<Invoice & { approvals?: unknown[] }>(
          `/invoices/${encodeURIComponent(args.invoiceId)}`,
        );
        return success({ message: `Invoice ${invoice.invoiceNumber}: ${invoiceText(invoice)}`, invoice });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'update_invoice',
      description:
        'Update an existing real invoice. Supply at least one editable field: vendorName, description, amount or dueDate. Paid invoices cannot be edited.',
      inputSchema: {
        type: 'object',
        properties: {
          invoiceId: { type: 'string', minLength: 1 },
          vendorName: { type: 'string', minLength: 1, maxLength: 255 },
          description: { type: 'string', minLength: 1, maxLength: 2000 },
          amount: { type: 'string', pattern: '^(?:0|[1-9]\\d*)(?:\\.\\d{1,2})?$' },
          dueDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        },
        required: ['invoiceId'],
        additionalProperties: false,
      },
      schema: updateSchema,
      execute: (async (raw: never) => {
        const args = updateSchema.parse(raw);
        const { invoiceId, ...changes } = args;
        const body = Object.fromEntries(
          Object.entries(changes).filter(([, value]) => value !== undefined),
        );
        if (Object.keys(body).length === 0) {
          throw new BackendError(400, 'VALIDATION_ERROR', 'Provide at least one field to update.');
        }
        const invoice = await client.call<Invoice>(`/invoices/${encodeURIComponent(invoiceId)}`, {
          method: 'PATCH',
          body,
        });
        return success({ message: `Updated invoice ${invoice.invoiceNumber}.`, invoice });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'approve_invoice',
      description:
        'Approve a PENDING invoice in InvoiceFlow. Records a real approval decision and changes the invoice status to APPROVED.',
      inputSchema: {
        type: 'object',
        properties: {
          invoiceId: { type: 'string', minLength: 1 },
          comments: { type: 'string', maxLength: 1000 },
        },
        required: ['invoiceId'],
        additionalProperties: false,
      },
      schema: decisionSchema,
      execute: (async (raw: never) => {
        const args = decisionSchema.parse(raw);
        const invoice = await client.call<Invoice>(
          `/invoices/${encodeURIComponent(args.invoiceId)}/approve`,
          { method: 'POST', body: { comments: args.comments ?? '' } },
        );
        return success({ message: `Approved invoice ${invoice.invoiceNumber}.`, invoice });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'reject_invoice',
      description:
        'Reject a PENDING invoice in InvoiceFlow. Records a real approval decision and changes the invoice status to REJECTED.',
      inputSchema: {
        type: 'object',
        properties: {
          invoiceId: { type: 'string', minLength: 1 },
          comments: { type: 'string', maxLength: 1000 },
        },
        required: ['invoiceId'],
        additionalProperties: false,
      },
      schema: decisionSchema,
      execute: (async (raw: never) => {
        const args = decisionSchema.parse(raw);
        const invoice = await client.call<Invoice>(
          `/invoices/${encodeURIComponent(args.invoiceId)}/reject`,
          { method: 'POST', body: { comments: args.comments ?? '' } },
        );
        return success({ message: `Rejected invoice ${invoice.invoiceNumber}.`, invoice });
      }) as ToolDefinition['execute'],
    },
    {
      name: 'get_dashboard_stats',
      description:
        'Read real invoice counts, outstanding totals grouped by currency, status breakdown, monthly overview and recent invoices.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      schema: emptySchema,
      execute: (async () => {
        const stats = await client.call<Record<string, unknown>>('/dashboard/stats');
        return success({ message: 'Current InvoiceFlow dashboard statistics.', stats });
      }) as ToolDefinition['execute'],
    },
  ];
}
