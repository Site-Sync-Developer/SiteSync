import assert from 'node:assert/strict';
import { createHmac } from 'crypto';
import { afterEach, describe, it } from 'node:test';
import {
  deliverPortalWebhook,
  notifyProjectChange,
  notifyTimesheetChange,
  projectWebhookData,
  schedulePortalWebhook,
  signPortalWebhookBody,
  timesheetWebhookData,
  type PortalWebhookEnvelope,
} from './portalWebhook';

const SECRET = 'test-secret';
const URL = 'https://portal.example/functions/v1/sitesync-webhook';

const FROZEN_BODY =
  '{"event":"project.created","companyId":"co-1","data":{"id":"p1","name":"Roof"}}';
const FROZEN_HEX = '41829efe699241cbd37c4e93b7a0f0077c7da46dc4a5385ae2870c20e27e2f2c';

function configuredEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    PORTAL_WEBHOOK_URL: URL,
    PORTAL_WEBHOOK_SECRET: SECRET,
    ...overrides,
  };
}

describe('signPortalWebhookBody', () => {
  it('returns sha256=<lowercase hex HMAC-SHA256 of the exact UTF-8 body>', () => {
    const signed = signPortalWebhookBody(FROZEN_BODY, SECRET);
    assert.equal(signed, `sha256=${FROZEN_HEX}`);
    assert.match(signed, /^sha256=[0-9a-f]+$/);

    const utf8 = Buffer.from(FROZEN_BODY, 'utf8');
    const independent = createHmac('sha256', SECRET).update(utf8).digest('hex');
    assert.equal(signed, `sha256=${independent}`);
  });

  it('signs the raw string, including a different unicode body', () => {
    const body = '{"name":"Café"}';
    const signed = signPortalWebhookBody(body, SECRET);
    const expected = createHmac('sha256', SECRET).update(Buffer.from(body, 'utf8')).digest('hex');
    assert.equal(signed, `sha256=${expected}`);
    assert.notEqual(signed, signPortalWebhookBody('{"name":"Cafe"}', SECRET));
  });
});

