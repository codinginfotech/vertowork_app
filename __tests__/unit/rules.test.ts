/**
 * Business rules shared with the website: contact-details filter, client-name
 * privacy, currency formatting, agency permission metadata.
 */
import { filterMessage } from '../../src/utils/messageFilter';
import { getPrivacyAwareName, getInitials } from '../../src/utils/chatUtils';
import { formatBudget, getCurrencySymbol } from '../../src/utils/currency';
import {
  AGENCY_DOC_TYPES,
  AGENCY_PERMISSIONS,
  PERMISSION_INFO,
  ROLE_DEFAULTS,
  apiErrorText,
} from '../../src/api/agencyApi';

describe('filterMessage (no contact details in chat)', () => {
  it.each([
    ['mail me at john.doe@gmail.com', 'email addresses'],
    ['call +91 98765 43210', 'contact numbers'],
    ['join https://meet.google.com/abc-defg-hij', 'meeting links'],
  ])('blocks %s', (text, what) => {
    const r = filterMessage(text);
    expect(r.blocked).toBe(true);
    if (r.blocked) expect(r.reason.startsWith(`Sharing ${what}`)).toBe(true);
  });

  it.each(['Hello, can you start on Monday?', 'Budget is 5000', 'see https://example.com/docs', ''])(
    'allows %s',
    text => {
      expect(filterMessage(text).blocked).toBe(false);
    },
  );
});

describe('client-name privacy (freelancers see initials only)', () => {
  const client = { name: 'Asha Rao', role: 'client' };
  it('freelancer sees initials', () => {
    expect(getPrivacyAwareName(client, 'freelancer')).toBe('A R');
    expect(getPrivacyAwareName({ name: 'Madonna', role: 'client' }, 'freelancer')).toBe('M');
  });
  it('client and other roles see the full name', () => {
    expect(getPrivacyAwareName(client, 'client')).toBe('Asha Rao');
    expect(getPrivacyAwareName({ name: 'Ravi K', role: 'freelancer' }, 'freelancer')).toBe('Ravi K');
  });
  it('missing user', () => {
    expect(getPrivacyAwareName(null, 'client')).toBe('User');
  });
  it('getInitials', () => {
    expect(getInitials('asha rao')).toBe('AR');
    expect(getInitials('x')).toBe('X');
  });
});

describe('currency (a job without one is INR, as on the server)', () => {
  it('symbols', () => {
    expect(getCurrencySymbol('INR')).toBe('₹');
    expect(getCurrencySymbol('usd')).toBe('$');
    expect(getCurrencySymbol(undefined)).toBe('₹');
    expect(getCurrencySymbol('AED')).toBe('AED');
  });
  it('formatBudget falls back to INR and handles empty budgets', () => {
    expect(formatBudget(null)).toBe('Not specified');
    expect(formatBudget('')).toBe('Not specified');
    expect(formatBudget(1500)).toMatch(/^₹1[,.]?500$/);
    expect(formatBudget(1500, 'INR')).toMatch(/^₹1[,.]?500$/);
  });
});

describe('agency rules mirrored from the backend', () => {
  it('has the 9 permissions, each with a label', () => {
    expect(AGENCY_PERMISSIONS).toHaveLength(9);
    for (const p of AGENCY_PERMISSIONS) expect(PERMISSION_INFO[p].label).toBeTruthy();
  });
  it('role defaults match src/lib/agencies.ts', () => {
    expect(ROLE_DEFAULTS.member).toEqual(['message_clients', 'view_jobs']);
    expect(ROLE_DEFAULTS.admin).toHaveLength(7);
    expect(ROLE_DEFAULTS.admin).not.toContain('manage_payments');
    expect(ROLE_DEFAULTS.admin).not.toContain('manage_documents');
  });
  it('GSTIN is required and validated', () => {
    const gst = AGENCY_DOC_TYPES.find(t => t.value === 'gst')!;
    expect(gst.number?.required).toBe(true);
    expect(gst.number?.pattern?.test('23ABCDE1234F1Z8')).toBe(true);
    expect(gst.number?.pattern?.test('BADGST')).toBe(false);
  });
  it('apiErrorText prefers the server message', () => {
    expect(apiErrorText({ status: 403, data: { error: 'No permission' } }, 'fallback')).toBe('No permission');
    expect(apiErrorText({ status: 500, data: {} }, 'fallback')).toBe('fallback');
    expect(apiErrorText({ message: 'Network Error' }, 'fallback')).toBe('Network Error');
  });
});
