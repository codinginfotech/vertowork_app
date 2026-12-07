/**
 * Chat rules shared with the website (vertowork_frontend/src/services/api/chat.ts).
 */
import {
  MESSAGE_CHANGE_WINDOW_MS,
  canChangeMessage,
  isEmojiOnly,
  newClientMsgId,
  resolveFileUrl,
  upsertMessage,
} from '../../src/utils/chatMessages';
import { API_BASE_URL } from '../../src/config/env';

const NOW = new Date('2026-12-08T10:00:00Z').getTime();
const msg = (over: Record<string, any> = {}) => ({
  _id: 'm1',
  senderId: 'me',
  messageType: 'text',
  content: 'hi',
  timestamp: new Date(NOW - 60_000).toISOString(),
  ...over,
});

describe('canChangeMessage (edit/delete within 5 minutes)', () => {
  it('lets the sender edit and delete their own text message inside the window', () => {
    expect(canChangeMessage(msg(), 'me', 'edit', NOW)).toBe(true);
    expect(canChangeMessage(msg(), 'me', 'delete', NOW)).toBe(true);
  });

  it('refuses after 5 minutes', () => {
    const old = msg({ timestamp: new Date(NOW - MESSAGE_CHANGE_WINDOW_MS - 1).toISOString() });
    expect(canChangeMessage(old, 'me', 'edit', NOW)).toBe(false);
    expect(canChangeMessage(old, 'me', 'delete', NOW)).toBe(false);
  });

  it("refuses someone else's message", () => {
    expect(canChangeMessage(msg(), 'other', 'edit', NOW)).toBe(false);
  });

  it('refuses deleted, sending, failed and unsaved messages', () => {
    expect(canChangeMessage(msg({ deletedAt: new Date().toISOString() }), 'me', 'delete', NOW)).toBe(false);
    expect(canChangeMessage(msg({ deliveryStatus: 'sending' }), 'me', 'edit', NOW)).toBe(false);
    expect(canChangeMessage(msg({ deliveryStatus: 'failed' }), 'me', 'edit', NOW)).toBe(false);
    expect(canChangeMessage(msg({ _id: undefined }), 'me', 'edit', NOW)).toBe(false);
  });

  it('files can be deleted but not edited; system messages neither', () => {
    const file = msg({ messageType: 'file' });
    expect(canChangeMessage(file, 'me', 'edit', NOW)).toBe(false);
    expect(canChangeMessage(file, 'me', 'delete', NOW)).toBe(true);
    const system = msg({ messageType: 'system' });
    expect(canChangeMessage(system, 'me', 'delete', NOW)).toBe(false);
  });

  it('agency inbox: only the team member who wrote it', () => {
    const agencyMsg = msg({ senderId: 'agency1', senderUserId: 'alice' });
    expect(canChangeMessage(agencyMsg, 'agency1', 'edit', NOW, 'alice')).toBe(true);
    expect(canChangeMessage(agencyMsg, 'agency1', 'edit', NOW, 'bob')).toBe(false);
    expect(canChangeMessage(msg({ senderId: 'agency1' }), 'agency1', 'delete', NOW, 'bob')).toBe(false);
  });
});

describe('upsertMessage', () => {
  it('replaces the optimistic copy by clientMsgId instead of duplicating', () => {
    const optimistic = { clientMsgId: 'c1', content: 'hi', deliveryStatus: 'sending' };
    const stored = { clientMsgId: 'c1', _id: 'm1', content: 'hi', deliveryStatus: 'sent' };
    const list = upsertMessage([optimistic], stored);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ _id: 'm1', deliveryStatus: 'sent' });
  });

  it('de-duplicates the same message delivered twice by _id', () => {
    const a = { _id: 'm1', content: 'x' };
    expect(upsertMessage(upsertMessage([], a), a)).toHaveLength(1);
  });

  it('appends new messages and ignores empty input', () => {
    expect(upsertMessage([{ _id: 'a' }], { _id: 'b' })).toHaveLength(2);
    expect(upsertMessage(undefined, null)).toEqual([]);
  });
});

describe('helpers', () => {
  it('resolveFileUrl prefixes server-relative paths only', () => {
    expect(resolveFileUrl('/uploads/a.png')).toBe(`${API_BASE_URL}/uploads/a.png`);
    expect(resolveFileUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(resolveFileUrl('')).toBe('');
  });

  it('newClientMsgId is unique and carries the sender', () => {
    const a = newClientMsgId('u1');
    const b = newClientMsgId('u1');
    expect(a).not.toBe(b);
    expect(a.startsWith('u1-')).toBe(true);
  });

  it('isEmojiOnly', () => {
    expect(isEmojiOnly('👍')).toBe(true);
    expect(isEmojiOnly('hello')).toBe(false);
    expect(isEmojiOnly('')).toBe(false);
  });
});
