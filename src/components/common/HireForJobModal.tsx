import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useGetOpenClientJobs, useSendInviteJobs } from '../../hooks/useProfile';
import { findOrCreateChat } from '../../api/chatApi';
import { useNavigation } from '@react-navigation/native';
import { formatBudget } from '../../utils/currency';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { apiErrorMessage } from '../../utils/errors';

interface HireForJobModalProps {
  visible: boolean;
  onClose: () => void;
  freelancerId: string;
  freelancerName: string;
}

export default function HireForJobModal({
  visible,
  onClose,
  freelancerId,
  freelancerName,
}: HireForJobModalProps) {
  const navigation = useNavigation<any>();
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useGetOpenClientJobs();
  // Inside a client account, offer only that account's jobs.
  const businessId = useActiveBusinessPageId();
  const sendInvite = useSendInviteJobs();

  // /client/jobs/current also returns assigned (in-progress) and expired jobs.
  // Website (user-profile Hire modal) drops hired and expired ones; only open,
  // unassigned jobs can take a new hire.
  const openJobs = (data?.jobs || []).filter(
    (job: any) =>
      job.status === 'open' &&
      !job.freelancerId &&
      (!businessId || String(job.businessPageId) === String(businessId)),
  );

  const handleProceed = async () => {
    if (!selectedJobId) {
      Alert.alert('Selection Required', 'Please select an open job to invite the freelancer for.');
      return;
    }

    setSubmitting(true);
    try {
      // Step 1: Send the job invitation (POST /api/jobs/{jobId}/invites)
      await sendInvite.mutateAsync({
        jobId: selectedJobId,
        data: { freelancerId },
      });

      // Step 2: Find or create the conversation (POST /api/chat/with-user).
      // The invite has already gone out, so a failure here is not an invite failure.
      let chatRes: any;
      try {
        chatRes = await findOrCreateChat(freelancerId, selectedJobId);
      } catch (chatErr: any) {
        console.log('Invite sent, chat could not be opened:', chatErr);
        onClose();
        Alert.alert(
          'Invitation Sent',
          "Invitation sent, but we couldn't open the chat. You can find it in Messages.",
        );
        return;
      }

      onClose();

      // Step 3: Navigate straight to the chat conversation
      navigation.navigate('ChatDetail', {
        chatId: chatRes.chatId,
        otherUserId: freelancerId,
        otherUserName: freelancerName,
        jobId: selectedJobId,
      });

    } catch (err: any) {
      console.log('Error hiring freelancer:', err);
      Alert.alert('Error', apiErrorMessage(err, 'Failed to create job invitation. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => { if (!submitting) onClose(); }}>
      <View style={styles.backdrop}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Icon name="briefcase" size={20} color={Colors.accent} />
              <Text style={styles.title} numberOfLines={2}>Hire {freelancerName}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close">
              <Icon name="x" size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>

          {/* Subtitle */}
          <Text style={styles.subtitle}>
            Select an open job to assign to this freelancer and start a conversation.
          </Text>

          {/* Job List */}
          {isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={Colors.accent} />
            </View>
          ) : openJobs.length === 0 ? (
            <View style={styles.emptyState}>
              <Icon name="alert-circle" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyText}>You don't have any open jobs.</Text>
              <TouchableOpacity
                style={styles.postJobBtn}
                onPress={() => {
                  onClose();
                  navigation.navigate('PostJob');
                }}>
                <Text style={styles.postJobBtnText}>Post a Job First</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={styles.jobListScroll} showsVerticalScrollIndicator={false}>
              {openJobs.map((job: any) => {
                const isSelected = selectedJobId === job._id;
                return (
                  <TouchableOpacity
                    key={job._id}
                    style={[styles.jobCard, isSelected && styles.selectedJobCard]}
                    onPress={() => setSelectedJobId(job._id)}>
                    <View style={styles.radioRow}>
                      <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                        {isSelected && <View style={styles.radioDot} />}
                      </View>
                      <Text style={styles.jobTitle} numberOfLines={1}>
                        {job.title}
                      </Text>
                    </View>
                    <View style={styles.budgetBadge}>
                      <Text style={styles.budgetText}>Budget: {formatBudget(job.budget, job.currency || 'INR')}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={submitting}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.proceedBtn, (!selectedJobId || submitting) && styles.disabledBtn]}
              onPress={handleProceed}
              disabled={!selectedJobId || submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Text style={styles.proceedBtnText} numberOfLines={1}>Proceed to Chat</Text>
                  <Icon name="arrow-right" size={14} color={Colors.white} />
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    ...Shadows.lg,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    paddingBottom: Spacing.sm,
  },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  subtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
    lineHeight: 18,
  },
  jobListScroll: {
    flexShrink: 1,
    maxHeight: 220,
    marginBottom: Spacing.lg,
  },
  center: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
    gap: Spacing.xs,
  },
  emptyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  postJobBtn: {
    minHeight: 40,
    justifyContent: 'center',
    marginTop: Spacing.sm,
    backgroundColor: Colors.accentGlow,
    borderWidth: 1,
    borderColor: Colors.accent,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
  },
  postJobBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },
  jobCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    minHeight: 48,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  selectedJobCard: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentGlow,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
    minWidth: 0,
    gap: Spacing.sm,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioCircleSelected: {
    borderColor: Colors.accent,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  jobTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    flex: 1,
  },
  budgetBadge: {
    backgroundColor: Colors.success + '15',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  budgetText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.success,
    fontWeight: Typography.bold,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingTop: Spacing.md,
  },
  cancelBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  proceedBtn: {
    flex: 2,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  proceedBtnText: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
});
