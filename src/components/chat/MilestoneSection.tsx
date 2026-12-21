/**
 * MilestoneSection — collapsible panel showing milestones + actions
 * Full lifecycle: proposed → active → submitted → released
 * Role-specific actions: client approves/rejects, freelancer submits work
 */
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { formatCurrency } from '../../utils/chatUtils';
import {
  useApproveMilestone,
  useRequestRelease,
  useApproveRelease,
  useRequestRevision,
  useProposeMilestones,
} from '../../hooks/useChat';
import { useAuthStore } from '../../store/authStore';
import type { Milestone } from '../../api/chatApi';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  proposed: { label: 'Pending Approval', color: '#92400E', bg: '#FEF3C7', icon: 'clock' },
  active: { label: 'Active', color: '#166534', bg: '#DCFCE7', icon: 'play-circle' },
  locked: { label: 'Locked', color: Colors.textMuted, bg: Colors.gray100, icon: 'lock' },
  submitted: { label: 'Submitted', color: '#1D4ED8', bg: '#EFF6FF', icon: 'upload' },
  revision: { label: 'Revision', color: '#92400E', bg: '#FEF3C7', icon: 'refresh-cw' },
  released: { label: 'Released', color: '#166534', bg: '#DCFCE7', icon: 'check-circle' },
};

interface Props {
  milestones: Milestone[];
  jobId: string | null | undefined;
  chatId: string;
  pinnedJob: any;
  isRefreshing?: boolean;
  onRefresh?: () => void;
}

