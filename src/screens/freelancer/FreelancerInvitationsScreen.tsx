import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';

type InvitationStatus = 'pending' | 'accepted' | 'declined';

interface Invitation {
  id: string;
  clientName: string;
  clientLocation: string;
  clientInitials: string;
  clientColor: string;
  clientRating: number;
  clientReviews: number;
  clientSpent: string;
  jobTitle: string;
  jobDescription: string;
  budget: string;
  budgetType: string;
  skills: string[];
  postedTime: string;
  invitedTime: string;
  deadline: string;
}

const mockInvitations: Invitation[] = [
  {
    id: '1',
    clientName: 'Alpha Corp',
    clientLocation: 'United States',
    clientInitials: 'AC',
    clientColor: '#3b82f6',
    clientRating: 4.8,
    clientReviews: 34,
    clientSpent: '$12,400',
    jobTitle: 'Frontend Developer Needed for SaaS Platform',
    jobDescription:
      "We're looking for an experienced React developer to help build our SaaS dashboard. The project involves building reusable components, integrating REST APIs, and optimizing performance for large datasets.",
    budget: '$500 – $1,200',
    budgetType: 'Fixed Price',
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'REST API'],
    postedTime: '2 hours ago',
    invitedTime: '1 hour ago',
    deadline: '2 weeks',
  },
  {
    id: '2',
    clientName: 'TechNova Ltd',
    clientLocation: 'United Kingdom',
    clientInitials: 'TN',
    clientColor: '#8b5cf6',
    clientRating: 5.0,
    clientReviews: 18,
    clientSpent: '$8,900',
    jobTitle: 'React Native Mobile App – Android & iOS',
    jobDescription:
      'Need an experienced React Native developer to update our existing mobile app for Android 15/16 compatibility and test on iOS with TestFlight. Codebase is well-structured and documented.',
    budget: '$800 – $1,500',
    budgetType: 'Fixed Price',
    skills: ['React Native', 'Android', 'iOS', 'TestFlight'],
    postedTime: '5 hours ago',
    invitedTime: '3 hours ago',
    deadline: '1 week',
  },
  {
    id: '3',
    clientName: 'GreenLeaf Inc.',
    clientLocation: 'Canada',
    clientInitials: 'GL',
    clientColor: '#22c55e',
    clientRating: 4.6,
    clientReviews: 52,
    clientSpent: '$31,200',
    jobTitle: 'Full Stack Developer – E-commerce Platform',
    jobDescription:
      'We need a full stack developer to build new features on our Shopify-based e-commerce store, including custom checkout flows, third-party integrations, and performance improvements.',
    budget: '$30/hr',
    budgetType: 'Hourly',
    skills: ['Shopify', 'JavaScript', 'Node.js', 'REST API'],
    postedTime: '1 day ago',
    invitedTime: '20 hours ago',
    deadline: 'Ongoing',
  },
];

const renderStars = (rating: number) =>
  Array.from({length: 5}, (_, i) => (
    <Text key={i} style={{color: i < Math.round(rating) ? '#f59e0b' : '#d1d5db', fontFamily: Fonts.family, fontSize: 12}}>
      ★
    </Text>
  ));

