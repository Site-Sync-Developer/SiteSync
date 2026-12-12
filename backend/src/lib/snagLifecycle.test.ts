import assert from 'node:assert/strict';
import { createHmac } from 'crypto';
import { describe, it } from 'node:test';
import { deliverPortalWebhook, signPortalWebhookBody, type PortalWebhookEnvelope } from './portalWebhook';
import {
  appendReopenNote,
  canDeleteSnag,
  canManageSnagSignOff,
  normalizeBeforePhotos,
  snagOutstandingCount,
  snagWebhookData,
  summarizeSnagStatuses,
  transitionSnag,
  type SnagPortalSource,
} from './snagLifecycle';

const SECRET = 'snag-test-secret';
const URL = 'https://portal.example/functions/v1/sitesync-webhook';

function sample(overrides: Partial<SnagPortalSource> = {}): SnagPortalSource {
  return {
    id: 'snag-1',
    projectId: 'project-4',
    title: 'Chipped skirting in Plot 4 hallway',
    status: 'open',
    priority: 'medium',
    location: 'Plot 4 — Kitchen / First floor',
    raisedById: 'user-1',
    photoUrls: ['https://cdn.example/before.jpg'],
    beforePhotoUrl: 'https://cdn.example/before.jpg',
    ...overrides,
  };
}

describe('snag lifecycle', () => {
  it('lets site staff move an open snag into progress and then mark it fixed', () => {
    const started = transitionSnag('open', 'patch_status', 'in_progress');
    assert.deepEqual(started, { ok: true, status: 'in_progress' });
    const fixed = transitionSnag('in_progress', 'fix');
    assert.deepEqual(fixed, { ok: true, status: 'fixed' });
    const fromOpen = transitionSnag('open', 'fix');
    assert.deepEqual(fromOpen, { ok: true, status: 'fixed' });
  });

  it('refuses to skip the fix step or to patch a closed snag', () => {
    assert.equal(transitionSnag('open', 'sign_off').ok, false);
    assert.equal(transitionSnag('in_progress', 'sign_off').ok, false);
    assert.equal(transitionSnag('open', 'patch_status', 'fixed').ok, false);
    assert.equal(transitionSnag('open', 'patch_status', 'signed_off').ok, false);
    assert.equal(transitionSnag('fixed', 'patch_status', 'in_progress').ok, false);
    assert.equal(transitionSnag('signed_off', 'fix').ok, false);
    assert.equal(transitionSnag('fixed', 'fix').ok, false);
    assert.equal(transitionSnag('open', 'reopen').ok, false);
    assert.equal(transitionSnag('in_progress', 'reopen').ok, false);
  });

  it('signs off only a fixed snag and reopens fixed or signed-off snags to open', () => {
    assert.deepEqual(transitionSnag('fixed', 'sign_off'), { ok: true, status: 'signed_off' });
    assert.equal(transitionSnag('signed_off', 'sign_off').ok, false);
    assert.deepEqual(transitionSnag('fixed', 'reopen'), { ok: true, status: 'open' });
    assert.deepEqual(transitionSnag('signed_off', 'reopen'), { ok: true, status: 'open' });
  });

  it('counts each status and treats open plus in progress as the outstanding badge', () => {
    const summary = summarizeSnagStatuses(['open', 'open', 'in_progress', 'fixed', 'signed_off']);
    assert.deepEqual(summary, { open: 2, inProgress: 1, fixed: 1, signedOff: 1, total: 5 });
    assert.equal(snagOutstandingCount(summary), 3);
  });

  it('keeps the primary before photo and the rest of the before-photo list', () => {
    const photos = normalizeBeforePhotos(' https://cdn.example/a.jpg ', [
      'https://cdn.example/a.jpg',
      ' https://cdn.example/b.jpg ',
      '',
    ]);
    assert.deepEqual(photos, {
      beforePhotoUrl: 'https://cdn.example/a.jpg',
      photoUrls: ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'],
    });
  });

  it('limits sign-off to managers and delete to admins', () => {
    assert.equal(canManageSnagSignOff('supervisor'), true);
    assert.equal(canManageSnagSignOff('admin'), true);
    assert.equal(canManageSnagSignOff('staff'), false);
    assert.equal(canDeleteSnag('admin'), true);
    assert.equal(canDeleteSnag('superadmin'), true);
    assert.equal(canDeleteSnag('supervisor'), false);
    assert.equal(canDeleteSnag('staff'), false);
  });

  it('appends a reopen reason without dropping the earlier sign-off note', () => {
    assert.equal(appendReopenNote('Looks good', 'Skirting still chipped'), 'Looks good\nReopened: Skirting still chipped');
    assert.equal(appendReopenNote(null, '  '), null);
    assert.equal(appendReopenNote(null, 'Try again'), 'Reopened: Try again');
  });
});

