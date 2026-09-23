/**
 * PinnedJobBar — shows job assignment status below the chat header
 * States: Discussion in Progress → Job Assigned (with Escrow) → Job Completed
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import LinearGradient from 'react-native-linear-gradient';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { formatCurrency } from '../../utils/chatUtils';
import { useAuthStore } from '../../store/authStore';

interface Props {
  pinnedJob: any;
  assigned: boolean;
  escrowBalance?: {
    deposited: number;
    released: number;
    held: number;
    currency: string;
  } | null;
  onAssignPress?: () => void;
}

export default function PinnedJobBar({ pinnedJob, assigned, escrowBalance, onAssignPress }: Props) {
  const { user } = useAuthStore();
  const isClient = user?.role === 'client';

  if (!pinnedJob) return null;

  const currency = pinnedJob.jobCurrency || 'INR';
  const isCompleted = pinnedJob.jobStatus === 'completed';

  if (isCompleted) {
    return (
      <View style={styles.completedBar}>
        <View style={styles.completedContent}>
          <View style={styles.completedIconWrap}>
            <Icon name="check-circle" size={20} color={Colors.white} />
          </View>
          <View>
            <Text style={styles.completedTitle}>Job completed!</Text>
            <Text style={styles.completedSub}>{pinnedJob.jobTitle} — All milestones released</Text>
          </View>
        </View>
      </View>
    );
  }

  if (assigned) {
    return (
      <View style={styles.assignedBarWrapper}>
        {/* Assigned header */}
        <View style={styles.assignedHeader}>
          <View style={styles.assignedHeaderLeft}>
            <View style={styles.assignedIconWrap}>
              <Icon name="shield" size={14} color={Colors.white} />
            </View>
            <View>
              <Text style={styles.assignedLabel}>JOB ASSIGNED</Text>
              <Text style={styles.assignedTitle}>{pinnedJob.jobTitle}</Text>
            </View>
          </View>
          <View style={styles.assignedBadge}>
            <Icon name="check-circle" size={12} color={Colors.success} />
            <Text style={styles.assignedBadgeText}>Assigned</Text>
          </View>
        </View>

        {/* Escrow Balance Row */}
        {escrowBalance && (
          <View style={styles.escrowRow}>
            <Icon name="credit-card" size={12} color={Colors.textMuted} style={{ marginRight: 6 }} />
            <Text style={styles.escrowLabel}>Escrow balance</Text>
            <View style={styles.escrowColumns}>
              <View style={styles.escrowCol}>
                <Text style={styles.escrowTitle}>Deposited</Text>
                <Text style={styles.escrowValue}>
                  {formatCurrency(escrowBalance.deposited, currency)}
                </Text>
              </View>
              <View style={styles.escrowCol}>
                <Text style={styles.escrowTitle}>Released</Text>
                <Text style={[styles.escrowValue, { color: Colors.success }]}>
                  {formatCurrency(escrowBalance.released, currency)}
                </Text>
              </View>
              <View style={styles.escrowCol}>
                <Text style={styles.escrowTitle}>Held</Text>
                <Text style={[styles.escrowValue, { color: Colors.warning }]}>
                  {formatCurrency(escrowBalance.held, currency)}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>
    );
  }

  // Discussion in Progress
  return (
    <View style={styles.discussionBar}>
      <View style={styles.discussionLeft}>
        <View style={styles.discussionIcon}>
          <Icon name="clock" size={13} color={Colors.warning} />
        </View>
        <View>
          <Text style={styles.discussionLabel}>DISCUSSION IN PROGRESS</Text>
          <Text style={styles.discussionTitle}>{pinnedJob.jobTitle}</Text>
          {pinnedJob.jobBudget ? (
            <Text style={styles.discussionBudget}>
              💰 {formatCurrency(pinnedJob.jobBudget, currency)}
            </Text>
          ) : null}
        </View>
      </View>
      {isClient && onAssignPress && (
        <TouchableOpacity style={styles.assignBtn} onPress={onAssignPress} activeOpacity={0.8}>
          <Text style={styles.assignBtnText}>Assign Job</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // ── Discussion In Progress ──────────────────────────────────────────────────
  discussionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
  },
  discussionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  discussionIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  discussionLabel: {
    fontFamily: Fonts.family,
    fontSize: 9,
    fontWeight: Typography.bold,
    color: '#92400E',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  discussionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  discussionBudget: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  assignBtn: {
    backgroundColor: Colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    ...Shadows.sm,
  },
  assignBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
  },

  // ── Job Assigned ────────────────────────────────────────────────────────────
  assignedBarWrapper: {
    backgroundColor: '#F0FDF4',
    borderBottomWidth: 1,
    borderBottomColor: '#BBF7D0',
  },
  assignedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
  },
  assignedHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  assignedIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignedLabel: {
    fontFamily: Fonts.family,
    fontSize: 9,
    fontWeight: Typography.bold,
    color: '#166534',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  assignedTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  assignedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    gap: 4,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  assignedBadgeText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: '#166534',
  },
  escrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#BBF7D0',
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
  },
  escrowLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginRight: 'auto',
  },
  escrowColumns: {
    flexDirection: 'row',
    gap: 16,
  },
  escrowCol: {
    alignItems: 'flex-end',
  },
  escrowTitle: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textMuted,
  },
  escrowValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },

  // ── Job Completed ────────────────────────────────────────────────────────────
  completedBar: {
    backgroundColor: Colors.success,
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
  },
  completedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  completedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  completedTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  completedSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
});
