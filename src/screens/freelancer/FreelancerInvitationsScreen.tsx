/**
 * FreelancerInvitationsScreen
 * Mirrors the website's freelancer-dashboard InvitationsSection:
 * jobs clients invited this freelancer to (GET /api/freelancer/invitations).
 * Opening the screen marks them seen. The client is shown as initials only.
 */
import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useMyInvitations, useMarkInvitationsSeen} from '../../hooks/useProfile';
import {getCurrencySymbol} from '../../utils/currency';
import {SkeletonJobList} from '../../components/common/SkeletonLoader';
import type {MyInvitation} from '../../api/profileApi';

const timeAgo = (iso: string | null) => {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const skillName = (s: unknown) =>
  typeof s === 'string' ? s : (s as {name?: string})?.name ?? '';

export default function FreelancerInvitationsScreen() {
  const navigation = useNavigation<any>();
  const {data, isLoading, isError, refetch} = useMyInvitations();
  const markSeen = useMarkInvitationsSeen();
  const [refreshing, setRefreshing] = useState(false);

  const invitations = data?.invitations ?? [];
  const unseen = data?.unseen ?? 0;

  // Opening the screen marks every invitation as seen (website behaviour).
  const {mutate: markSeenMutate} = markSeen;
  useEffect(() => {
    if (unseen > 0) markSeenMutate();
  }, [unseen, markSeenMutate]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  // "View job" / "Apply" open the job (drawer with Apply) like the website's /jobs/:id.
  const openJob = (inv: MyInvitation) =>
    navigation.navigate('FreelancerSearch', {jobId: inv.jobId});

  const open = invitations.filter(i => i.job?.open);
  const closed = invitations.filter(i => !i.job?.open);

  const InvitationCard = ({inv}: {inv: MyInvitation}) => {
    const skills = (inv.job?.skills ?? []).map(skillName).filter(Boolean).slice(0, 6);
    const initials = inv.client?.initials || 'C';
    return (
      <View style={[styles.inviteCard, !inv.job.open && styles.inviteCardClosed]}>
        <View style={styles.inviteBody}>
          <View style={styles.inviteHeader}>
            <View style={styles.clientLeft}>
              <View style={styles.clientAvatar}>
                <Text style={styles.clientAvatarText}>
                  {initials.replace(/[.\s]/g, '').slice(0, 2) || 'C'}
                </Text>
              </View>
              <View>
                <Text style={styles.clientNameText}>{initials}</Text>
                <Text style={styles.inviteTimeText}>Invited {timeAgo(inv.invitedAt)}</Text>
              </View>
            </View>
            {!inv.viewedAt && inv.job.open && (
              <View style={styles.newBadge}>
                <Text style={styles.newBadgeText}>New</Text>
              </View>
            )}
          </View>

          <Text style={styles.jobTitle}>{inv.job.title}</Text>

          <View style={styles.metaRow}>
            <Text style={styles.metaBudget}>
              {inv.job.budget != null
                ? `${getCurrencySymbol(inv.job.currency)}${Number(inv.job.budget).toLocaleString('en-IN')}`
                : 'Budget not set'}
              {' · '}
              {inv.job.jobType === 'hourly' ? 'Hourly' : 'Fixed price'}
            </Text>
            {inv.job.projectDuration ? (
              <Text style={styles.metaDeadline}>{inv.job.projectDuration}</Text>
            ) : null}
          </View>

          {inv.job.description ? (
            <Text style={styles.jobDesc} numberOfLines={2}>
              {inv.job.description}
            </Text>
          ) : null}

          {skills.length > 0 && (
            <View style={styles.skillsRow}>
              {skills.map(skill => (
                <View key={skill} style={styles.skillChip}>
                  <Text style={styles.skillChipText}>{skill}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.viewBtn} onPress={() => openJob(inv)}>
              <Text style={styles.viewBtnText}>View job</Text>
            </TouchableOpacity>
            {inv.job.open && (
              <TouchableOpacity style={styles.acceptBtn} onPress={() => openJob(inv)}>
                <Text style={styles.acceptBtnText}>Apply</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-left" size={20} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Invitations</Text>
        <View style={{width: 36}} />
      </View>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />
        }>
        <Text style={styles.pageSub}>Jobs clients invited you to. Apply to the ones that fit you.</Text>

        {isLoading ? (
          <SkeletonJobList count={2} />
        ) : isError ? (
          <View style={styles.emptyPending}>
            <Text style={styles.emptyEmoji}>⚠️</Text>
            <Text style={styles.emptyTitle}>Could not load your invitations.</Text>
            <TouchableOpacity style={[styles.acceptBtn, styles.emptyBtn]} onPress={() => refetch()}>
              <Text style={styles.acceptBtnText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : invitations.length === 0 ? (
          <View style={styles.emptyPending}>
            <Text style={styles.emptyEmoji}>📬</Text>
            <Text style={styles.emptyTitle}>No invitations yet</Text>
            <Text style={styles.emptySub}>
              When a client invites you to a job, it shows up here. A complete profile gets more invitations.
            </Text>
            <TouchableOpacity
              style={[styles.acceptBtn, styles.emptyBtn]}
              onPress={() => navigation.navigate('FreelancerSearch')}>
              <Text style={styles.acceptBtnText}>Find jobs</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {open.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Open ({open.length})</Text>
                {open.map(inv => (
                  <InvitationCard key={inv._id} inv={inv} />
                ))}
              </View>
            )}
            {closed.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, {color: Colors.textMuted}]}>
                  No longer open ({closed.length})
                </Text>
                {closed.map(inv => (
                  <InvitationCard key={inv._id} inv={inv} />
                ))}
              </View>
            )}
          </>
        )}

        <View style={{height: 24}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  backBtn: {width: 36, height: 36, justifyContent: 'center', alignItems: 'center'},
  headerTitle: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text},
  scrollContent: {padding: Spacing.lg},
  pageSub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.lg},

  section: {marginBottom: Spacing.xl},
  sectionTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: Spacing.md},

  inviteCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, borderWidth: 1, borderColor: Colors.gray200, marginBottom: Spacing.md, overflow: 'hidden', ...Shadows.sm},
  inviteCardClosed: {opacity: 0.6},
  inviteBody: {padding: Spacing.lg},
  inviteHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.md},
  clientLeft: {flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1},
  clientAvatar: {width: 40, height: 40, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.accentNavy},
  clientAvatarText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.sm},
  clientNameText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  inviteTimeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2},
  newBadge: {backgroundColor: '#fff7ed', paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full},
  newBadgeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#c2410c', fontWeight: Typography.medium},

  jobTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: Spacing.xs},
  jobDesc: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginBottom: Spacing.sm},

  metaRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm},
  metaBudget: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text, fontWeight: Typography.medium},
  metaDeadline: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary},

  skillsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md},
  skillChip: {backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: '#bfdbfe'},
  skillChipText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#1d4ed8', fontWeight: Typography.medium},

  actionRow: {flexDirection: 'row', gap: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.md},
  acceptBtn: {flex: 1, height: 44, borderRadius: BorderRadius.lg, backgroundColor: Colors.accent, justifyContent: 'center', alignItems: 'center'},
  acceptBtnText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm},
  viewBtn: {flex: 1, height: 44, paddingHorizontal: 16, borderRadius: BorderRadius.lg, backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.gray300, justifyContent: 'center', alignItems: 'center'},
  viewBtnText: {color: Colors.textSecondary, fontFamily: Fonts.family, fontWeight: Typography.medium, fontSize: Typography.sm},

  emptyPending: {alignItems: 'center', paddingVertical: 40, paddingHorizontal: Spacing.lg, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, borderWidth: 1, borderColor: Colors.gray200, marginBottom: Spacing.lg},
  emptyEmoji: {fontFamily: Fonts.family, fontSize: 40, marginBottom: Spacing.sm},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 4},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center'},
  emptyBtn: {flex: 0, paddingHorizontal: 24, marginTop: Spacing.md},
});
