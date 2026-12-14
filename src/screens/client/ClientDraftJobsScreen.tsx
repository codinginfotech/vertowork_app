import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatBudget } from '../../utils/currency';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useGetClientDrafts, useDeleteClientDraft } from '../../hooks/useProfile';
import { SkeletonJobList } from '../../components/common/SkeletonLoader';
import ClientHeader from '../../components/common/ClientHeader';
import ClientDrawer from '../../components/common/ClientDrawer';
import { useNavigation } from '@react-navigation/native';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { centeredContent } from './responsiveLayout';
import { apiErrorMessage } from '../../utils/errors';

const formatRelativeDate = (dateString?: string): string => {
  if (!dateString) return 'Recently';
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  }
  const months = Math.floor(diffDays / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
};

export default function ClientDraftJobsScreen() {
  const navigation = useNavigation<any>();
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  const businessId = useActiveBusinessPageId();
  const { data, isLoading, isError, refetch } = useGetClientDrafts(businessId);
  const deleteDraft = useDeleteClientDraft();

  const drafts = data?.drafts || [];

  const goOverview = () => navigation.navigate('ClientHome', { screen: 'Overview' });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleDelete = (draftId: string, title: string) => {
    Alert.alert(
      'Delete Draft',
      `${title ? `"${title}"\n\n` : ''}This draft will be permanently deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (deleteDraft.isPending) return;
            deleteDraft.mutate(draftId, {
              onSuccess: () => Alert.alert('Draft Deleted', 'Draft deleted.'),
              onError: (err: any) =>
                Alert.alert('Error', apiErrorMessage(err, 'Failed to delete draft. Please try again.')),
            });
          },
        },
      ],
    );
  };

  const handlePublish = (draft: any) => {
    // Navigate to step 5 of post job wizard to verify payment option and publish
    navigation.navigate('PostJob', { draftData: draft, initialStep: 5 });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader showBack onBack={goOverview} showMenu={true} onMenuPress={() => setDrawerVisible(true)} />
        <ScrollView style={styles.container} contentContainerStyle={centeredContent} showsVerticalScrollIndicator={false}>
          <SkeletonJobList count={3} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <ClientHeader showBack onBack={goOverview} showMenu={true} onMenuPress={() => setDrawerVisible(true)} />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, centeredContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />
        }>

        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.flex1}>
            <Text style={styles.pageTitle}>Draft Jobs</Text>
            <Text style={styles.pageSub}>
              {drafts.length} draft{drafts.length !== 1 ? 's' : ''} saved
            </Text>
          </View>
        </View>

        {/* Empty State */}
        {isError && drafts.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Couldn't load drafts</Text>
            <Text style={styles.emptySub}>Check your connection and pull down to try again.</Text>
          </View>
        ) : drafts.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Text style={styles.emptyEmoji}>📄</Text>
            </View>
            <Text style={styles.emptyTitle}>No drafts yet</Text>
            <Text style={styles.emptySub}>
              Save a job posting as a draft and it will appear here for you to review and publish.
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {drafts.map((draft: any) => (
              <View key={draft._id} style={styles.draftCard}>
                {/* Card Header */}
                <View style={styles.cardTop}>
                  <View style={styles.draftBadge}>
                    <Icon name="file-text" size={12} color="#2563eb" />
                    <Text style={styles.draftBadgeText}>Draft</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.menuBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Delete Draft"
                    onPress={() => handleDelete(draft._id, draft.title)}>
                    <Icon name="trash-2" size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>

                {/* Title */}
                <Text style={styles.draftTitle} numberOfLines={2}>
                  {draft.title || 'Untitled job'}
                </Text>

                {/* Description preview */}
                {draft.description ? (
                  <Text style={styles.draftDesc} numberOfLines={2}>
                    {draft.description}
                  </Text>
                ) : (
                  <Text style={styles.draftDescEmpty}>No description — incomplete draft</Text>
                )}

                {/* Meta info */}
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Icon name="clock" size={13} color={Colors.textMuted} />
                    <Text style={styles.metaText}>
                      Last edited {formatRelativeDate(draft.updatedAt || draft.createdAt)}
                    </Text>
                  </View>
                  {draft.budget && (
                    <View style={styles.metaItem}>
                      <Icon name="dollar-sign" size={13} color={Colors.textMuted} />
                      <Text style={styles.metaText}>Budget: {formatBudget(draft.budget, draft.currency || 'INR')}</Text>
                    </View>
                  )}
                </View>

                {/* Skills chips */}
                {draft.skills?.length > 0 && (
                  <View style={styles.skillsRow}>
                    {draft.skills.slice(0, 4).map((skill: string) => (
                      <View key={skill} style={styles.skillChip}>
                        <Text style={styles.skillChipText}>{skill}</Text>
                      </View>
                    ))}
                    {draft.skills.length > 4 && (
                      <View style={styles.skillChip}>
                        <Text style={styles.skillChipText}>+{draft.skills.length - 4}</Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Completeness indicator */}
                <View style={styles.completenessRow}>
                  <View style={styles.completenessItem}>
                    <Icon
                      name={draft.title ? 'check-circle' : 'circle'}
                      size={14}
                      color={draft.title ? Colors.success : Colors.textMuted}
                    />
                    <Text style={[styles.completenessText, { color: draft.title ? Colors.success : Colors.textMuted }]}>
                      Title
                    </Text>
                  </View>
                  <View style={styles.completenessItem}>
                    <Icon
                      name={draft.description ? 'check-circle' : 'circle'}
                      size={14}
                      color={draft.description ? Colors.success : Colors.textMuted}
                    />
                    <Text style={[styles.completenessText, { color: draft.description ? Colors.success : Colors.textMuted }]}>
                      Description
                    </Text>
                  </View>
                  <View style={styles.completenessItem}>
                    <Icon
                      name={draft.budget ? 'check-circle' : 'circle'}
                      size={14}
                      color={draft.budget ? Colors.success : Colors.textMuted}
                    />
                    <Text style={[styles.completenessText, { color: draft.budget ? Colors.success : Colors.textMuted }]}>
                      Budget
                    </Text>
                  </View>
                </View>

                {/* Action buttons */}
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.editBtn}
                    onPress={() => navigation.navigate('PostJob', { draftData: draft })}>
                    <Icon name="edit-2" size={14} color="#1B365D" />
                    <Text style={styles.editBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.postBtn}
                    onPress={() => handlePublish(draft)}>
                    <Icon name="send" size={14} color={Colors.white} />
                    <Text style={styles.postBtnText}>Post Job</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Create new draft CTA */}
        <TouchableOpacity style={styles.newDraftCard} onPress={() => navigation.navigate('PostJob')}>
          <View style={styles.newDraftIconWrap}>
            <Icon name="plus" size={28} color={Colors.accent} />
          </View>
          <Text style={styles.newDraftTitle}>Post a new job</Text>
          <Text style={styles.newDraftSub}>Create a new job posting</Text>
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Drawer */}
      <ClientDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  scrollContent: { padding: Spacing.lg },
  flex1: { flex: 1, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.lg },
  pageTitle: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy },
  pageSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 60, marginBottom: Spacing.xl },
  emptyIconWrap: { width: 80, height: 80, borderRadius: BorderRadius.full, backgroundColor: Colors.primaryMid, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md },
  emptyEmoji: { fontFamily: Fonts.family, fontSize: 36 },
  emptyTitle: { fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 8 },
  emptySub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 24, lineHeight: 20 },
  draftCard: { flexGrow: 1, flexBasis: 300, minWidth: 0, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  draftBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  draftBadgeText: { fontFamily: Fonts.family, fontSize: Typography.xs, color: '#2563eb', fontWeight: Typography.semibold },
  menuBtn: { width: 36, height: 36, borderRadius: BorderRadius.md, backgroundColor: '#fef2f2', justifyContent: 'center', alignItems: 'center' },
  draftTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: Spacing.xs },
  draftDesc: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginBottom: Spacing.md },
  draftDescEmpty: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textMuted, fontStyle: 'italic', marginBottom: Spacing.md },
  metaRow: { gap: Spacing.sm, marginBottom: Spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  metaText: { flexShrink: 1, fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md },
  skillChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  skillChipText: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  completenessRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.lg, rowGap: Spacing.xs, marginBottom: Spacing.lg, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.md },
  completenessItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  completenessText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.medium },
  actionRow: { flexDirection: 'row', gap: Spacing.sm },
  editBtn: { flex: 1, minHeight: 44, paddingHorizontal: Spacing.xs, borderRadius: BorderRadius.lg, borderWidth: 2, borderColor: Colors.accentNavy, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.xs },
  editBtnText: { color: Colors.accentNavy, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm },
  postBtn: { flex: 1, minHeight: 44, paddingHorizontal: Spacing.xs, borderRadius: BorderRadius.lg, backgroundColor: Colors.accent, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.xs },
  postBtnText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm },
  newDraftCard: { borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.gray300, borderRadius: BorderRadius.xl, backgroundColor: Colors.white, paddingVertical: 40, alignItems: 'center', marginBottom: Spacing.md },
  newDraftIconWrap: { width: 64, height: 64, borderRadius: BorderRadius.full, backgroundColor: Colors.accentGlow, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md },
  newDraftTitle: { textAlign: 'center', fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accent, marginBottom: 4 },
  newDraftSub: { textAlign: 'center', paddingHorizontal: Spacing.md, fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
});
