/**
 * Report and block (Google Play UGC policy). Same endpoints as the website.
 * The server refuses messages and calls between blocked users anyway; the UI
 * only mirrors that.
 */
import axiosInstance from './axiosInstance';
import type { ReportReason } from '../constants/reports';

export interface BlockState {
  blockedByMe: boolean;
  blockedMe: boolean;
}

export type ReportTarget =
  | { type: 'user'; userId: string }
  | { type: 'message'; chatId: string; messageId: string; senderId: string };

export const getBlockState = async (userId: string): Promise<BlockState> => {
  const res = await axiosInstance.get('/api/user/blocks', { params: { userId } });
  return res.data;
};

export const blockUser = async (userId: string): Promise<void> => {
  await axiosInstance.post('/api/user/blocks', { userId });
};

export const unblockUser = async (userId: string): Promise<void> => {
  await axiosInstance.delete('/api/user/blocks', { params: { userId } });
};

/** Resolves to { blocked } : whether the reported user was also blocked. */
export const createReport = async (
  target: ReportTarget,
  fields: { reason: ReportReason; details: string; alsoBlock: boolean },
): Promise<{ blocked?: boolean }> => {
  const body: Record<string, unknown> = { targetType: target.type, ...fields };
  if (target.type === 'user') body.reportedUserId = target.userId;
  if (target.type === 'message') Object.assign(body, { chatId: target.chatId, targetId: target.messageId });
  const res = await axiosInstance.post('/api/reports', body);
  return res.data;
};

// ── Account deletion (Google Play: must be possible inside the app) ──

export interface DeleteAccountCheck {
  canDelete: boolean;
  /** What has to be settled first, worded by the server (open jobs, escrow, wallet…). */
  blockers: Array<{ code: string; message: string }>;
}

export const getDeleteAccountCheck = async (): Promise<DeleteAccountCheck> => {
  const res = await axiosInstance.get('/api/user/delete-account');
  return res.data;
};

/** Permanent. The server insists on the word DELETE, so pass what the user typed. */
export const deleteAccount = async (confirmation: string, reason: string): Promise<void> => {
  await axiosInstance.post('/api/user/delete-account', { confirmation, reason });
};
