/**
 * Scheduled calls in a chat. A scheduled call is a booking: "Join" starts the
 * ordinary call during its slot. The server adds the card to the chat and sends
 * the reminders.
 */
import axiosInstance from './axiosInstance';

export type ScheduledCallStatus = 'scheduled' | 'cancelled' | 'completed' | 'missed';

export interface ScheduledCall {
  _id: string;
  chatId: string;
  createdBy: string;
  participants: [string, string];
  startAt: string;
  endAt: string;
  durationMinutes: number;
  note: string | null;
  status: ScheduledCallStatus;
  messageId: string | null;
  connectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleCallInput {
  startAt: string; // ISO
  note?: string;
  timeZone?: string;
}

/** Every scheduled call in one chat, oldest first. */
export const getScheduledCalls = async (chatId: string): Promise<ScheduledCall[]> => {
  const res = await axiosInstance.get('/api/scheduled-calls', { params: { chatId } });
  return res.data?.calls ?? [];
};

export const scheduleCall = async (body: ScheduleCallInput & { chatId: string }): Promise<ScheduledCall> => {
  const res = await axiosInstance.post('/api/scheduled-calls', body);
  return res.data.call;
};

export const rescheduleCall = async (id: string, body: ScheduleCallInput): Promise<ScheduledCall> => {
  const res = await axiosInstance.patch(`/api/scheduled-calls/${id}`, body);
  return res.data.call;
};

export const cancelScheduledCall = async (id: string): Promise<ScheduledCall> => {
  const res = await axiosInstance.post(`/api/scheduled-calls/${id}/cancel`);
  return res.data.call;
};

/** A call in this chat connected: marks any call whose join window is open as held. */
export const markScheduledCallConnected = async (chatId: string): Promise<void> => {
  await axiosInstance.post('/api/scheduled-calls/connected', { chatId });
};
