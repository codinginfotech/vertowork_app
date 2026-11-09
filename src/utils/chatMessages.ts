/**
 * Message rules shared by the chat screen and the socket layer.
 * Same rules as the website's services/api/chat.ts; the server enforces them too.
 */
import { API_BASE_URL } from '../config/env';

/** Senders can edit or delete a message for this long after sending it. */
export const MESSAGE_CHANGE_WINDOW_MS = 5 * 60 * 1000;

/** Preview line for a deleted message. */
export const DELETED_MESSAGE_TEXT = 'This message was deleted';

/**
 * Whether the signed-in sender may still edit (text) or delete this message:
 * their own, not deleted, a text/file/image message, sent under 5 minutes ago.
 */
export function canChangeMessage(
  msg: any,
  userId: string | undefined,
  action: 'edit' | 'delete',
  now = Date.now(),
  /** The signed-in person when `userId` is an agency (agency inbox). */
  personId?: string,
): boolean {
  if (!msg?._id || msg.deletedAt || msg.deliveryStatus === 'sending' || msg.deliveryStatus === 'failed') {
    return false;
  }
  if (String(msg.senderId) !== String(userId)) return false;
  // Agency inbox: only the team member who wrote it (website chat.ts canChangeMessage).
  if (personId && personId !== userId && String(msg.senderUserId ?? '') !== String(personId)) return false;
  const type = msg.messageType || 'text';
  if (!(action === 'edit' ? type === 'text' : ['text', 'file', 'image'].includes(type))) return false;
  const sentAt = new Date(msg.timestamp).getTime();
  return Number.isFinite(sentAt) && now - sentAt < MESSAGE_CHANGE_WINDOW_MS;
}

export const getMessageText = (msg: any): string => msg?.content || msg?.text || '';

/** The website sends every upload as "file", so images are told apart by extension. */
export const isImageMessage = (msg: any): boolean =>
  !!msg?.fileUrl &&
  (msg.messageType === 'image' || /\.(jpg|jpeg|png|gif|webp)$/i.test(msg.fileName || ''));

/** Uploads can come back as a path relative to the API. */
export const resolveFileUrl = (url?: string | null): string => {
  if (!url) return '';
  return /^(https?|file|content):/.test(url) ? url : `${API_BASE_URL}${url}`;
};

/** Identity of a message across the optimistic to stored transition. */
const sameMessage = (a: any, b: any): boolean => {
  if (a?.clientMsgId && b?.clientMsgId) return a.clientMsgId === b.clientMsgId;
  if (a?._id && b?._id) return String(a._id) === String(b._id);
  return false;
};

/**
 * Add a message, replacing any optimistic or duplicate copy of it. Duplicates
 * are routine: the server delivers to the chat room and the personal room, and
 * the sender has already drawn the message optimistically.
 */
export function upsertMessage(messages: any[] | undefined, message: any): any[] {
  const list = messages || [];
  if (!message) return list;
  const index = list.findIndex(m => sameMessage(m, message));
  if (index < 0) return [...list, message];
  const next = [...list];
  next[index] = { ...next[index], ...message };
  return next;
}

/** Stable id shared by the optimistic bubble, the POST body and the server's echo. */
export const newClientMsgId = (userId?: string): string =>
  `${userId || 'u'}-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const isEmojiOnly = (text: string): boolean => {
  if (!text || text.length > 20) return false;
  const cleaned = text.replace(/\s/g, '');
  const match = cleaned.match(
    /(©|®|[ -㌀]|\ud83c[퀀-\udfff]|\ud83d[퀀-\udfff]|\ud83e[퀀-\udfff])/g,
  );
  return !!match && match.join('') === cleaned;
};