export default function MilestoneSection({
  milestones,
  jobId,
  chatId,
  pinnedJob,
  isRefreshing,
  onRefresh,
}: Props) {
  const { user } = useAuthStore();
  const [expanded, setExpanded] = useState(true);
  const [submitWorkVisible, setSubmitWorkVisible] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<Milestone | null>(null);
  const [workDescription, setWorkDescription] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [revisionVisible, setRevisionVisible] = useState(false);

  const isClient = user?.role === 'client';
  const isFreelancer = user?.role === 'freelancer';

  const approveMilestone = useApproveMilestone();
  const requestRelease = useRequestRelease();
  const approveRelease = useApproveRelease();
  const requestRevision = useRequestRevision();

  const hasProposed = milestones.some(m => m.status === 'proposed');
  const allProposed = milestones.length > 0 && milestones.every(m => m.status === 'proposed');
  const proposedByFreelancer = milestones[0]?.proposedBy === 'freelancer';
  const proposedByClient = milestones[0]?.proposedBy === 'client';

  const handleApproveProposal = useCallback(() => {
    if (!milestones[0]) return;
    Alert.alert('Approve Milestones', 'Are you sure you want to approve this milestone plan? Work will begin.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        style: 'default',
        onPress: () => {
          approveMilestone.mutate(
            { milestoneId: milestones[0]._id, chatId },
            {
              onSuccess: () => {
                onRefresh?.();
                Alert.alert('Milestones approved', 'Work can begin.');
              },
              onError: (e: any) => Alert.alert('Error', e.message),
            },
          );
        },
      },
    ]);
  }, [milestones, chatId, approveMilestone, onRefresh]);

  const handleSubmitWork = useCallback(() => {
    if (!selectedMilestone || !workDescription.trim()) {
      Alert.alert('Error', 'Please enter a work description');
      return;
    }
    requestRelease.mutate(
      {
        milestoneId: selectedMilestone._id,
        description: workDescription.trim(),
        attachments: [],
        chatId,
        jobId: jobId ?? undefined,
      },
      {
        onSuccess: () => {
          setSubmitWorkVisible(false);
          setWorkDescription('');
          setSelectedMilestone(null);
          onRefresh?.();
          Alert.alert('Work submitted', 'Waiting for client approval.');
        },
        onError: (e: any) => Alert.alert('Error', e.message),
      },
    );
  }, [selectedMilestone, workDescription, chatId, jobId, requestRelease, onRefresh]);

  const handleApproveRelease = useCallback((milestone: Milestone) => {
    Alert.alert(
      'Release Payment',
      `Release ${formatCurrency(milestone.amount, milestone.currency)} for "${milestone.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Release',
          style: 'default',
          onPress: () => {
            approveRelease.mutate(
              { milestoneId: milestone._id, chatId, jobId: jobId ?? undefined },
              {
                onSuccess: (data) => {
                  onRefresh?.();
                  Alert.alert('Payment released', data.message || 'The milestone has been paid.');
                },
                onError: (e: any) => Alert.alert('Error', e.message),
              },
            );
          },
        },
      ],
    );
  }, [chatId, jobId, approveRelease, onRefresh]);

  const handleRequestRevision = useCallback(() => {
    if (!selectedMilestone || !revisionReason.trim()) {
      Alert.alert('Error', 'Please enter a revision reason');
      return;
    }
    requestRevision.mutate(
      {
        milestoneId: selectedMilestone._id,
        reason: revisionReason.trim(),
        chatId,
        jobId: jobId ?? undefined,
      },
      {
        onSuccess: () => {
          setRevisionVisible(false);
          setRevisionReason('');
          setSelectedMilestone(null);
          onRefresh?.();
          Alert.alert('Revision requested', 'The freelancer will be notified.');
        },
        onError: (e: any) => Alert.alert('Error', e.message),
      },
    );
  }, [selectedMilestone, revisionReason, chatId, jobId, requestRevision, onRefresh]);

  if (milestones.length === 0) return null;

  return (
    <View style={styles.container}>
      {/* Collapsible Header */}
      <TouchableOpacity style={styles.header} onPress={() => setExpanded(!expanded)}>
        <View style={styles.headerLeft}>
          <Icon name="flag" size={15} color={Colors.accentNavy} />
          <Text style={styles.headerTitle}>Milestones · {milestones.length}</Text>
        </View>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {/* Approve / Reject proposal banner */}
          {allProposed && isClient && proposedByFreelancer && (
            <View style={styles.proposalBanner}>
              <Text style={styles.proposalBannerText}>
                Freelancer proposed a milestone plan. Review and approve to begin work.
              </Text>
              <View style={styles.proposalActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.approveBtn]}
                  onPress={handleApproveProposal}
                  disabled={approveMilestone.isPending}
                >
                  {approveMilestone.isPending ? (
                    <ActivityIndicator size="small" color={Colors.white} />
                  ) : (
                    <Text style={styles.actionBtnText}>Approve Plan</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {allProposed && isFreelancer && proposedByClient && (
            <View style={styles.proposalBanner}>
              <Text style={styles.proposalBannerText}>
                Client suggested changes to the milestone plan. Review and accept.
              </Text>
              <TouchableOpacity
                style={[styles.actionBtn, styles.approveBtn]}
                onPress={handleApproveProposal}
                disabled={approveMilestone.isPending}
              >
                {approveMilestone.isPending ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.actionBtnText}>Accept Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* Milestone Cards */}
          {milestones.map((milestone, idx) => {
            const config = STATUS_CONFIG[milestone.status] ?? STATUS_CONFIG.locked;
            const isActive = milestone.status === 'active' || milestone.status === 'revision';
            const isSubmitted = milestone.status === 'submitted';
            const isReleased = milestone.status === 'released';
            const isLocked = milestone.status === 'locked' || milestone.status === 'proposed';

            return (
              <View
                key={milestone._id}
                style={[
                  styles.milestoneCard,
                  isLocked && styles.milestoneCardLocked,
                  isReleased && styles.milestoneCardReleased,
                ]}
              >
                <View style={styles.milestoneRow}>
                  <View style={[styles.milestoneIndex, { backgroundColor: isLocked ? Colors.gray200 : Colors.accentNavy }]}>
                    {isReleased ? (
                      <Icon name="check" size={12} color={Colors.white} />
                    ) : (
                      <Text style={styles.milestoneIndexText}>{idx + 1}</Text>
                    )}
                  </View>
                  <View style={styles.milestoneInfo}>
                    <Text style={[styles.milestoneTitle, isLocked && styles.milestoneTitleLocked]}>
                      {milestone.title}
                    </Text>
                    <Text style={styles.milestoneAmount}>
                      {formatCurrency(milestone.amount, milestone.currency)} ·{' '}
                      {/* 'inherit' is CSS, not a valid RN color — it left this
                          text with no resolvable colour. Omit the colour entirely
                          so it inherits from the parent <Text> instead. */}
                      <Text style={isLocked ? { color: Colors.textMuted } : undefined}>
                        {isLocked ? 'Locked' : config.label}
                      </Text>
                      {milestone.deadline
                        ? ` — deadline ${new Date(milestone.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                        : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: config.bg }]}>
                    <Text style={[styles.statusText, { color: config.color }]}>{config.label}</Text>
                  </View>
                </View>

                {/* Action buttons */}
                {isFreelancer && isActive && (
                  <TouchableOpacity
                    style={styles.milestoneAction}
                    onPress={() => { setSelectedMilestone(milestone); setSubmitWorkVisible(true); }}
                  >
                    <Icon name="upload" size={14} color={Colors.accentNavy} />
                    <Text style={styles.milestoneActionText}>Submit Work</Text>
                  </TouchableOpacity>
                )}

                {isClient && isSubmitted && (
                  <View style={styles.milestoneActions}>
                    <TouchableOpacity
                      style={[styles.milestoneAction, styles.milestoneActionApprove]}
                      onPress={() => handleApproveRelease(milestone)}
                      disabled={approveRelease.isPending}
                    >
                      {approveRelease.isPending ? (
                        <ActivityIndicator size="small" color={Colors.white} />
                      ) : (
                        <>
                          <Icon name="check-circle" size={14} color={Colors.white} />
                          <Text style={[styles.milestoneActionText, { color: Colors.white }]}>Release Payment</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.milestoneAction, styles.milestoneActionRevision]}
                      onPress={() => { setSelectedMilestone(milestone); setRevisionVisible(true); }}
                    >
                      <Icon name="refresh-cw" size={14} color={Colors.warning} />
                      <Text style={[styles.milestoneActionText, { color: Colors.warning }]}>Request Revision</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Submit Work Modal */}
      <Modal visible={submitWorkVisible} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Submit Work</Text>
            <Text style={styles.modalSubtitle}>{selectedMilestone?.title}</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Describe the work you've completed..."
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={5}
              value={workDescription}
              onChangeText={setWorkDescription}
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { setSubmitWorkVisible(false); setWorkDescription(''); }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmitWork}
                disabled={requestRelease.isPending}
              >
                {requestRelease.isPending ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Work</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Request Revision Modal */}
      <Modal visible={revisionVisible} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Request Revision</Text>
            <Text style={styles.modalSubtitle}>{selectedMilestone?.title}</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Describe what changes are needed..."
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={5}
              value={revisionReason}
              onChangeText={setRevisionReason}
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { setRevisionVisible(false); setRevisionReason(''); }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: Colors.warning }]}
                onPress={handleRequestRevision}
                disabled={requestRevision.isPending}
              >
                {requestRevision.isPending ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.submitBtnText}>Send Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  body: {
    paddingHorizontal: Spacing.base,
    paddingBottom: 12,
    gap: 10,
  },
  proposalBanner: {
    backgroundColor: '#FFFBEB',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 10,
  },
  proposalBannerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: '#92400E',
    lineHeight: 18,
  },
  proposalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  milestoneCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.gray200,
    gap: 8,
  },
  milestoneCardLocked: {
    backgroundColor: Colors.gray100,
    opacity: 0.75,
  },
  milestoneCardReleased: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  milestoneIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  milestoneIndexText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
  },
  milestoneInfo: {
    flex: 1,
    minWidth: 0,
  },
  milestoneTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  milestoneTitleLocked: {
    color: Colors.textMuted,
  },
  milestoneAmount: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  statusText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: Typography.semibold,
  },
  milestoneActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  milestoneAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.gray100,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 44,
    justifyContent: 'center',
  },
  milestoneActionApprove: {
    backgroundColor: Colors.success,
  },
  milestoneActionRevision: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  milestoneActionText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveBtn: {
    backgroundColor: Colors.success,
  },
  actionBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 12,
  },
  modalTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  modalSubtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: -6,
  },
  textArea: {
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    padding: 12,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 110,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray300,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
  },
  submitBtn: {
    flex: 2,
    minHeight: 44,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
  },
});
