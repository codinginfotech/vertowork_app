/**
 * DisputeModal — file a dispute against the other party
 * Only available when a job is assigned and not already disputed
 */
import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useCreateDispute } from '../../hooks/useChat';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../utils/errors';

const DISPUTE_TYPES = [
  { value: 'quality_issue', label: 'Quality Issue' },
  { value: 'deadline_missed', label: 'Deadline Missed' },
  { value: 'incomplete_work', label: 'Incomplete Work' },
  { value: 'communication_breakdown', label: 'Communication Breakdown' },
  { value: 'payment_dispute', label: 'Payment Dispute' },
  { value: 'scope_creep', label: 'Scope Changed' },
  { value: 'other', label: 'Other' },
];

const RESOLUTION_TYPES = [
  { value: 'full_refund', label: 'Full Refund' },
  { value: 'partial_refund', label: 'Partial Refund' },
  { value: 'rework', label: 'Rework / Revision' },
  { value: 'release_payment', label: 'Release Payment (Freelancer)' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  chatId: string;
  jobId: string;
  clientId: string;
  freelancerId: string;
  escrowAmount?: number;
}

export default function DisputeModal({
  visible,
  onClose,
  chatId,
  jobId,
  clientId,
  freelancerId,
  escrowAmount,
}: Props) {
  const { user } = useAuthStore();
  const createDispute = useCreateDispute();

  const [disputeType, setDisputeType] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resolution, setResolution] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [partialAmount, setPartialAmount] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);

  const raisedBy = user?.role === 'client' ? 'client' : 'freelancer';

  const handleSubmit = () => {
    if (!disputeType || !title.trim() || !description.trim() || !resolution) {
      Alert.alert('Missing Fields', 'Please fill in all required fields.');
      return;
    }
    // Same rules as the website's dispute form.
    if (title.trim().length < 5) {
      Alert.alert('Title Too Short', 'The issue title must be at least 5 characters.');
      return;
    }
    let refundAmount: number | undefined;
    if (resolution === 'partial_refund') {
      refundAmount = Number(partialAmount);
      if (!partialAmount.trim() || !Number.isFinite(refundAmount) || refundAmount <= 0) {
        Alert.alert('Refund Amount Required', 'Enter the refund amount you are requesting.');
        return;
      }
      if (escrowAmount && escrowAmount > 0 && refundAmount > escrowAmount) {
        Alert.alert(
          'Amount Too High',
          `The refund amount must be at most your escrow balance (₹${escrowAmount.toLocaleString('en-IN')}).`,
        );
        return;
      }
    }
    if (!agreeTerms) {
      Alert.alert('Confirmation Required', 'Please confirm the information is accurate and agree to the Dispute Resolution Policy.');
      return;
    }
    createDispute.mutate(
      {
        chatId,
        jobId,
        clientId,
        freelancerId,
        raisedBy,
        disputeType,
        title: title.trim(),
        description: description.trim(),
        resolution,
        partialAmount: refundAmount,
        additionalNotes: additionalNotes.trim(),
        escrowAmount,
      },
      {
        onSuccess: () => {
          // Not handleClose(): this closure still sees the mutation as pending.
          resetForm();
          onClose();
          Alert.alert(
            '⚠️ Dispute Filed',
            'Your dispute has been submitted. The conversation is now temporarily frozen while our team reviews the case.',
          );
        },
        onError: (e: any) => Alert.alert('Error', apiErrorMessage(e, 'Failed to submit dispute')),
      },
    );
  };

  const resetForm = () => {
    setDisputeType('');
    setTitle('');
    setDescription('');
    setResolution('');
    setAdditionalNotes('');
    setPartialAmount('');
    setAgreeTerms(false);
  };

  const handleClose = () => {
    if (!createDispute.isPending) {
      resetForm();
      onClose();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="x" size={20} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>File a Dispute</Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          {/* Warning */}
          <View style={styles.warningBox}>
            <Icon name="alert-triangle" size={16} color='#92400E' />
            <Text style={styles.warningText}>
              Filing a dispute will temporarily freeze this conversation while our team reviews the case.
            </Text>
          </View>

          {/* Dispute Type */}
          <Text style={styles.label}>Category *</Text>
          <View style={styles.optionGrid}>
            {DISPUTE_TYPES.map(type => (
              <TouchableOpacity
                key={type.value}
                style={[styles.option, disputeType === type.value && styles.optionSelected]}
                onPress={() => setDisputeType(type.value)}
              >
                <Text style={[styles.optionText, disputeType === type.value && styles.optionTextSelected]}>
                  {type.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Title */}
          <Text style={styles.label}>Issue Title *</Text>
          <TextInput
            style={styles.input}
            placeholder="Brief title for your dispute..."
            placeholderTextColor={Colors.textMuted}
            value={title}
            onChangeText={setTitle}
            maxLength={100}
          />

          {/* Description */}
          <Text style={styles.label}>Description *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Describe the issue in detail..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={5}
            value={description}
            onChangeText={setDescription}
            textAlignVertical="top"
          />

          {/* Resolution */}
          <Text style={styles.label}>Resolution Requested *</Text>
          <View style={styles.optionGrid}>
            {RESOLUTION_TYPES.map(type => (
              <TouchableOpacity
                key={type.value}
                style={[styles.option, resolution === type.value && styles.optionSelected]}
                onPress={() => setResolution(type.value)}
              >
                <Text style={[styles.optionText, resolution === type.value && styles.optionTextSelected]}>
                  {type.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Partial refund amount (website: "Requested Refund Amount (₹)") */}
          {resolution === 'partial_refund' && (
            <>
              <Text style={styles.label}>Requested Refund Amount (₹) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 3000"
                placeholderTextColor={Colors.textMuted}
                keyboardType="decimal-pad"
                value={partialAmount}
                onChangeText={t => setPartialAmount(t.replace(/[^0-9.]/g, ''))}
              />
              <Text style={styles.hint}>
                {escrowAmount && escrowAmount > 0
                  ? `Must be ≤ your escrow balance (₹${escrowAmount.toLocaleString('en-IN')})`
                  : 'Must be ≤ your escrow balance'}
              </Text>
            </>
          )}

          {/* Additional Notes */}
          <Text style={styles.label}>Additional Notes (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Any other details you want to share..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            value={additionalNotes}
            onChangeText={setAdditionalNotes}
            textAlignVertical="top"
          />

          {/* Terms (website: same confirmation before submitting) */}
          <TouchableOpacity
            style={styles.termsRow}
            onPress={() => setAgreeTerms(v => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreeTerms }}
            activeOpacity={0.7}
          >
            <Icon name={agreeTerms ? 'check-square' : 'square'} size={18} color={agreeTerms ? Colors.accentNavy : Colors.textMuted} />
            <Text style={styles.termsText}>
              I confirm that the information provided is accurate and true to the best of my knowledge. I understand that false disputes may result in account penalties. I agree to the Dispute Resolution Policy.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmit}
            disabled={createDispute.isPending}
            activeOpacity={0.85}
          >
            {createDispute.isPending ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <>
                <Icon name="alert-triangle" size={16} color={Colors.white} />
                <Text style={styles.submitBtnText}>Submit Dispute</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  form: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.base,
    gap: 10,
    paddingBottom: 40,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 6,
  },
  warningText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: '#92400E',
    lineHeight: 18,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginTop: 6,
    marginBottom: 2,
  },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    padding: 12,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  textArea: {
    minHeight: 100,
  },
  hint: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 8,
    paddingVertical: 4,
  },
  termsText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    minHeight: 36,
    justifyContent: 'center',
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  optionSelected: {
    backgroundColor: Colors.accentNavy,
    borderColor: Colors.accentNavy,
  },
  optionText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  optionTextSelected: {
    color: Colors.white,
  },
  submitBtn: {
    backgroundColor: Colors.error,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
    marginTop: 8,
    ...Shadows.sm,
  },
  submitBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },
});
