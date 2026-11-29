/**
 * Demo-aware Prisma client.
 *
 * The demo company is seeded from a fixed dataset and must survive being poked
 * at by anyone who clicks "try the demo", so every write that targets it is
 * refused. Reads pass straight through.
 *
 * This used to be a hand-written class with one hard-coded property per model,
 * each repeating the same eight-line read/write block. Every model added to the
 * schema therefore had to be remembered here too, and twice it was not: the
 * missing property surfaced as `Cannot read properties of undefined` from a
 * route that looked correct. A proxy covers every model the client exposes,
 * including ones added later.
 */

import { PrismaClient } from '@prisma/client';
import type { ApiError } from '../middleware/errorHandler.js';
import { DEMO_COMPANY_ID, isDemoCompany, clearDemoStore } from '../middleware/demo.middleware.js';

const prisma = new PrismaClient();

/**
 * Blocking a write to the demo company is a policy decision, not a crash. Thrown
 * as a plain Error it reached the error handler with no statusCode and surfaced
 * as a 500.
 */
function demoReadOnlyError(): ApiError {
  const error = new Error('Demo account is read-only') as ApiError;
  error.statusCode = 403;
  return error;
}

/** Operations that modify data and therefore need the demo guard. */
const WRITE_OPS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

/**
 * Work out which company a query is aimed at.
 *
 * Prisma arguments nest the company in different places depending on the model,
 * so this checks the shapes actually used by the routes before falling back to
 * the id prefix: everything in the demo dataset is seeded with a `demo-` id.
 */
function extractCompanyId(args: any): string | null {
  const direct =
    args?.where?.companyId ??
    args?.where?.company?.id ??
    args?.data?.companyId ??
    args?.where?.employee?.companyId ??
    args?.where?.job?.companyId ??
    args?.where?.department?.companyId;

  if (typeof direct === 'string') return direct;

  const demoScoped = (id: unknown) =>
    typeof id === 'string' && id.startsWith('demo-') ? DEMO_COMPANY_ID : null;

  return (
    demoScoped(args?.where?.id) ??
    demoScoped(args?.where?.employeeId) ??
    demoScoped(args?.where?.departmentId) ??
    demoScoped(args?.where?.jobId) ??
    demoScoped(args?.where?.employeeId_date?.employeeId) ??
    demoScoped(args?.data?.employeeId) ??
    demoScoped(args?.data?.jobId) ??
    null
  );
}

/**
 * `createMany` takes an array, so the company has to be found across all rows
 * rather than on a single `data` object.
 */
function touchesDemoCompany(args: any): boolean {
  if (Array.isArray(args?.data)) {
    return args.data.some((row: any) => isDemoCompany(null, extractCompanyId({ data: row })));
  }
  return isDemoCompany(null, extractCompanyId(args));
}

type ModelDelegate = Record<string, (...a: any[]) => any>;

const modelCache = new Map<string, ModelDelegate>();

function guardModel(name: string, delegate: ModelDelegate): ModelDelegate {
  const cached = modelCache.get(name);
  if (cached) return cached;

  const guarded = new Proxy(delegate, {
    get(target, op: string | symbol) {
      const original = (target as any)[op];
      if (typeof op !== 'string' || typeof original !== 'function') return original;
      if (!WRITE_OPS.has(op)) return original.bind(target);

      return (args: any, ..._rest: any[]) => {
        if (touchesDemoCompany(args)) throw demoReadOnlyError();
        return original.call(target, args);
      };
    },
  });

  modelCache.set(name, guarded);
  return guarded;
}

/**
 * The client the routes use. Behaves exactly like PrismaClient — including full
 * types, which the previous wrapper erased and which is why 125 `as any` casts
 * had accumulated at the call sites.
 */
export const demoPrisma: PrismaClient & { prisma: PrismaClient } = new Proxy(prisma, {
  get(target, prop: string | symbol, receiver) {
    // Escape hatch kept for callers that deliberately want the unguarded client.
    if (prop === 'prisma') return target;

    const value = Reflect.get(target, prop, receiver);

    // `$transaction`, `$connect` and the internals pass through — but bound to
    // the real client. Called off the proxy they would receive the proxy as
    // `this`, and Prisma reaches for internal state through it.
    if (typeof prop !== 'string' || prop.startsWith('$') || prop.startsWith('_')) {
      return typeof value === 'function' ? value.bind(target) : value;
    }
    if (!value || typeof value !== 'object') return value;
    if (typeof (value as any).findMany !== 'function') return value;

    return guardModel(prop, value as ModelDelegate);
  },
}) as PrismaClient & { prisma: PrismaClient };

export { prisma, clearDemoStore, demoReadOnlyError };