export default function FreelancerInvitationsScreen() {
  const [statuses, setStatuses] = useState<Record<string, InvitationStatus>>(
    () => Object.fromEntries(mockInvitations.map(inv => [inv.id, 'pending'])),
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await new Promise<void>(resolve => setTimeout(() => resolve(), 800));
    setRefreshing(false);
  };

  const handleAccept = (id: string) => setStatuses(prev => ({...prev, [id]: 'accepted'}));
  const handleDecline = (id: string) => setStatuses(prev => ({...prev, [id]: 'declined'}));

  const pending = mockInvitations.filter(i => statuses[i.id] === 'pending');
  const responded = mockInvitations.filter(i => statuses[i.id] !== 'pending');

  const pendingCount = pending.length;
  const acceptedCount = responded.filter(i => statuses[i.id] === 'accepted').length;
  const declinedCount = responded.filter(i => statuses[i.id] === 'declined').length;

  const InvitationCard = ({invitation}: {invitation: Invitation}) => {
    const status = statuses[invitation.id];
    const isExpanded = expandedId === invitation.id;

    return (
      <View
        style={[
          styles.inviteCard,
          status === 'accepted' && styles.inviteCardAccepted,
          status === 'declined' && styles.inviteCardDeclined,
        ]}>
        {/* Status Ribbon */}
        {status !== 'pending' && (
          <View style={[styles.ribbon, status === 'accepted' ? styles.ribbonAccepted : styles.ribbonDeclined]}>
            <Text style={[styles.ribbonText, status === 'accepted' ? styles.ribbonTextAccepted : styles.ribbonTextDeclined]}>
              {status === 'accepted' ? '✓ Invitation Accepted' : '✕ Invitation Declined'}
            </Text>
          </View>
        )}

        <View style={styles.inviteBody}>
          {/* Header: Client + Time */}
          <View style={styles.inviteHeader}>
            <View style={styles.clientLeft}>
              <View style={[styles.clientAvatar, {backgroundColor: invitation.clientColor}]}>
                <Text style={styles.clientAvatarText}>{invitation.clientInitials}</Text>
              </View>
              <View>
                <Text style={styles.clientNameText}>{invitation.clientName}</Text>
                <Text style={styles.clientLocation}>📍 {invitation.clientLocation}</Text>
                <View style={styles.starsRow}>{renderStars(invitation.clientRating)}</View>
              </View>
            </View>
            <View style={styles.inviteTimeCol}>
              <Text style={styles.inviteTimeText}>🕐 {invitation.invitedTime}</Text>
              <View style={styles.newBadge}>
                <Text style={styles.newBadgeText}>New Invitation</Text>
              </View>
            </View>
          </View>

          {/* Job Title */}
          <Text style={styles.jobTitle}>{invitation.jobTitle}</Text>

          {/* Description */}
          <Text style={[styles.jobDesc, !isExpanded && {maxHeight: 60, overflow: 'hidden'}]} numberOfLines={isExpanded ? undefined : 3}>
            {invitation.jobDescription}
          </Text>
          {invitation.jobDescription.length > 120 && (
            <TouchableOpacity onPress={() => setExpandedId(isExpanded ? null : invitation.id)}>
              <Text style={styles.readMoreText}>{isExpanded ? 'Show less' : 'Read more'}</Text>
            </TouchableOpacity>
          )}

          {/* Meta info */}
          <View style={styles.metaRow}>
            <Text style={styles.metaBudget}>💲 {invitation.budget}</Text>
            <View style={styles.metaBadge}>
              <Text style={styles.metaBadgeText}>{invitation.budgetType}</Text>
            </View>
            <Text style={styles.metaDeadline}>📅 {invitation.deadline}</Text>
            <Text style={styles.metaSpent}>💼 Spent {invitation.clientSpent}</Text>
          </View>

          {/* Skills */}
          <View style={styles.skillsRow}>
            {invitation.skills.map(skill => (
              <View key={skill} style={styles.skillChip}>
                <Text style={styles.skillChipText}>{skill}</Text>
              </View>
            ))}
          </View>

          {/* Action Buttons */}
          {status === 'pending' && (
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.acceptBtn} onPress={() => handleAccept(invitation.id)}>
                <Text style={styles.acceptBtnText}>✓ Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.declineBtn} onPress={() => handleDecline(invitation.id)}>
                <Text style={styles.declineBtnText}>✕ Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.viewBtn}>
                <Text style={styles.viewBtnText}>View Job</Text>
              </TouchableOpacity>
            </View>
          )}
          {status === 'accepted' && (
            <View style={styles.actionRow}>
              <TouchableOpacity style={[styles.acceptBtn, {backgroundColor: Colors.success}]}>
                <Text style={styles.acceptBtnText}>Send Proposal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.viewBtn}>
                <Text style={styles.viewBtnText}>View Job</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />}>

        <Text style={styles.pageTitle}>Invitations</Text>
        <Text style={styles.pageSub}>Clients have personally invited you to apply for these projects.</Text>

        {/* Summary Bar */}
        <View style={styles.summaryBar}>
          <View style={[styles.summaryItem, {borderColor: '#bfdbfe'}]}>
            <Text style={[styles.summaryCount, {color: '#2563eb'}]}>{pendingCount}</Text>
            <Text style={styles.summaryLabel}>Pending</Text>
          </View>
          <View style={[styles.summaryItem, {borderColor: '#bbf7d0'}]}>
            <Text style={[styles.summaryCount, {color: '#16a34a'}]}>{acceptedCount}</Text>
            <Text style={styles.summaryLabel}>Accepted</Text>
          </View>
          <View style={[styles.summaryItem, {borderColor: Colors.gray300}]}>
            <Text style={[styles.summaryCount, {color: Colors.textMuted}]}>{declinedCount}</Text>
            <Text style={styles.summaryLabel}>Declined</Text>
          </View>
        </View>

        {/* Pending Invitations */}
        {pending.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Pending Invitations</Text>
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>{pending.length}</Text>
              </View>
            </View>
            {pending.map(inv => <InvitationCard key={inv.id} invitation={inv} />)}
          </View>
        )}

        {pending.length === 0 && (
          <View style={styles.emptyPending}>
            <Text style={styles.emptyEmoji}>📬</Text>
            <Text style={styles.emptyTitle}>No pending invitations</Text>
            <Text style={styles.emptySub}>You're all caught up!</Text>
          </View>
        )}

        {/* Responded */}
        {responded.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Previously Responded</Text>
            {responded.map(inv => <InvitationCard key={inv.id} invitation={inv} />)}
          </View>
        )}

        <View style={{height: 24}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  scrollContent: {padding: Spacing.lg},
  pageTitle: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.text},
  pageSub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4, marginBottom: Spacing.lg},

  // Summary
  summaryBar: {flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.xl},
  summaryItem: {flex: 1, borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.md, alignItems: 'center', backgroundColor: Colors.white},
  summaryCount: {fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold},
  summaryLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},

  section: {marginBottom: Spacing.xl},
  sectionHeader: {flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md},
  sectionTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text},
  pendingBadge: {backgroundColor: Colors.accentNavy, paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full},
  pendingBadgeText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.bold},

  // Invite Card
  inviteCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, borderWidth: 1, borderColor: Colors.gray200, marginBottom: Spacing.md, overflow: 'hidden', ...Shadows.sm},
  inviteCardAccepted: {borderColor: '#bbf7d0', backgroundColor: '#f0fdf4'},
  inviteCardDeclined: {borderColor: Colors.gray200, opacity: 0.7},

  ribbon: {paddingHorizontal: Spacing.md, paddingVertical: 8},
  ribbonAccepted: {backgroundColor: '#dcfce7'},
  ribbonDeclined: {backgroundColor: Colors.primaryLight},
  ribbonText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold},
  ribbonTextAccepted: {color: '#16a34a'},
  ribbonTextDeclined: {color: Colors.textMuted},

  inviteBody: {padding: Spacing.lg},
  inviteHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.md},
  clientLeft: {flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, flex: 1},
  clientAvatar: {width: 40, height: 40, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center', flexShrink: 0},
  clientAvatarText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.sm},
  clientNameText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  clientLocation: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},
  starsRow: {flexDirection: 'row', marginTop: 2},
  inviteTimeCol: {alignItems: 'flex-end'},
  inviteTimeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  newBadge: {backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full, marginTop: 4},
  newBadgeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#2563eb', fontWeight: Typography.medium},

  jobTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: Spacing.xs},
  jobDesc: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginBottom: Spacing.xs},
  readMoreText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.accentNavy, fontWeight: Typography.semibold, marginBottom: Spacing.sm},

  metaRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md},
  metaBudget: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text, fontWeight: Typography.medium},
  metaBadge: {backgroundColor: Colors.primaryLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full},
  metaBadgeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary},
  metaDeadline: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary},
  metaSpent: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary},

  skillsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md},
  skillChip: {backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: '#bfdbfe'},
  skillChipText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#1d4ed8', fontWeight: Typography.medium},

  actionRow: {flexDirection: 'row', gap: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.md},
  acceptBtn: {flex: 1, height: 44, borderRadius: BorderRadius.lg, backgroundColor: Colors.accent, justifyContent: 'center', alignItems: 'center'},
  acceptBtnText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm},
  declineBtn: {flex: 1, height: 44, borderRadius: BorderRadius.lg, backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.gray300, justifyContent: 'center', alignItems: 'center'},
  declineBtnText: {color: Colors.textSecondary, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm},
  viewBtn: {height: 44, paddingHorizontal: 16, borderRadius: BorderRadius.lg, backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.gray300, justifyContent: 'center', alignItems: 'center'},
  viewBtnText: {color: Colors.textSecondary, fontFamily: Fonts.family, fontWeight: Typography.medium, fontSize: Typography.sm},

  // Empty
  emptyPending: {alignItems: 'center', paddingVertical: 40, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, borderWidth: 1, borderColor: Colors.gray200, marginBottom: Spacing.lg},
  emptyEmoji: {fontFamily: Fonts.family, fontSize: 40, marginBottom: Spacing.sm},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 4},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});