describe('deliverPortalWebhook', () => {
  const warnings: string[] = [];
  const log = (message: string) => {
    warnings.push(message);
  };

  afterEach(() => {
    warnings.length = 0;
  });

  it('is a silent no-op when the URL or secret is missing or blank', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(null, { status: 204 });
    };
    const envelope: PortalWebhookEnvelope = {
      event: 'project.created',
      companyId: 'co-1',
      data: { id: 'p1', name: 'Roof' },
    };
    const cases: NodeJS.ProcessEnv[] = [
      {},
      { PORTAL_WEBHOOK_URL: URL },
      { PORTAL_WEBHOOK_SECRET: SECRET },
      { PORTAL_WEBHOOK_URL: '', PORTAL_WEBHOOK_SECRET: SECRET },
      { PORTAL_WEBHOOK_URL: '   ', PORTAL_WEBHOOK_SECRET: SECRET },
      { PORTAL_WEBHOOK_URL: URL, PORTAL_WEBHOOK_SECRET: '' },
      { PORTAL_WEBHOOK_URL: URL, PORTAL_WEBHOOK_SECRET: '   ' },
    ];
    for (const env of cases) {
      await deliverPortalWebhook(envelope, { env, fetchImpl, log });
    }
    assert.equal(calls, 0);
    assert.deepEqual(warnings, []);
  });

  it('POSTs the JSON envelope with the HMAC header and does not log the secret', async () => {
    const project = {
      id: 'p1',
      name: 'Sp1140 - Roof',
      companyId: 'co-1',
      jobNumber: 'Sp1140',
      address: '1 High Street, London SW1A 1AA',
      deletedAt: null,
      archived: false,
      completed: false,
    };
    const envelope: PortalWebhookEnvelope = {
      event: 'project.created',
      companyId: project.companyId,
      data: projectWebhookData(project),
    };

    let captured: { url: string; init: RequestInit } | undefined;
    const fetchImpl: typeof fetch = async (input, init) => {
      captured = { url: String(input), init: init ?? {} };
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    await deliverPortalWebhook(envelope, { env: configuredEnv(), fetchImpl, log });

    assert.ok(captured);
    assert.equal(captured.url, URL);
    assert.equal(captured.init.method, 'POST');
    const headers = captured.init.headers as Record<string, string>;
    assert.equal(headers['Content-Type'], 'application/json');
    const rawBody = String(captured.init.body);
    assert.equal(headers['X-SiteSync-Signature'], signPortalWebhookBody(rawBody, SECRET));
    assert.equal(headers['X-SiteSync-Signature'], `sha256=${createHmac('sha256', SECRET).update(rawBody, 'utf8').digest('hex')}`);
    assert.deepEqual(JSON.parse(rawBody), {
      event: 'project.created',
      companyId: 'co-1',
      data: {
        id: 'p1',
        name: 'Sp1140 - Roof',
        jobNumber: 'Sp1140',
        address: '1 High Street, London SW1A 1AA',
        status: 'active',
      },
    });
    assert.equal(captured.init.signal instanceof AbortSignal, true);
    assert.deepEqual(warnings, []);
    assert.equal(rawBody.includes(SECRET), false);
  });

  it('sends timesheet fields, including worker identity and ISO timestamps', async () => {
    const entry = {
      id: 't1',
      userId: 'u1',
      projectId: 'p1',
      signInAt: new Date('2026-12-11T09:00:00.000Z'),
      signOutAt: new Date('2026-12-11T17:30:00.000Z'),
      approvedAt: new Date('2026-12-11T18:00:00.000Z'),
      user: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', companyId: 'co-1' },
    };
    let rawBody = '';
    const fetchImpl: typeof fetch = async (_input, init) => {
      rawBody = String(init?.body ?? '');
      return new Response(null, { status: 204 });
    };
    await deliverPortalWebhook(
      {
        event: 'timesheet.updated',
        companyId: 'co-1',
        data: timesheetWebhookData(entry),
      },
      { env: configuredEnv(), fetchImpl, log }
    );
    assert.deepEqual(JSON.parse(rawBody), {
      event: 'timesheet.updated',
      companyId: 'co-1',
      data: {
        id: 't1',
        userId: 'u1',
        projectId: 'p1',
        signInAt: '2026-12-11T09:00:00.000Z',
        signOutAt: '2026-12-11T17:30:00.000Z',
        approvedAt: '2026-12-11T18:00:00.000Z',
        workerName: 'Ada Lovelace',
        workerEmail: 'ada@example.com',
      },
    });
    assert.deepEqual(warnings, []);
  });

  it('omits optional timesheet fields when the user and clock-out are absent', () => {
    const data = timesheetWebhookData({
      id: 't2',
      userId: 'u2',
      projectId: 'p2',
      signInAt: new Date('2026-12-11T08:00:00.000Z'),
      signOutAt: null,
      approvedAt: null,
      user: null,
    });
    assert.deepEqual(data, {
      id: 't2',
      userId: 'u2',
      projectId: 'p2',
      signInAt: '2026-12-11T08:00:00.000Z',
    });
  });

  it('maps soft-delete and archive onto project.updated data', () => {
    const deletedAt = new Date('2026-12-11T12:00:00.000Z');
    assert.equal(
      projectWebhookData({
        id: 'p9',
        name: 'Archived job',
        companyId: 'co-1',
        jobNumber: '  ',
        address: '',
        archived: true,
        completed: true,
      }).status,
      'archived'
    );
    assert.deepEqual(
      projectWebhookData({
        id: 'p9',
        name: 'Gone',
        companyId: 'co-1',
        deletedAt,
        archived: true,
        completed: true,
      }),
      {
        id: 'p9',
        name: 'Gone',
        status: 'deleted',
        deletedAt: '2026-12-11T12:00:00.000Z',
      }
    );
  });

  it('logs a warning and resolves when the portal returns a non-2xx status', async () => {
    const fetchImpl: typeof fetch = async () => new Response('nope', { status: 503 });
    await deliverPortalWebhook(
      { event: 'project.updated', companyId: 'co-1', data: { id: 'p1', name: 'Roof' } },
      { env: configuredEnv(), fetchImpl, log }
    );
    assert.deepEqual(warnings, ['[portal-webhook] project.updated delivery failed: HTTP 503']);
    assert.equal(warnings.join('\n').includes(SECRET), false);
  });

  it('logs a warning and resolves when the network request throws', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new Error('connect ECONNREFUSED');
    };
    await deliverPortalWebhook(
      { event: 'timesheet.created', companyId: 'co-1', data: { id: 't1' } },
      { env: configuredEnv(), fetchImpl, log }
    );
    assert.deepEqual(warnings, [
      '[portal-webhook] timesheet.created delivery failed: connect ECONNREFUSED',
    ]);
    assert.equal(warnings.join('\n').includes(SECRET), false);
  });

  it('resolves when the request times out', async () => {
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error('missing AbortSignal'));
          return;
        }
        // AbortSignal.timeout does not keep the event loop alive on its own.
        const timer = setTimeout(() => reject(new Error('timed out waiting for abort')), 1000);
        const onAbort = () => {
          clearTimeout(timer);
          const reason = signal.reason;
          reject(reason instanceof Error ? reason : new Error('aborted'));
        };
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      });
    await deliverPortalWebhook(
      { event: 'project.updated', companyId: 'co-1', data: { id: 'p1' } },
      { env: configuredEnv(), fetchImpl, log, timeoutMs: 30 }
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^\[portal-webhook\] project\.updated delivery failed: /);
    assert.equal(warnings[0].includes(SECRET), false);
  });
});

