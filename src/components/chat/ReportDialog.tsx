/**
 * Report a user or a chat message (Google Play UGC policy).
 * Sends POST /api/reports; optionally blocks the reported user at the same time.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { createReport, type ReportTarget } from '../../api/safetyApi';
import { REPORT_REASONS, REPORT_REASON_LABELS, type ReportReason } from '../../constants/reports';
import { apiErrorMessage } from '../../utils/errors';

interface Props {
  visible: boolean;
  target: ReportTarget | null;
  /** Name of the person being reported, shown in the title. */
  subjectName?: string;
  onClose: () => void;
  /** The report also blocked the user. */
  onBlocked?: () => void;
}

export default function ReportDialog({ visible, target, subjectName, onClose, onBlocked }: Props) {
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ blocked: boolean } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setReason('');
    setDetails('');
    setAlsoBlock(false);
    setError('');
    setDone(null);
  }, [visible]);

  const submit = async () => {
    if (!target) return;
    if (!reason) {
      setError('Please choose a reason.');
      return;
    }
    if (reason === 'other' && !details.trim()) {
      setError("Please tell us what's wrong.");
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const data = await createReport(target, { reason, details: details.trim(), alsoBlock });
      setDone({ blocked: !!data?.blocked });
      if (data?.blocked) onBlocked?.();
    } catch (err: any) {
      setError(apiErrorMessage(err, "Couldn't send the report. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    target?.type === 'message'
      ? 'Report message'
      : `Report user${subjectName ? `: ${subjectName}` : ''}`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Icon name="flag" size={18} color={Colors.error} />
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Icon name="x" size={20} color={Colors.gray500} />
            </TouchableOpacity>
          </View>

          {done ? (
            <View style={styles.doneBox}>
              <Icon name="check-circle" size={44} color={Colors.accentNavy} />
              <Text style={styles.doneTitle}>Thanks for letting us know</Text>
              <Text style={styles.doneText}>
                Our team will review this report and take action if it breaks our rules.
                {done.blocked ? " You've also blocked this user, so they can't message or call you." : ''}
              </Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={onClose}>
                <Text style={styles.primaryText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={styles.intro}>Why are you reporting this? Your report is confidential.</Text>
                {REPORT_REASONS.map(value => {
                  const selected = reason === value;
                  return (
                    <TouchableOpacity
                      key={value}
                      style={[styles.reason, selected && styles.reasonOn]}
                      onPress={() => setReason(value)}
                    >
                      <Icon
                        name={selected ? 'check-circle' : 'circle'}
                        size={18}
                        color={selected ? Colors.accent : Colors.gray400}
                      />
                      <Text style={styles.reasonText}>{REPORT_REASON_LABELS[value]}</Text>
                    </TouchableOpacity>
                  );
                })}

                <Text style={styles.label}>
                  Details{reason === 'other' ? '' : ' (optional)'}
                </Text>
                <TextInput
                  style={styles.details}
                  value={details}
                  onChangeText={t => setDetails(t.slice(0, 1000))}
                  multiline
                  placeholder="Tell us what happened"
                  placeholderTextColor={Colors.textMuted}
                />

                <TouchableOpacity style={styles.checkRow} onPress={() => setAlsoBlock(v => !v)}>
                  <Icon
                    name={alsoBlock ? 'check-square' : 'square'}
                    size={18}
                    color={alsoBlock ? Colors.accent : Colors.gray400}
                  />
                  <Text style={styles.checkText}>Also block this user</Text>
                </TouchableOpacity>

                {!!error && <Text style={styles.error}>{error}</Text>}
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
                  <Text style={styles.secondaryText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dangerBtn} onPress={submit} disabled={submitting}>
                  {submitting && <ActivityIndicator size="small" color={Colors.white} />}
                  <Text style={styles.primaryText}>Submit report</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  title: {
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
  intro: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  reasonOn: {
    borderColor: Colors.accent,
    backgroundColor: '#FFF4EE',
  },
  reasonText: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginTop: 12,
    marginBottom: 6,
  },
  details: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 72,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.inputBg,
    textAlignVertical: 'top',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: 4,
  },
  checkText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 8,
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
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Colors.error,
  },
  primaryBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Colors.accent,
  },
  primaryText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  doneBox: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 8,
  },
  doneTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: 14,
  },
  doneText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
});
