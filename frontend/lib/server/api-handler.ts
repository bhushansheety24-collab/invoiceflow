import 'reflect-metadata';
import { BadRequestException, NotFoundException, ValidationPipe, type Type } from '@nestjs/common';
import { toErrorResponse } from '../../../backend/src/common/error-envelope';
import { DashboardService } from '../../../backend/src/dashboard/dashboard.service';
import {
  CreateInvoiceDto,
  DecisionDto,
  QueryApprovalsDto,
  QueryInvoicesDto,
  UpdateInvoiceDto,
} from '../../../backend/src/invoices/dto/invoice.dto';
import { InvoicesService } from '../../../backend/src/invoices/invoices.service';
import { PrismaService } from '../../../backend/src/prisma/prisma.service';
import { UpdateSettingsDto } from '../../../backend/src/settings/dto/settings.dto';
import { SettingsService } from '../../../backend/src/settings/settings.service';

// Runs the backend's own services inside the Next.js server, so the dashboard
// talks to the database directly and does not depend on the Render service.

// Same options as backend/src/main.ts.
const validation = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: false },
});

function createServices(databaseUrl: string) {
  const url = new URL(databaseUrl);
  // A suspended Neon database can take longer to wake than Prisma's 5s default.
  if (!url.searchParams.has('connect_timeout')) url.searchParams.set('connect_timeout', '15');
  const prisma = new PrismaService({ datasourceUrl: url.toString() });
  return {
    invoices: new InvoicesService(prisma),
    dashboard: new DashboardService(prisma),
    settings: new SettingsService(prisma),
  };
}

type Services = ReturnType<typeof createServices>;

// Kept on globalThis so dev hot reloads do not open a new connection pool each time.
const store = globalThis as typeof globalThis & { invoiceflowServices?: Services };

function parseQuery<T>(request: Request, dto: Type<T>): Promise<T> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return validation.transform(query, { type: 'query', metatype: dto });
}

async function parseBody<T>(request: Request, dto: Type<T>): Promise<T> {
  const text = await request.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new BadRequestException('Request body is not valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object.');
  }
  return validation.transform(body, { type: 'body', metatype: dto });
}

async function dispatch(request: Request, path: string[], services: Services): Promise<unknown> {
  const { invoices, dashboard, settings } = services;
  const [resource, id, action] = path;
  const route = `${request.method} ${resource}/${path.length}`;

  switch (route) {
    case 'GET invoices/1':
      return invoices.findAll(await parseQuery(request, QueryInvoicesDto));
    case 'POST invoices/1':
      return invoices.create(await parseBody(request, CreateInvoiceDto));
    case 'GET invoices/2':
      return invoices.findOne(id);
    case 'PATCH invoices/2':
      return invoices.update(id, await parseBody(request, UpdateInvoiceDto));
    case 'DELETE invoices/2':
      return invoices.remove(id);
    case 'POST invoices/3':
      if (action === 'approve') return invoices.decide(id, await parseBody(request, DecisionDto), 'APPROVED');
      if (action === 'reject') return invoices.decide(id, await parseBody(request, DecisionDto), 'REJECTED');
      break;
    case 'GET approvals/1':
      return invoices.findApprovals((await parseQuery(request, QueryApprovalsDto)).invoiceId);
    case 'GET dashboard/2':
      if (id === 'stats') return dashboard.getStats();
      break;
    case 'GET settings/1':
      return settings.get();
    case 'PATCH settings/1':
      return settings.update(await parseBody(request, UpdateSettingsDto));
  }
  throw new NotFoundException(`Cannot ${request.method} /${path.join('/')}`);
}

export async function handleApiRequest(request: Request, path: string[]): Promise<Response> {
  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    return Response.json(
      {
        success: false,
        error: { code: 'CONFIG_ERROR', message: 'DATABASE_URL is not configured on the frontend server.' },
      },
      { status: 500 },
    );
  }

  try {
    store.invoiceflowServices ??= createServices(databaseUrl);
    const data = await dispatch(request, path, store.invoiceflowServices);
    return Response.json(
      { success: true, data },
      { status: request.method === 'POST' ? 201 : 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const { status, body } = toErrorResponse(error, console);
    return Response.json(body, { status });
  }
}
