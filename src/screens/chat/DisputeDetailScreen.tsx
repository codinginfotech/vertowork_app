/**
 * DisputeDetailScreen — a dispute's progress, what each side submitted, the
 * final report, and the form to respond or add evidence. Mirrors the website's
 * /dispute/respond page.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { getDispute, respondToDispute, uploadDisputeFile } from '../../api/chatApi';
import AttachmentPicker from '../../components/chat/AttachmentPicker';
import { useAuthStore } from '../../store/authStore';
import { resolveFileUrl } from '../../utils/chatMessages';
import { formatCurrency } from '../../utils/chatUtils';
import ScreenHeader from '../../components/common/ScreenHeader';
import { apiErrorMessage } from '../../utils/errors';

export const DISPUTE_WORKFLOW_STEPS = [
  { key: 'raised', label: 'Dispute Raised' },
  { key: 'awaiting_response', label: 'Awaiting Response' },
  { key: 'admin_reviewing', label: 'Under Review' },
  { key: 'resolution_drafted', label: 'Resolution Drafted' },
  { key: 'resolved', label: 'Resolved' },
];

const DISPUTE_TYPE_LABELS: Record<string, string> = {
  quality_issue: 'Quality Issue',
  deadline_missed: 'Deadline Missed',
  incomplete_work: 'Incomplete Work',
  communication_breakdown: 'Communication Breakdown',
  payment_dispute: 'Payment Dispute',
  scope_creep: 'Scope Changed',
  other: 'Other',
};

const MAX_FILES = 10;

interface PickedFile {
  uri: string;
  name: string;
  type: string;
}

export function DisputeSteps({ current }: { current?: string }) {
  const currentIndex = DISPUTE_WORKFLOW_STEPS.findIndex(s => s.key === current);
  return (
    <View style={styles.steps}>
      {DISPUTE_WORKFLOW_STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <View key={step.key} style={styles.stepRow}>
            <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
              {done && <Icon name="check" size={10} color={Colors.white} />}
            </View>
            <Text style={[styles.stepText, done && styles.stepTextDone, active && styles.stepTextActive]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function SubmittedFiles({ files }: { files?: any[] }) {
  if (!files?.length) return null;
  return (
    <View>
      {files.map((file, i) => (
        <TouchableOpacity
          key={i}
          style={styles.fileRow}
          onPress={() => Linking.openURL(resolveFileUrl(file.fileUrl)).catch(() => {})}
        >
          <Icon name="paperclip" size={14} color={Colors.accentNavy} />
          <Text style={styles.fileName} numberOfLines={1}>{file.fileName || 'File'}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function DisputeDetailScreen() {
  const route = useRoute<any>();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { disputeId } = route.params || {};
  const role = user?.role || '';

  const { data: dispute, isLoading, error } = useQuery({
    queryKey: ['dispute', disputeId],
    queryFn: () => getDispute(disputeId),
    enabled: !!disputeId,
  });

  const [description, setDescription] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const isCreator = dispute?.raisedBy === role;
  const myResponse = isCreator
    ? dispute?.creatorAdditionalEvidence
    : role === 'freelancer'
    ? dispute?.freelancerResponse
    : dispute?.clientStatement;
  const isResolved = dispute?.status === 'resolved';

  // A response already on file shows as submitted, not as an empty form.
  useEffect(() => {
    if (myResponse) setSubmitted(true);
  }, [myResponse]);

  const submit = async () => {
    if (!dispute) return;
    const text = description.trim();
    if (!isCreator && text.length < 20) {
      Alert.alert('More detail needed', 'Please provide a more detailed response (min 20 characters).');
      return;
    }
    if (isCreator && !text && files.length === 0) {
      Alert.alert('Nothing to submit', 'Please write a comment or upload at least one file before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const results = await Promise.all(
        files.map(async file => {
          try {
            const uploaded = await uploadDisputeFile(file, dispute.chatId);
            return { ok: true as const, media: { fileName: file.name, fileUrl: uploaded.fileUrl } };
          } catch (uploadErr: any) {
            return { ok: false as const, reason: `${file.name}: ${apiErrorMessage(uploadErr, 'Upload failed.')}` };
          }
        }),
      );
      const failures = results.flatMap(r => (r.ok ? [] : [r.reason]));
      if (failures.length > 0) {
        Alert.alert(
          'Upload failed',
          `These files could not be uploaded. Please remove them or try again.\n\n${failures.join('\n')}`,
        );
        return;
      }
      const mediaFiles = results.flatMap(r => (r.ok ? [r.media] : []));
      await respondToDispute(dispute.id, {
        description: text,
        additionalNotes: additionalNotes.trim(),
        mediaFiles,
      });
      setSubmitted(true);
      queryClient.invalidateQueries({ queryKey: ['dispute', disputeId] });
      queryClient.invalidateQueries({ queryKey: ['my-disputes'] });
    } catch (err: any) {
      Alert.alert('Error', apiErrorMessage(err, 'Failed to submit response.'));
    } finally {
      setSubmitting(false);
    }
  };

  const summary = dispute?.resolutionSummary;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScreenHeader title={isCreator ? 'Your Dispute' : 'Dispute Response'} />

      {isLoading ? (
        <ActivityIndicator style={styles.spinner} size="large" color={Colors.accentNavy} />
      ) : error || !dispute ? (
        <Text style={styles.errorText}>Could not load dispute information.</Text>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.banner, isResolved ? styles.bannerResolved : styles.bannerReview]}>
            <Text style={styles.bannerTitle}>{isResolved ? 'Dispute Resolved' : 'Dispute Under Review'}</Text>
            <Text style={styles.bannerText}>
              {isResolved
                ? 'This dispute has been officially resolved by our administrative team. Communication has been restored. Please find the final decision and resolution report below.'
                : isCreator
                ? `You raised a dispute on contract "${dispute.jobTitle}". Communication has been temporarily frozen while our team reviews the case. You can submit any additional evidence or comments below if needed.`
                : `A dispute has been raised on your contract "${dispute.jobTitle}". Communication has been temporarily frozen while our team reviews the case. Please submit your response and supporting evidence below.`}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Dispute Progress</Text>
            <DisputeSteps current={dispute.disputeWorkflowStatus} />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Dispute Details</Text>
            <Text style={styles.detailLabel}>Type</Text>
            <Text style={styles.detailValue}>
              {DISPUTE_TYPE_LABELS[dispute.disputeType] || dispute.disputeType}
            </Text>
            <Text style={styles.detailLabel}>Title</Text>
            <Text style={styles.detailValue}>{dispute.title}</Text>
            <Text style={styles.detailLabel}>Description</Text>
            <Text style={styles.detailValue}>{dispute.description}</Text>
            <Text style={styles.detailLabel}>Raised on</Text>
            <Text style={styles.detailValue}>
              {new Date(dispute.createdAt).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
            </Text>
          </View>

          {isResolved && !!summary && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Official Resolution Report</Text>
              <Text style={styles.detailLabel}>Resolution Summary</Text>
              <Text style={styles.detailValue}>{summary.resolutionTitle || 'Dispute Resolved'}</Text>
              <Text style={styles.detailLabel}>Category</Text>
              <Text style={styles.detailValue}>{summary.resolutionCategory || 'Other'}</Text>
              {!!summary.finalDecision && (
                <>
                  <Text style={styles.detailLabel}>Final Decision / Verdict</Text>
                  <Text style={styles.detailValue}>{summary.finalDecision}</Text>
                </>
              )}
              {!!summary.financial && (
                <>
                  <Text style={styles.detailLabel}>Settlement Breakdown</Text>
                  <Text style={styles.detailValue}>
                    Refund to client: {formatCurrency(summary.financial.refundClientAmount)}
                  </Text>
                  <Text style={styles.detailValue}>
                    Released to freelancer: {formatCurrency(summary.financial.releaseFreelancerAmount)}
                  </Text>
                </>
              )}
              {!!summary.adminNotes && (
                <>
                  <Text style={styles.detailLabel}>Admin Remarks</Text>
                  <Text style={styles.detailValue}>{summary.adminNotes}</Text>
                </>
              )}
            </View>
          )}

          {submitted && !!myResponse && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isCreator ? 'Your Additional Evidence' : 'Your Response'}
              </Text>
              {!!myResponse.description && <Text style={styles.detailValue}>{myResponse.description}</Text>}
              {!!myResponse.additionalNotes && (
                <>
                  <Text style={styles.detailLabel}>Additional notes</Text>
                  <Text style={styles.detailValue}>{myResponse.additionalNotes}</Text>
                </>
              )}
              <SubmittedFiles files={myResponse.mediaFiles} />
            </View>
          )}

          {isResolved ? null : submitted ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isCreator ? 'Evidence Submitted!' : 'Response Submitted!'}
              </Text>
              <Text style={styles.detailValue}>
                {isCreator
                  ? 'Your additional evidence and comments have been added to the case. Our admin team will review all submissions and get back to you with a resolution.'
                  : 'Your response has been submitted successfully. Our admin team will review both submissions and get back to you with a resolution.'}
              </Text>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isCreator ? 'Add Evidence or Comments' : 'Submit Your Response'}
              </Text>
              <Text style={styles.detailLabel}>
                {isCreator ? 'Comments' : 'Your response (min 20 characters)'}
              </Text>
              <TextInput
                style={styles.input}
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Describe your side of the issue"
                placeholderTextColor={Colors.textMuted}
              />
              <Text style={styles.count}>{description.length} characters</Text>

              <Text style={styles.detailLabel}>Additional notes (optional)</Text>
              <TextInput
                style={styles.input}
                value={additionalNotes}
                onChangeText={setAdditionalNotes}
                multiline
                placeholder="Anything else the team should know"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.detailLabel}>Supporting files (up to {MAX_FILES})</Text>
              {files.map((file, index) => (
                <View key={`${file.uri}-${index}`} style={styles.fileRow}>
                  <Icon name="paperclip" size={14} color={Colors.accentNavy} />
                  <Text style={styles.fileName} numberOfLines={1}>{file.name}</Text>
                  <TouchableOpacity
                    onPress={() => setFiles(prev => prev.filter((_, i) => i !== index))}
                    style={styles.removeFileBtn}
                    accessibilityLabel="Remove file">
                    <Icon name="x" size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
              {files.length < MAX_FILES && (
                <TouchableOpacity style={styles.addFileBtn} onPress={() => setPickerVisible(true)}>
                  <Icon name="plus" size={15} color={Colors.accentNavy} />
                  <Text style={styles.addFileText}>Add file</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.submitBtn} onPress={submit} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.submitText}>{isCreator ? 'Submit Evidence' : 'Submit Response'}</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
        </KeyboardAvoidingView>
      )}

      <AttachmentPicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onPick={file => {
          setPickerVisible(false);
          setFiles(prev => [...prev, file].slice(0, MAX_FILES));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  flex: {
    flex: 1,
  },
  spinner: {
    marginTop: 48,
  },
  errorText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    textAlign: 'center',
    marginTop: 48,
  },
  // Centred and capped on tablets so cards and the form stay readable.
  content: {
    padding: Spacing.base,
    paddingBottom: 40,
    gap: 12,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  banner: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  bannerReview: {
    backgroundColor: '#FFF4EE',
    borderColor: '#FFD8C7',
  },
  bannerResolved: {
    backgroundColor: '#EEF2F8',
    borderColor: Colors.gray200,
  },
  bannerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  bannerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  cardTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: 8,
  },
  detailLabel: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.textMuted,
    marginTop: 10,
    marginBottom: 3,
  },
  detailValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    lineHeight: 20,
    color: Colors.text,
  },
  steps: {
    gap: 8,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.gray300,
    backgroundColor: Colors.white,
  },
  stepDotDone: {
    backgroundColor: Colors.accentNavy,
    borderColor: Colors.accentNavy,
  },
  stepDotActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  stepText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  stepTextDone: {
    color: Colors.accentNavy,
  },
  stepTextActive: {
    fontWeight: Typography.bold,
    color: Colors.accentDark,
  },
  input: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 84,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.inputBg,
    textAlignVertical: 'top',
  },
  count: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'right',
    marginTop: 3,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
  },
  removeFileBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.text,
  },
  addFileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    minHeight: 44,
    alignSelf: 'flex-start',
  },
  addFileText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  submitBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    marginTop: 12,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: Colors.accentNavy,
  },
  submitText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
});
