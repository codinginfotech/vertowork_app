/**
 * Scheduled calls in a chat: the schedule / reschedule form, the card posted
 * into the chat, and the "Meeting recaps" sheet. A scheduled call is a booking:
 * "Join" starts the ordinary call during its slot. Mirrors the website.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import {
  cancelScheduledCall,
  getScheduledCalls,
  rescheduleCall,
  scheduleCall,
  type ScheduledCall,
} from '../../api/scheduledCallsApi';
import { apiErrorMessage } from '../../utils/errors';

const NOTE_MAX = 200;
const MAX_AHEAD_DAYS = 60;
/** Same as the backend's JOIN_EARLY_MS (services/scheduledCalls.ts). */
const JOIN_EARLY_MS = 5 * 60_000;

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Re-renders every `ms` so Join buttons open and close on time. */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const startMs = (c: ScheduledCall) => new Date(c.startAt).getTime();
const endMs = (c: ScheduledCall) => new Date(c.endAt).getTime();

const isUpcoming = (c: ScheduledCall, now: number) => c.status === 'scheduled' && endMs(c) > now;
const canJoin = (c: ScheduledCall, now: number) =>
  c.status === 'scheduled' && now >= startMs(c) - JOIN_EARLY_MS && now < endMs(c);

/** "Tue, 21 Oct · 3:00 PM" in the viewer's own time zone. */
function formatSlot(c: ScheduledCall) {
  const start = new Date(c.startAt);
  const day = start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

function statusBadge(c: ScheduledCall, now: number): { label: string; bg: string; fg: string } {
  const navy = { bg: '#EEF2F8', fg: Colors.accentNavy };
  const orange = { bg: '#FFF4EE', fg: Colors.accentDark };
  if (c.status === 'cancelled') return { label: 'Cancelled', bg: Colors.gray100, fg: Colors.gray500 };
  if (c.status === 'completed') return { label: 'Completed', ...navy };
  if (c.status === 'missed' || (c.status === 'scheduled' && endMs(c) <= now)) {
    return c.connectedAt
      ? { label: 'Completed', ...navy }
      : { label: 'Missed', bg: '#FEF2F2', fg: Colors.error };
  }
  if (now >= startMs(c)) return { label: 'Live now', ...orange };
  if (now >= startMs(c) - JOIN_EARLY_MS) return { label: 'Starting soon', ...orange };
  return { label: 'Upcoming', ...navy };
}

/** The next half hour, at least 10 minutes from now. */
function defaultStart() {
  const d = new Date(Date.now() + 10 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() <= 30 ? 30 : 60);
  return d;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const scheduledCallsKey = (chatId: string) => ['scheduled-calls', chatId];

export function useScheduledCalls(chatId: string | null | undefined) {
  return useQuery({
    queryKey: ['scheduled-calls', chatId],
    queryFn: () => getScheduledCalls(chatId!),
    enabled: !!chatId,
    staleTime: 30_000,
  });
}

/** Upcoming-call count for the "Meeting recaps" row. */
export function useUpcomingCallCount(chatId: string | null | undefined) {
  const now = useNow(60_000);
  const { data: calls } = useScheduledCalls(chatId);
  return calls ? calls.filter(c => isUpcoming(c, now)).length : 0;
}

/** Writes a saved call straight into its chat's cached list. */
export function upsertScheduledCall(queryClient: ReturnType<typeof useQueryClient>, call: ScheduledCall) {
  queryClient.setQueryData<ScheduledCall[]>(scheduledCallsKey(call.chatId), old => {
    const list = old ? [...old] : [];
    const i = list.findIndex(c => c._id === call._id);
    if (i >= 0) list[i] = call;
    else list.push(call);
    return list.sort((a, b) => a.startAt.localeCompare(b.startAt));
  });
}

// ── Schedule / reschedule form ───────────────────────────────────────────────

export function ScheduleCallDialog({
  visible,
  chatId,
  call,
  withName,
  onClose,
}: {
  visible: boolean;
  chatId: string;
  /** Given: reschedule this call. Otherwise: schedule a new one. */
  call?: ScheduledCall;
  withName?: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [hour12, setHour12] = useState(12);
  const [minute, setMinute] = useState(0);
  const [isPm, setIsPm] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const dayListRef = useRef<FlatList<Date>>(null);

  // Fresh values each time the form opens.
  useEffect(() => {
    if (!visible) return;
    const initial = call ? new Date(call.startAt) : defaultStart();
    setDay(startOfDay(initial));
    setHour12(initial.getHours() % 12 || 12);
    setMinute(initial.getMinutes());
    setIsPm(initial.getHours() >= 12);
    setNote(call?.note ?? '');
    setError('');
    // Bring the chosen day into view (a reschedule can be weeks ahead).
    const index = days.findIndex(d => d.getTime() === startOfDay(initial).getTime());
    if (index > 0) {
      setTimeout(() => dayListRef.current?.scrollToIndex({ index, animated: false }), 50);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, call]);

  const days = useMemo(() => {
    const today = startOfDay(new Date());
    return Array.from({ length: MAX_AHEAD_DAYS + 1 }, (_, i) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + i),
    );
  }, []);

  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return undefined;
    }
  }, []);

  const save = useMutation({
    mutationFn: () => {
      const start = new Date(day);
      start.setHours((hour12 % 12) + (isPm ? 12 : 0), minute, 0, 0);
      if (start.getTime() < Date.now()) throw new Error('Choose a time in the future.');
      // No length asked: the server gives every call an hour-long join window.
      const body = { startAt: start.toISOString(), note: note.trim(), timeZone };
      return call ? rescheduleCall(call._id, body) : scheduleCall({ chatId, ...body });
    },
    onSuccess: saved => {
      if (saved?._id) upsertScheduledCall(queryClient, saved);
      onClose();
    },
    onError: (err: any) => setError(apiErrorMessage(err, "Couldn't save the call. Please try again.")),
  });

  const stepHour = (delta: number) => setHour12(h => ((h + delta + 11) % 12) + 1);
  const stepMinute = (delta: number) => setMinute(m => (m + delta + 60) % 60);
  const dayKey = day.getTime();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Icon name="calendar" size={18} color={Colors.accent} />
            <Text style={styles.sheetTitle}>{call ? 'Reschedule call' : 'Schedule a call'}</Text>
            <TouchableOpacity onPress={onClose} disabled={save.isPending} style={styles.closeBtn}>
              <Icon name="x" size={20} color={Colors.gray500} />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            {!!withName && <Text style={styles.withText}>With {withName}</Text>}

            <Text style={styles.label}>Date</Text>
            <FlatList
              horizontal
              data={days}
              keyExtractor={d => String(d.getTime())}
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              extraData={dayKey}
              ref={dayListRef}
              getItemLayout={(_, index) => ({ length: 66, offset: 66 * index, index })}
              renderItem={({ item }) => {
                const selected = item.getTime() === dayKey;
                return (
                  <TouchableOpacity
                    style={[styles.dayChip, selected && styles.dayChipOn]}
                    onPress={() => setDay(item)}
                  >
                    <Text style={[styles.dayWeek, selected && styles.dayTextOn]}>
                      {item.toLocaleDateString(undefined, { weekday: 'short' })}
                    </Text>
                    <Text style={[styles.dayNumber, selected && styles.dayTextOn]}>{item.getDate()}</Text>
                    <Text style={[styles.dayWeek, selected && styles.dayTextOn]}>
                      {item.toLocaleDateString(undefined, { month: 'short' })}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />

            <Text style={styles.label}>Time</Text>
            <View style={styles.timeRow}>
              <View style={styles.stepper}>
                <TouchableOpacity onPress={() => stepHour(1)} style={styles.stepBtn}>
                  <Icon name="chevron-up" size={18} color={Colors.accentNavy} />
                </TouchableOpacity>
                <Text style={styles.stepValue}>{hour12}</Text>
                <TouchableOpacity onPress={() => stepHour(-1)} style={styles.stepBtn}>
                  <Icon name="chevron-down" size={18} color={Colors.accentNavy} />
                </TouchableOpacity>
              </View>
              <Text style={styles.timeColon}>:</Text>
              <View style={styles.stepper}>
                <TouchableOpacity onPress={() => stepMinute(5)} style={styles.stepBtn}>
                  <Icon name="chevron-up" size={18} color={Colors.accentNavy} />
                </TouchableOpacity>
                <Text style={styles.stepValue}>{String(minute).padStart(2, '0')}</Text>
                <TouchableOpacity onPress={() => stepMinute(-5)} style={styles.stepBtn}>
                  <Icon name="chevron-down" size={18} color={Colors.accentNavy} />
                </TouchableOpacity>
              </View>
              <View style={styles.ampm}>
                {['AM', 'PM'].map(label => {
                  const on = (label === 'PM') === isPm;
                  return (
                    <TouchableOpacity
                      key={label}
                      style={[styles.ampmBtn, on && styles.dayChipOn]}
                      onPress={() => setIsPm(label === 'PM')}
                    >
                      <Text style={[styles.ampmText, on && styles.dayTextOn]}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <Text style={styles.label}>Note (optional)</Text>
            <TextInput
              style={styles.noteInput}
              value={note}
              onChangeText={setNote}
              maxLength={NOTE_MAX}
              multiline
              placeholder="e.g. Discuss milestone 2"
              placeholderTextColor={Colors.textMuted}
            />
            <Text style={styles.noteCount}>{note.length}/{NOTE_MAX}</Text>

            {!!timeZone && (
              <Text style={styles.hint}>
                Times are in your time zone ({timeZone}). The other person sees them in theirs.
              </Text>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} disabled={save.isPending}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setError('');
                save.mutate();
              }}
              disabled={save.isPending}
            >
              <Text style={styles.primaryText}>
                {save.isPending ? 'Saving…' : call ? 'Save new time' : 'Schedule call'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Join / Reschedule / Cancel ───────────────────────────────────────────────

function CallSummary({ call, now, onJoin }: { call: ScheduledCall; now: number; onJoin?: () => void }) {
  const queryClient = useQueryClient();
  const [rescheduling, setRescheduling] = useState(false);
  const cancel = useMutation({
    mutationFn: () => cancelScheduledCall(call._id),
    onSuccess: saved => {
      if (saved?._id) upsertScheduledCall(queryClient, saved);
    },
    onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, "Couldn't cancel the call.")),
  });

  const badge = statusBadge(call, now);
  const joinable = canJoin(call, now);

  const confirmCancel = () =>
    Alert.alert('Cancel this scheduled call?', 'The other person will be told.', [
      { text: 'Keep call', style: 'cancel' },
      { text: 'Cancel call', style: 'destructive', onPress: () => cancel.mutate() },
    ]);

  return (
    <>
      <View style={styles.summaryRow}>
        <Text style={styles.slot}>{formatSlot(call)}</Text>
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
        </View>
      </View>
      {!!call.note && <Text style={styles.note}>“{call.note}”</Text>}
      {isUpcoming(call, now) && (
        <>
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.joinBtn, (!joinable || !onJoin) && styles.joinBtnOff]}
              onPress={onJoin}
              disabled={!joinable || !onJoin}
            >
              <Icon name="phone" size={13} color={Colors.white} />
              <Text style={styles.joinText}>Join</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => setRescheduling(true)}>
              <Text style={styles.smallBtnText}>Reschedule</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={confirmCancel} disabled={cancel.isPending}>
              <Text style={[styles.smallBtnText, { color: Colors.error }]}>
                {cancel.isPending ? 'Cancelling…' : 'Cancel'}
              </Text>
            </TouchableOpacity>
          </View>
          {!joinable && <Text style={styles.joinHint}>Join opens 5 minutes before the start</Text>}
          <ScheduleCallDialog
            visible={rescheduling}
            chatId={call.chatId}
            call={call}
            onClose={() => setRescheduling(false)}
          />
        </>
      )}
    </>
  );
}

// ── Card in the chat ─────────────────────────────────────────────────────────

export function ScheduledCallCard({
  chatId,
  callId,
  onJoin,
}: {
  chatId: string;
  callId: string;
  onJoin?: () => void;
}) {
  const now = useNow();
  const { data: calls, isLoading } = useScheduledCalls(chatId);
  const call = calls?.find(c => c._id === callId);

  return (
    <View style={styles.cardWrap}>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Icon name="calendar" size={14} color={Colors.white} />
          <Text style={styles.cardHeaderText}>Scheduled call</Text>
        </View>
        <View style={styles.cardBody}>
          {call ? (
            <CallSummary call={call} now={now} onJoin={onJoin} />
          ) : (
            <Text style={styles.muted}>
              {isLoading ? 'Loading call details…' : 'This call is no longer available.'}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

// ── Meeting recaps sheet ─────────────────────────────────────────────────────

export function MeetingRecapsSheet({
  visible,
  chatId,
  withName,
  onJoin,
  onClose,
}: {
  visible: boolean;
  chatId: string;
  withName?: string;
  onJoin?: () => void;
  onClose: () => void;
}) {
  const now = useNow();
  const { data: calls = [], isLoading, isError } = useScheduledCalls(visible ? chatId : null);
  const [scheduling, setScheduling] = useState(false);

  const upcoming = calls.filter(c => isUpcoming(c, now));
  const past = calls.filter(c => !isUpcoming(c, now)).reverse();

  const section = (title: string, list: ScheduledCall[], empty: string) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title} · {list.length}</Text>
      {list.length === 0 ? (
        <Text style={styles.muted}>{empty}</Text>
      ) : (
        list.map(c => (
          <View key={c._id} style={styles.recapCard}>
            <CallSummary call={c} now={now} onJoin={onJoin} />
          </View>
        ))
      )}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetTall}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Meeting recaps</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Icon name="x" size={20} color={Colors.gray500} />
            </TouchableOpacity>
          </View>
          <ScrollView>
            <TouchableOpacity style={[styles.primaryBtn, styles.scheduleBtn]} onPress={() => setScheduling(true)}>
              <Icon name="calendar" size={15} color={Colors.white} />
              <Text style={styles.primaryText}>Schedule a call</Text>
            </TouchableOpacity>
            {isLoading ? (
              <ActivityIndicator style={styles.spinner} color={Colors.accentNavy} />
            ) : isError ? (
              <Text style={styles.error}>Couldn't load scheduled calls.</Text>
            ) : (
              <>
                {section('Upcoming', upcoming, 'No upcoming calls.')}
                {section('Past', past, 'No past calls yet.')}
              </>
            )}
          </ScrollView>
        </View>
      </View>
      <ScheduleCallDialog
        visible={scheduling}
        chatId={chatId}
        withName={withName}
        onClose={() => setScheduling(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    maxHeight: '90%',
  },
  sheetTall: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    height: '85%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  sheetTitle: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  closeBtn: {
    marginLeft: 'auto',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  withText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    marginTop: 12,
    marginBottom: 6,
  },
  dayChip: {
    width: 60,
    marginRight: 6,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  dayChipOn: {
    backgroundColor: Colors.accentNavy,
    borderColor: Colors.accentNavy,
  },
  dayWeek: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  dayNumber: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  dayTextOn: {
    color: Colors.white,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    alignItems: 'center',
    width: 56,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  stepBtn: {
    paddingVertical: 4,
    paddingHorizontal: 14,
  },
  stepValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  timeColon: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  ampm: {
    marginLeft: 8,
    gap: 6,
  },
  ampmBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  ampmText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  noteInput: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 56,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.inputBg,
    textAlignVertical: 'top',
  },
  noteCount: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'right',
    marginTop: 2,
  },
  hint: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  secondaryText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  scheduleBtn: {
    marginBottom: 16,
    marginTop: 4,
  },
  spinner: {
    marginTop: 32,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  slot: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  badge: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
  },
  note: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  joinBtnOff: {
    backgroundColor: Colors.gray300,
  },
  joinText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  joinHint: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 6,
  },
  smallBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.gray200,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  smallBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  cardWrap: {
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: Spacing.base,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.accentNavy,
  },
  cardHeaderText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  cardBody: {
    padding: 12,
  },
  muted: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.bold,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  recapCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: 12,
    marginBottom: 8,
  },
});