describe('snag portal webhook payload', () => {
  it('builds a stable payload and omits blank optional fields', () => {
    const data = snagWebhookData(
      sample({
        location: '  ',
        description: null,
        assignedToId: 'user-9',
        dueDate: '2026-12-18T00:00:00.000Z',
        afterPhotoUrl: '',
      })
    );
    assert.deepEqual(data, {
      id: 'snag-1',
      projectId: 'project-4',
      title: 'Chipped skirting in Plot 4 hallway',
      status: 'open',
      priority: 'medium',
      raisedById: 'user-1',
      assignedToId: 'user-9',
      dueDate: '2026-12-18T00:00:00.000Z',
      beforePhotoUrl: 'https://cdn.example/before.jpg',
      photoUrls: ['https://cdn.example/before.jpg'],
    });
    assert.equal('location' in data, false);
    assert.equal('afterPhotoUrl' in data, false);
    assert.equal(JSON.stringify(data).includes(SECRET), false);
  });

  it('signs snag.created, snag.fixed, and snag.signed_off with the shared secret', async () => {
    const events = ['snag.created', 'snag.updated', 'snag.fixed', 'snag.signed_off', 'snag.reopened'] as const;
    const seen: string[] = [];
    const fetchImpl: typeof fetch = async (_input, init) => {
      const raw = String(init?.body);
      const signature = new Headers(init?.headers).get('X-SiteSync-Signature');
      assert.equal(signature, signPortalWebhookBody(raw, SECRET));
      const expected = createHmac('sha256', SECRET).update(Buffer.from(raw, 'utf8')).digest('hex');
      assert.equal(signature, `sha256=${expected}`);
      seen.push(JSON.parse(raw).event);
      return new Response(null, { status: 204 });
    };

    for (const event of events) {
      const envelope: PortalWebhookEnvelope = {
        event,
        companyId: 'co-1',
        data: snagWebhookData(
          sample({
            status: event === 'snag.fixed' ? 'fixed' : event === 'snag.signed_off' ? 'signed_off' : 'open',
            fixedAt: event === 'snag.fixed' ? '2026-12-11T15:00:00.000Z' : null,
            afterPhotoUrl: event === 'snag.fixed' ? 'https://cdn.example/after.jpg' : null,
            fixNotes: event === 'snag.fixed' ? 'Replaced the length' : null,
            signedOffAt: event === 'snag.signed_off' ? '2026-12-11T16:00:00.000Z' : null,
            signOffNotes: event === 'snag.reopened' ? 'Reopened: Still chipped' : null,
          })
        ),
      };
      await deliverPortalWebhook(envelope, {
        env: { PORTAL_WEBHOOK_URL: URL, PORTAL_WEBHOOK_SECRET: SECRET },
        fetchImpl,
      });
    }
    assert.deepEqual(seen, [...events]);
  });

  it('does not call the portal when the webhook URL or secret is unset', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(null, { status: 204 });
    };
    await deliverPortalWebhook(
      { event: 'snag.created', companyId: 'co-1', data: snagWebhookData(sample()) },
      { env: {}, fetchImpl }
    );
    assert.equal(calls, 0);
  });
});
