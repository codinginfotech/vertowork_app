import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Share,
  Modal,
  Alert,
} from 'react-native';
import Video from 'react-native-video';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import ClientHeader from '../../components/common/ClientHeader';
import { useProfileDetails, useGetSavedFreelancers, useSaveFreelancer, useGetResumeVideosByUserId } from '../../hooks/useProfile';
import { useRoute, useNavigation } from '@react-navigation/native';
import HireForJobModal from '../../components/common/HireForJobModal'; // re-trigger TS cache
import { SkeletonProfile } from '../../components/common/SkeletonLoader';
import { centeredContent, useResponsiveLayout } from './responsiveLayout';

import { API_BASE_URL, WEB_BASE_URL } from '../../config/env';
import { apiErrorMessage } from '../../utils/errors';

export default function ClientFreelancerProfileScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { contentWidth, isWide } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  // Video grid: 2 columns on phones, 3 on tablets, inside the 16dp content padding.
  const videoCols = isWide ? 3 : 2;
  const videoCardWidth = Math.floor((contentWidth - Spacing.base * 2 - Spacing.md * (videoCols - 1)) / videoCols);
  const { userId } = route.params || {};

  const [activeTab, setActiveTab] = useState<'details' | 'videos' | 'podcasts'>('details');
  const [hireModalVisible, setHireModalVisible] = useState(false);
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useProfileDetails(userId);
  const { data: videosData } = useGetResumeVideosByUserId(userId);
  const { data: savedData, refetch: refetchSaved } = useGetSavedFreelancers();
  // POST /api/client/saved-freelancers toggles (save <-> unsave); there is no DELETE route.
  const toggleMut = useSaveFreelancer();

  const profile = data?.profile || {};
  const stats = data?.stats || {};
  const videos = videosData?.data || [];
  const savedList = savedData?.freelancers || savedData?.savedFreelancers || [];
  const isSaved = savedList.some((s: any) => (s.freelancerProfile?._id || s.userId || s.freelancerId || s._id) === userId);

  const handleToggleSave = () => {
    // A second tap while the first is in flight would toggle it straight back.
    if (toggleMut.isPending) return;
    toggleMut.mutate(userId, {
      onSuccess: () => refetchSaved(),
      onError: (err: any) =>
        Alert.alert('Error', apiErrorMessage(err, 'Failed to update saved freelancers. Please try again.')),
    });
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${profile.name || 'this freelancer'} on VertoWork: ${WEB_BASE_URL}/user-profile/${userId}`,
      });
    } catch (error) {
      console.log('Error sharing:', error);
    }
  };

  const getInitials = (name: string) => {
    const parts = name?.trim().split(/\s+/) || [];
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : (name || 'U').substring(0, 2).toUpperCase();
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader title="Profile" showBack={true} showMenu={false} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={centeredContent}>
          <SkeletonProfile />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (isError && !data) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader title="Profile" showBack={true} showMenu={false} />
        <View style={styles.emptyMedia}>
          <Icon name="alert-circle" size={40} color={Colors.gray300} />
          <Text style={styles.emptyMediaTitle}>Couldn't load this profile.</Text>
          <TouchableOpacity onPress={() => refetch()} style={styles.retryBtn}>
            <Text style={[styles.emptyMediaTitle, { color: Colors.accent }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const name = profile.name || 'Anonymous';
  const bio = profile.bio || profile.description || 'No bio provided.';
  const hourlyRate = profile.hourlyRate ? `$${profile.hourlyRate}/hr` : 'N/A';
  const jobSuccess = stats.jobSuccess || profile.jobSuccess || 100;
  const rating = profile.rating || 5.0;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Video Preview Modal */}
      <Modal
        visible={!!playingVideoUrl}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setPlayingVideoUrl(null)}>
        <View style={{flex: 1, backgroundColor: '#000'}}>
          <TouchableOpacity
            style={{position: 'absolute', top: insets.top + 12, right: 16, zIndex: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 22}}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => setPlayingVideoUrl(null)}>
            <Icon name="x" size={22} color="#fff" />
          </TouchableOpacity>
          {playingVideoUrl && (
            <Video
              source={{uri: playingVideoUrl}}
              style={{flex: 1}}
              paused={false}
              controls={true}
              resizeMode="contain"
              onError={() => {
                Alert.alert('Error', 'Failed to play video.');
                setPlayingVideoUrl(null);
              }}
            />
          )}
        </View>
      </Modal>
      <ClientHeader title={name} showBack={true} showMenu={false} />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={centeredContent}>
        {/* Instagram/Premium Profile Header */}
        <View style={styles.premiumHeader}>
          <View style={styles.profileMainRow}>
            {/* Avatar block */}
            <View style={styles.avatarContainer}>
              <View style={[styles.avatarCircle, { backgroundColor: Colors.accentNavy }]}>
                <Text style={styles.avatarInitials}>{getInitials(name)}</Text>
              </View>
              {profile.isVerified && (
                <View style={styles.verifiedBadge}>
                  <Icon name="check" size={10} color={Colors.white} />
                </View>
              )}
            </View>

            {/* Platform statistics */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{rating}</Text>
                <Text style={styles.statLabel}>Rating</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{jobSuccess}%</Text>
                <Text style={styles.statLabel}>Success</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{profile.completedJobs || 0}</Text>
                <Text style={styles.statLabel}>Jobs</Text>
              </View>
            </View>
          </View>

          {/* Profile basic info */}
          <View style={styles.nameBlock}>
            <View style={styles.titleRow}>
              <Text style={styles.nameText} numberOfLines={2}>{name}</Text>
              {profile.badgeLabel && (
                <View style={styles.badgeLabelContainer}>
                  <Text style={styles.badgeLabelText}>{profile.badgeLabel}</Text>
                </View>
              )}
            </View>
            <Text style={styles.roleText}>{profile.title || 'Freelancer'}</Text>
            {profile.location && (
              <Text style={styles.locationText}>
                <Icon name="map-pin" size={12} color={Colors.textSecondary} /> {profile.location}
              </Text>
            )}
            <Text style={styles.rateText}>{hourlyRate}</Text>
          </View>

          {/* Core profile CTA buttons */}
          <View style={styles.ctaRow}>
            <TouchableOpacity style={styles.hireBtn} onPress={() => setHireModalVisible(true)}>
              <Icon name="briefcase" size={16} color={Colors.white} style={styles.btnIcon} />
              <Text style={styles.hireBtnText} numberOfLines={1}>Hire for a Job</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.iconCtaBtn} onPress={handleToggleSave} accessibilityRole="button" accessibilityLabel={isSaved ? 'Saved' : 'Save'}>
              <Icon name="bookmark" size={18} color={isSaved ? Colors.accent : Colors.accentNavy} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.iconCtaBtn} onPress={handleShare} accessibilityRole="button" accessibilityLabel="Share">
              <Icon name="share-2" size={18} color={Colors.accentNavy} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tab Selection */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'details' && styles.activeTabButton]}
            onPress={() => setActiveTab('details')}>
            <Text style={[styles.tabButtonText, activeTab === 'details' && styles.activeTabButtonText]}>Details</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'videos' && styles.activeTabButton]}
            onPress={() => setActiveTab('videos')}>
            <Text style={[styles.tabButtonText, activeTab === 'videos' && styles.activeTabButtonText]}>Videos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'podcasts' && styles.activeTabButton]}
            onPress={() => setActiveTab('podcasts')}>
            <Text style={[styles.tabButtonText, activeTab === 'podcasts' && styles.activeTabButtonText]}>Podcasts</Text>
          </TouchableOpacity>
        </View>

        {/* Active Tab View */}
        <View style={styles.tabContent}>
          {activeTab === 'details' && (
            <View>
              {/* About Section */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>About Me</Text>
                <Text style={styles.sectionText}>{bio}</Text>
              </View>

              {/* Skills */}
              {profile.skills && profile.skills.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Skills</Text>
                  <View style={styles.skillsContainer}>
                    {profile.skills.map((skill: string, index: number) => (
                      <View key={index} style={styles.skillChip}>
                        <Text style={styles.skillChipText}>{skill}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Stats & History */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Work History</Text>
                <View style={styles.historyCard}>
                  <View style={styles.historyRow}>
                    <Icon name="check-circle" size={16} color={Colors.success} />
                    <Text style={styles.historyText}>
                      <Text style={styles.historyBold}>{profile.completedJobs || 0}</Text> Completed Contracts
                    </Text>
                  </View>
                  {profile.workHistory && profile.workHistory.map((w: any, index: number) => (
                    <View key={index} style={styles.workHistoryItem}>
                      <Text style={styles.workTitle}>{w.title}</Text>
                      <Text style={styles.workCompany}>{w.company} · {w.duration}</Text>
                      <Text style={styles.workDesc}>{w.description}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}

          {activeTab === 'videos' && (
            <View style={styles.mediaContainer}>
              {videos && videos.length > 0 ? (
                <View style={styles.videoGrid}>
                  {videos.map((video: any, index: number) => {
                    const videoSrc = video.url?.startsWith('http') ? video.url : `${API_BASE_URL}${video.url}`;
                    const thumb = video.thumbnail?.startsWith('http') ? video.thumbnail : `${API_BASE_URL}${video.thumbnail}`;
                    return (
                      <TouchableOpacity
                        key={video.id || index}
                        style={[styles.videoCard, { width: videoCardWidth }]}
                        onPress={() => setPlayingVideoUrl(videoSrc)}>
                        <View style={styles.thumbnailWrap}>
                          {video.thumbnail ? (
                            <Image source={{ uri: thumb }} style={styles.videoThumbnail} />
                          ) : (
                            <View style={styles.videoPlaceholder}>
                              <Icon name="video" size={32} color={Colors.accentNavy} />
                            </View>
                          )}
                          <View style={styles.playOverlay}>
                            <Icon name="play" size={24} color={Colors.white} />
                          </View>
                        </View>
                        <Text style={styles.videoTitle} numberOfLines={1}>{video.title || 'Resume Video'}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.emptyMedia}>
                  <Icon name="video-off" size={40} color={Colors.gray300} />
                  <Text style={styles.emptyMediaTitle}>No videos available</Text>
                </View>
              )}
            </View>
          )}

          {activeTab === 'podcasts' && (
            <View style={styles.mediaContainer}>
              {profile.podcasts && profile.podcasts.length > 0 ? (
                profile.podcasts.map((podcast: any, index: number) => (
                  <View key={podcast.id || index} style={styles.podcastItem}>
                    <View style={styles.podcastIconWrap}>
                      <Icon name="mic" size={20} color={Colors.white} />
                    </View>
                    <View style={styles.podcastInfo}>
                      <Text style={styles.podcastTitle} numberOfLines={2}>{podcast.title || 'Untitled Podcast'}</Text>
                      <Text style={styles.podcastDuration}>{podcast.duration || '00:00'}</Text>
                    </View>
                    <TouchableOpacity style={styles.podcastPlay} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} accessibilityRole="button" accessibilityLabel="Play">
                      <Icon name="play" size={16} color={Colors.accent} />
                    </TouchableOpacity>
                  </View>
                ))
              ) : (
                <View style={styles.emptyMedia}>
                  <Icon name="mic-off" size={40} color={Colors.gray300} />
                  <Text style={styles.emptyMediaTitle}>No podcasts available</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Hire For Job Modal */}
      {hireModalVisible && (
        <HireForJobModal
          visible={hireModalVisible}
          onClose={() => setHireModalVisible(false)}
          freelancerId={userId}
          freelancerName={name}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  premiumHeader: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  profileMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
  },
  retryBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.gray200,
  },
  avatarInitials: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
    fontSize: Typography['2xl'],
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  statsRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statBox: {
    flexShrink: 1,
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  statValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  statLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  nameBlock: {
    marginTop: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  nameText: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  badgeLabelContainer: {
    backgroundColor: Colors.accentGlow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  badgeLabelText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },
  roleText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  locationText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  rateText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accent,
    marginTop: 6,
  },
  ctaRow: {
    flexDirection: 'row',
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  hireBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.sm,
  },
  btnIcon: {
    marginRight: Spacing.xs,
  },
  hireBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  iconCtaBtn: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsContainer: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  tabButton: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 14,
    alignItems: 'center',
  },
  activeTabButton: {
    borderBottomWidth: 2,
    borderBottomColor: Colors.accentNavy,
  },
  tabButtonText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },
  activeTabButtonText: {
    color: Colors.accentNavy,
  },
  tabContent: {
    padding: Spacing.base,
    backgroundColor: Colors.white,
  },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  sectionText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  skillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillChip: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  skillChipText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  historyCard: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  historyText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  historyBold: {
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
  },
  workHistoryItem: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingTop: Spacing.sm,
    marginTop: Spacing.sm,
  },
  workTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  workCompany: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  workDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  mediaContainer: {
    paddingVertical: Spacing.sm,
  },
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  videoCard: {
    marginBottom: Spacing.md,
  },
  thumbnailWrap: {
    aspectRatio: 16 / 9,
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  videoThumbnail: {
    width: '100%',
    height: '100%',
  },
  videoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    marginTop: Spacing.xs,
  },
  emptyMedia: {
    alignItems: 'center',
    paddingVertical: Spacing['2xl'],
  },
  emptyMediaTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },
  podcastItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  podcastIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  podcastInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.sm,
  },
  podcastTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  podcastDuration: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  podcastPlay: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
