/**
 * ClientJobDetailScreen
 * Mirrors the website's client-dashboard/current-jobs/[id] page:
 *  - job summary
 *  - applicants (proposals) with All / Shortlisted tabs
 *  - resume video playback where the freelancer supplied one
 *  - shortlist / unshortlist  (PATCH /api/proposals/:id)
 *  - message -> find-or-create chat -> open the discussion for that job
 */
import React, {useMemo, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import Video from 'react-native-video';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  useJobProposals,
  useSetProposalShortlist,
  useGetResumeVideosByUserId,
} from '../../hooks/useProfile';
import {findOrCreateChat} from '../../api/chatApi';
import AgencyLogo, {AgencyTag} from '../../components/account/AgencyLogo';
import {formatBudget} from '../../utils/currency';
import {API_BASE_URL} from '../../config/env';
import {MainStackParamList} from '../../navigation/AppNavigator';
import ScreenHeader from '../../components/common/ScreenHeader';
import {centeredContent} from './responsiveLayout';
import { apiErrorMessage } from '../../utils/errors';

type Tab = 'all' | 'shortlisted';

const absoluteUrl = (u?: string) =>
  !u ? '' : u.startsWith('http') ? u : `${API_BASE_URL}${u}`;

export default function ClientJobDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<MainStackParamList, 'ClientJobDetail'>>();
  const {jobId, jobTitle, budget, currency, status, proposalCount} = route.params;

  const [tab, setTab] = useState<Tab>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [messagingId, setMessagingId] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  const {data, isLoading, refetch} = useJobProposals(jobId);
  const shortlistMut = useSetProposalShortlist(jobId);

  const proposals: any[] = useMemo(() => {
    const raw = (data as any)?.proposals ?? (data as any)?.data ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [data]);

  const shortlistedCount = proposals.filter(p => p.status === 'shortlisted').length;

  const visible = useMemo(
    () =>
      tab === 'shortlisted'
        ? proposals.filter(p => p.status === 'shortlisted')
        : proposals,
    [proposals, tab],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const toggleShortlist = (p: any) => {
    shortlistMut.mutate(
      {
        proposalId: p._id,
        action: p.status === 'shortlisted' ? 'unshortlist' : 'shortlist',
      },
      {
        onError: (err: any) =>
          Alert.alert('Could not update', apiErrorMessage(err, 'Please try again.')),
      },
    );
  };

  /** Website behaviour: find-or-create the chat for this job, then open it. */
  const messageFreelancer = async (p: any) => {
    const freelancerId =
      typeof p.freelancerId === 'string' ? p.freelancerId : p.freelancerId?._id;
    if (!freelancerId) {
      Alert.alert('Cannot open chat', 'This proposal has no freelancer attached.');
      return;
    }
    setMessagingId(p._id);
    try {
      const res = await findOrCreateChat(freelancerId, jobId);
      navigation.navigate('ChatDetail', {
        chatId: res.chatId,
        otherUserId: freelancerId,
        otherUserName: p.freelancerProfile?.name || 'Freelancer',
        jobId,
      });
    } catch (err: any) {
      Alert.alert('Could not open chat', apiErrorMessage(err, 'Please try again.'));
    } finally {
      setMessagingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScreenHeader title={jobTitle || 'Job Details'} />

      <ScrollView
        contentContainerStyle={[styles.content, centeredContent]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}>
        {/* Job summary */}
        <View style={styles.jobCard}>
          <Text style={styles.jobTitle}>{jobTitle}</Text>
          <View style={styles.jobMetaRow}>
            <View style={styles.jobMeta}>
              <Text style={styles.metaLabel}>Budget</Text>
              <Text style={styles.metaValue}>{formatBudget(budget, currency)}</Text>
            </View>
            <View style={styles.jobMeta}>
              <Text style={styles.metaLabel}>Status</Text>
              <Text style={styles.metaValue}>{status || '—'}</Text>
            </View>
            <View style={styles.jobMeta}>
              <Text style={styles.metaLabel}>Applicants</Text>
              <Text style={styles.metaValue}>
                {proposals.length || proposalCount || 0}
              </Text>
            </View>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {[
            {id: 'all' as Tab, label: `All (${proposals.length})`},
            {id: 'shortlisted' as Tab, label: `Shortlisted (${shortlistedCount})`},
          ].map(t => (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabBtn, tab === t.id && styles.tabBtnActive]}
              hitSlop={{top: 6, bottom: 6}}
              onPress={() => setTab(t.id)}>
              <Text style={[styles.tabText, tab === t.id && styles.tabTextActive]} numberOfLines={1}>
                {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Applicants */}
        {isLoading ? (
          <ActivityIndicator
            size="large"
            color={Colors.accentNavy}
            style={{marginTop: 40}}
          />
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="users" size={44} color={Colors.gray300} />
            <Text style={styles.emptyText}>
              {tab === 'shortlisted'
                ? 'No shortlisted applicants yet.'
                : 'No one has applied to this job yet.'}
            </Text>
          </View>
        ) : (
          visible.map(p => (
            <ProposalCard
              key={p._id}
              proposal={p}
              expanded={expandedId === p._id}
              onToggleExpand={() =>
                setExpandedId(expandedId === p._id ? null : p._id)
              }
              onToggleShortlist={() => toggleShortlist(p)}
              onMessage={() => messageFreelancer(p)}
              messaging={messagingId === p._id}
              onPlayVideo={setPlayingUrl}
            />
          ))
        )}

        <View style={{height: 24}} />
      </ScrollView>

      {/* Resume video player */}
      <Modal
        visible={!!playingUrl}
        transparent
        animationType="fade"
        onRequestClose={() => setPlayingUrl(null)}>
        <View style={styles.videoBackdrop}>
          <TouchableOpacity
            style={[styles.videoClose, {top: insets.top + 12}]}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => setPlayingUrl(null)}
            hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
            <Icon name="x" size={26} color="#fff" />
          </TouchableOpacity>
          {!!playingUrl && (
            <Video
              source={{uri: playingUrl}}
              style={styles.video}
              controls
              resizeMode="contain"
              paused={false}
              onError={() => {
                Alert.alert(
                  'Could not play video',
                  'The resume video failed to load.',
                );
                setPlayingUrl(null);
              }}
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* Applicant card */
function ProposalCard({
  proposal: p,
  expanded,
  onToggleExpand,
  onToggleShortlist,
  onMessage,
  messaging,
  onPlayVideo,
}: {
  proposal: any;
  expanded: boolean;
  onToggleExpand: () => void;
  onToggleShortlist: () => void;
  onMessage: () => void;
  messaging: boolean;
  onPlayVideo: (url: string) => void;
}) {
  const freelancerId =
    typeof p.freelancerId === 'string' ? p.freelancerId : p.freelancerId?._id;
  const {data: videoData} = useGetResumeVideosByUserId(freelancerId || '');

  // A proposal may carry its own resumeUrl; otherwise fall back to the
  // freelancer's saved resume videos.
  const videos: string[] = useMemo(() => {
    const own = p.resumeUrl ? [p.resumeUrl] : [];
    const saved = ((videoData as any)?.data ?? [])
      .map((v: any) => v?.url)
      .filter(Boolean);
    return [...own, ...saved].map(absoluteUrl);
  }, [p.resumeUrl, videoData]);

  const hasVideo = videos.length > 0;
  const isShortlisted = p.status === 'shortlisted';
  const name = p.freelancerProfile?.name || 'Freelancer';
  // A proposal from an agency: its logo, tag and public profile (website job page).
  const agency = p.freelancerProfile?.accountType === 'agency' ? p.freelancerProfile : null;
  const cardNavigation = useNavigation<any>();
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((w: string) => w[0] || '')
    .join('')
    .toUpperCase();

  return (
    <View style={[styles.card, isShortlisted && styles.cardShortlisted]}>
      <View style={styles.cardTop}>
        {agency ? (
          <AgencyLogo name={name} logo={agency.logoUrl || agency.logo} size={44} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
        )}
        <View style={{flex: 1, minWidth: 0}}>
          <Text
            numberOfLines={2}
            style={[styles.name, agency && {textDecorationLine: 'underline'}]}
            onPress={agency?.slug ? () => cardNavigation.navigate('AgencyProfile', {slug: agency.slug}) : undefined}>
            {name}
          </Text>
          {agency ? <AgencyTag verified={!!agency.verified} /> : null}
          <Text style={styles.subtle}>
            {formatBudget(p.bidAmount, p.currency)}
            {p.estimatedDuration ? ` · ${p.estimatedDuration}` : ''}
          </Text>
        </View>
        {isShortlisted && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Shortlisted</Text>
          </View>
        )}
      </View>

      {/* Resume video availability — the thing clients look for first */}
      <View style={styles.videoRow}>
        {hasVideo ? (
          <TouchableOpacity
            style={styles.videoBtn}
            onPress={() => onPlayVideo(videos[0])}
            activeOpacity={0.85}>
            <Icon name="play-circle" size={16} color="#fff" />
            <Text style={styles.videoBtnText}>Play resume video</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.noVideoPill}>
            <Icon name="video-off" size={14} color={Colors.textMuted} />
            <Text style={styles.noVideoText}>No resume video</Text>
          </View>
        )}
      </View>

      {!!p.proposalText && (
        <>
          <Text style={styles.cover} numberOfLines={expanded ? undefined : 3}>
            {p.proposalText}
          </Text>
          <TouchableOpacity onPress={onToggleExpand} style={styles.moreBtn}>
            <Text style={styles.moreLink}>
              {expanded ? 'Show less' : 'Read more'}
            </Text>
          </TouchableOpacity>
        </>
      )}

      <View style={styles.actions}>
        <TouchableOpacity
          style={[
            styles.actionBtn,
            isShortlisted ? styles.actionOutline : styles.actionSolid,
          ]}
          onPress={onToggleShortlist}
          activeOpacity={0.85}>
          <Icon
            name={isShortlisted ? 'user-minus' : 'user-check'}
            size={15}
            color={isShortlisted ? Colors.accentNavy : '#fff'}
          />
          <Text
            style={
              isShortlisted ? styles.actionOutlineText : styles.actionSolidText
            }>
            {isShortlisted ? 'Unshortlist' : 'Shortlist'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.actionOutline]}
          onPress={onMessage}
          disabled={messaging}
          activeOpacity={0.85}>
          {messaging ? (
            <ActivityIndicator size="small" color={Colors.accentNavy} />
          ) : (
            <>
              <Icon name="message-square" size={15} color={Colors.accentNavy} />
              <Text style={styles.actionOutlineText}>Message</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {padding: Spacing.lg},

  jobCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  jobTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  jobMetaRow: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: Spacing.sm},
  jobMeta: {flexGrow: 1, flexBasis: 80, minWidth: 0, paddingRight: Spacing.xs},
  metaLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginBottom: 2},
  metaValue: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: '700', color: Colors.text},

  tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: Spacing.md},
  tabBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  tabBtnActive: {
    backgroundColor: Colors.accentNavy,
    borderColor: Colors.accentNavy,
  },
  tabText: {fontFamily: Fonts.family, fontSize: 12, fontWeight: '600', color: Colors.textMuted},
  tabTextActive: {color: Colors.white},

  empty: {alignItems: 'center', paddingVertical: 48, gap: 12},
  emptyText: {
    color: Colors.textMuted,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    textAlign: 'center',
  },

  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  cardShortlisted: {borderColor: Colors.accentNavy, borderWidth: 2},
  cardTop: {flexDirection: 'row', alignItems: 'center', gap: 12},
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.accentNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: '700', fontSize: 14},
  name: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: '700', color: Colors.text},
  subtle: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2},
  badge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {fontFamily: Fonts.family, fontSize: 10, fontWeight: '700', color: '#166534'},

  videoRow: {marginTop: Spacing.md},
  videoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: Colors.accentNavy,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 44,
    borderRadius: 10,
  },
  videoBtnText: {color: '#fff', fontFamily: Fonts.family, fontSize: 12, fontWeight: '700'},
  noVideoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: Colors.gray100,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  noVideoText: {color: Colors.textMuted, fontFamily: Fonts.family, fontSize: 12, fontWeight: '600'},

  cover: {
    marginTop: Spacing.md,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    lineHeight: 20,
  },
  moreLink: {
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.accentNavy,
  },

  actions: {flexDirection: 'row', gap: 10, marginTop: Spacing.md},
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 11,
    borderRadius: 10,
  },
  moreBtn: {minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start'},
  actionSolid: {backgroundColor: Colors.accentNavy},
  actionSolidText: {color: '#fff', fontFamily: Fonts.family, fontSize: 13, fontWeight: '700'},
  actionOutline: {
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    backgroundColor: Colors.white,
  },
  actionOutlineText: {color: Colors.accentNavy, fontFamily: Fonts.family, fontSize: 13, fontWeight: '700'},

  videoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
  },
  videoClose: {position: 'absolute', right: 16, zIndex: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  video: {width: '100%', aspectRatio: 16 / 9, maxHeight: '80%', alignSelf: 'center'},
});