describe('schedulePortalWebhook', () => {
  it('returns before a slow delivery finishes', async () => {
    const prevUrl = process.env.PORTAL_WEBHOOK_URL;
    const prevSecret = process.env.PORTAL_WEBHOOK_SECRET;
    const prevFetch = globalThis.fetch;
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    process.env.PORTAL_WEBHOOK_URL = URL;
    process.env.PORTAL_WEBHOOK_SECRET = SECRET;
    globalThis.fetch = (() =>
      new Promise((resolve) => {
        void gate.then(() => resolve(new Response(null, { status: 204 })));
      })) as typeof fetch;
    try {
      const started = Date.now();
      schedulePortalWebhook({
        event: 'project.created',
        companyId: 'co-1',
        data: { id: 'p1', name: 'Roof' },
      });
      assert.ok(Date.now() - started < 50);
    } finally {
      release?.();
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (prevUrl === undefined) delete process.env.PORTAL_WEBHOOK_URL;
      else process.env.PORTAL_WEBHOOK_URL = prevUrl;
      if (prevSecret === undefined) delete process.env.PORTAL_WEBHOOK_SECRET;
      else process.env.PORTAL_WEBHOOK_SECRET = prevSecret;
      globalThis.fetch = prevFetch;
    }
  });
});

describe('notify helpers', () => {
  const warnings: string[] = [];
  const originalWarn = console.warn;

  afterEach(() => {
    warnings.length = 0;
    console.warn = originalWarn;
  });

  it('skips timesheet delivery when no company id is available', () => {
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '));
    };
    notifyTimesheetChange('timesheet.created', {
      id: 't1',
      userId: 'u1',
      projectId: 'p1',
      signInAt: new Date('2026-12-11T09:00:00.000Z'),
    });
    assert.deepEqual(warnings, ['[portal-webhook] timesheet.created skipped: missing companyId']);
  });

  it('skips project delivery when company id is blank', () => {
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '));
    };
    notifyProjectChange('project.updated', {
      id: 'p1',
      name: 'Roof',
      companyId: '   ',
    });
    assert.deepEqual(warnings, ['[portal-webhook] project.updated skipped: missing companyId']);
  });
});
