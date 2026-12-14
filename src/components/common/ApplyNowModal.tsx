import React, {useState, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
  Alert,
  Animated,
  Keyboard,
  Image,
} from 'react-native';
import {Fonts, Colors, Typography, Spacing, BorderRadius} from '../../theme';
import axiosInstance from '../../api/axiosInstance';
import {useQueryClient} from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import {useGetFreelancerMembershipStatus, useGetResumeVideosByUserId} from '../../hooks/useProfile';
import {useAuthStore} from '../../store/authStore';
import {useNavigation} from '@react-navigation/native';
import {launchImageLibrary} from 'react-native-image-picker';
import {pick, types as docTypes, isErrorWithCode, errorCodes} from '@react-native-documents/picker';
import Video from 'react-native-video';
import {API_BASE_URL} from '../../config/env';
import {getCurrencySymbol} from '../../utils/currency';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

export interface ApplyJob {
  id: string;
  title: string;
  budget: string;
  /** Job currency (e.g. 'USD', 'INR'). Falls back to 'USD' like the website. */
  currency?: string;
}

/** Same options the website's SubmitProposalModal offers. */
const DURATION_OPTIONS = [
  '1-2 weeks',
  '2-4 weeks',
  '1-2 months',
  '2-3 months',
  '3+ months',
];

interface Props {
  visible: boolean;
  job: ApplyJob | null;
  onClose: () => void;
  /** Called with jobId when proposal is submitted OR if already-applied (409) */
  onSuccess: (jobId: string) => void;
}

const MIN_COVER_LENGTH = 50;

import {useActiveAgency} from '../../hooks/useAccount';
import {NoProposalPermissionModal} from '../agency/AgencyGates';
import { apiErrorMessage } from '../../utils/errors';

function ApplyNowModalInner({visible, job, onClose, onSuccess}: Props) {
  const queryClient = useQueryClient();
  const {user} = useAuthStore();
  const {data: membershipStatus} = useGetFreelancerMembershipStatus();
  const {data: videosData} = useGetResumeVideosByUserId(user?.id || '');
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const [bidAmount, setBidAmount] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resumeID, setResumeID] = useState<string | null>(null);
  const [estimatedDuration, setEstimatedDuration] = useState('');
  const [outOfBids, setOutOfBids] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');

  // API exposes the balance under several keys depending on the route.
  const bidsRemaining: number | null =
    (membershipStatus as any)?.bidsRemaining ??
    (membershipStatus as any)?.subscription?.bidsRemaining ??
    (membershipStatus as any)?.subscription?.bitsRemaining ??
    null;
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);

  const [inlineUploadVisible, setInlineUploadVisible] = useState(false);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<{ uri: string; type: string; name: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handlePickVideo = async () => {
    Keyboard.dismiss();
    try {
      const response = await launchImageLibrary({
        mediaType: 'video',
        videoQuality: 'high',
      });

      if (response.didCancel) return;
      if (response.errorCode || response.errorMessage) {
        Alert.alert('Error', response.errorMessage || 'Failed to select video');
        return;
      }

      const asset = response.assets?.[0];
      if (asset) {
        setSelectedVideo({
          uri: asset.uri || '',
          type: asset.type || 'video/mp4',
          name: asset.fileName || `video_${Date.now()}.mp4`,
        });
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to select video');
    }
  };

  const handleInlineUpload = async () => {
    Keyboard.dismiss();
    if (!newVideoTitle.trim()) {
      Alert.alert('Validation Error', 'Please enter a video title.');
      return;
    }
    if (!selectedVideo) {
      Alert.alert('Validation Error', 'Please select a video file.');
      return;
    }

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('videos', {
        uri: selectedVideo.uri,
        type: selectedVideo.type,
        name: selectedVideo.name,
      } as any);

      const uploadRes = await axiosInstance.post('/api/upload/video', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (uploadRes.data?.success && uploadRes.data?.urls?.length > 0) {
        const uploadedUrl = uploadRes.data.urls[0];
        
        await axiosInstance.post('/api/resume-video', {
          resumeVideos: [{
            id: Math.random().toString(36).substr(2, 9),
            url: uploadedUrl,
            title: newVideoTitle.trim(),
          }],
          append: true,
        });

        Alert.alert('Success', 'Resume video uploaded successfully!');
        setResumeID(uploadedUrl);
        setNewVideoTitle('');
        setSelectedVideo(null);
        setInlineUploadVisible(false);

        queryClient.invalidateQueries({ queryKey: ['resume-videos', user?.id || ''] });
      } else {
        Alert.alert('Error', uploadRes.data?.message || 'Failed to upload video file.');
      }
    } catch (err: any) {
      Alert.alert('Error', apiErrorMessage(err, 'Video upload failed.'));
    } finally {
      setIsUploading(false);
    }
  };

  const isOnPlus =
    membershipStatus?.planKey === 'plus' &&
    !!membershipStatus?.planExpiry &&
    new Date(membershipStatus.planExpiry) > new Date();

  const videos = videosData?.data || [];

  // Submit button press
  const submitScaleAnim = useRef(new Animated.Value(1)).current;
  const submitGlowAnim = useRef(new Animated.Value(0)).current;

  const handleSubmitPressIn = () => {
    Animated.parallel([
      Animated.spring(submitScaleAnim, {
        toValue: 0.95,
        tension: 100,
        friction: 5,
        useNativeDriver: true,
      }),
      Animated.timing(submitGlowAnim, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleSubmitPressOut = () => {
    Animated.parallel([
      Animated.spring(submitScaleAnim, {
        toValue: 1,
        tension: 60,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.timing(submitGlowAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  };

  /* ── Reset state on close ── */
  const handleClose = () => {
    if (loading) return;
    setBidAmount('');
    setCoverLetter('');
    setError('');
    setResumeID(null);
    setEstimatedDuration('');
    setOutOfBids(false);
    setAttachments([]);
    setAttachmentError('');
    onClose();
  };

  /* ── Attachments (website: POST /api/client/:userId/upload) ── */
  const ALLOWED_ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
  const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

  const handleAddAttachment = async () => {
    if (!user?.id) {
      setAttachmentError('User not authenticated');
      return;
    }
    setAttachmentError('');
    try {
      const [picked] = await pick({
        type: [docTypes.images, docTypes.pdf],
      });

      // Same validation the website applies before uploading.
      if (picked.type && !ALLOWED_ATTACHMENT_TYPES.includes(picked.type)) {
        setAttachmentError(
          `Invalid format for ${picked.name}. Only JPEG, PNG and PDF are allowed.`,
        );
        return;
      }
      if (picked.size != null && picked.size > MAX_ATTACHMENT_BYTES) {
        setAttachmentError(`${picked.name} is too large. Maximum size is 5MB.`);
        return;
      }

      setUploadingAttachment(true);
      const formData = new FormData();
      formData.append('files', {
        uri: picked.uri,
        type: picked.type || 'application/octet-stream',
        name: picked.name || 'attachment',
      } as any);
      formData.append('documentType', 'portfolio');

      const res = await axiosInstance.post(
        `/api/client/${user.id}/upload`,
        formData,
        {headers: {'Content-Type': 'multipart/form-data'}},
      );

      if (!res.data?.success) {
        throw new Error(res.data?.message || 'File upload failed');
      }
      const newUrls = (res.data.data?.files || []).map((f: any) => f.url);
      setAttachments(prev => [...prev, ...newUrls]);
    } catch (err: any) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) return;
      setAttachmentError(apiErrorMessage(err, 'File upload failed'));
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleRemoveAttachment = (index: number) =>
    setAttachments(prev => prev.filter((_, i) => i !== index));

  /* ── Submit Proposal ── */
  const handleSubmit = async () => {
    if (!job) return;

    const bid = Number(bidAmount);
    if (!bidAmount.trim() || isNaN(bid) || bid < 1) {
      setError('Please enter a valid bid amount greater than 0.');
      return;
    }
    if (coverLetter.trim().length < MIN_COVER_LENGTH) {
      setError(
        `Cover letter must be at least ${MIN_COVER_LENGTH} characters. (${coverLetter.trim().length}/${MIN_COVER_LENGTH})`,
      );
      return;
    }
    // The website makes duration a required field on the proposal form.
    if (!estimatedDuration) {
      setError('Please select an estimated duration.');
      return;
    }
    // Website blocks BEFORE creating the proposal when no bids are left.
    if (typeof bidsRemaining === 'number' && bidsRemaining <= 0) {
      setError(
        'You have no bids remaining. Please upgrade your plan to submit more proposals.',
      );
      setOutOfBids(true);
      return;
    }

    setError('');
    setLoading(true);

    try {
      await axiosInstance.post('/api/proposals', {
        jobId: job.id,
        proposalText: coverLetter.trim(),
        bidAmount: bid,
        // Website sends the job's own currency and the parsed budget as the deposit.
        currency: job.currency || 'USD',
        depositRequired: Number(String(job.budget).replace(/[^\d.]/g, '')) || 0,
        estimatedDuration,
        attachments,
        resumeID: resumeID || null,
      });

      // The server spends one bid in the same step (refunded if the proposal
      // fails), like the website. Do not call use-bit as well.

      // Invalidate query to refresh the bids balance
      queryClient.invalidateQueries({queryKey: ['freelancer-membership-status']});

      // Success
      onSuccess(job.id);
      handleClose();
      Alert.alert(
        '🎉 Proposal Submitted!',
        `Your proposal for "${job.title}" has been sent to the client.`,
        [{text: 'OK', style: 'default'}],
      );
    } catch (err: any) {
      const status = err?.status;
      const code = err?.data?.code;
      const message = apiErrorMessage(err, 'Failed to submit proposal. Please try again.');

      if (code === 'NO_BITS_REMAINING') {
        queryClient.invalidateQueries({queryKey: ['freelancer-membership-status']});
        setError(message || 'No Bids remaining. Please upgrade your plan.');
        setOutOfBids(true);
      } else if (status === 409) {
        // Already applied — mark as applied and close gracefully
        onSuccess(job.id);
        handleClose();
        Alert.alert(
          'Already Applied',
          `You have already submitted a proposal for "${job.title}".`,
          [{text: 'OK', style: 'default'}],
        );
      } else if (status === 403) {
        // Server's own reason: resume-video plan, agency permission, Agency Plus…
        setError(message);
      } else if (status === 400) {
        setError(message);
      } else if (status === 404) {
        setError('This job is no longer accepting proposals.');
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const charCount = coverLetter.trim().length;
  const bidNum = Number(bidAmount);
  const isValid =
    bidAmount.trim().length > 0 &&
    !isNaN(bidNum) &&
    bidNum >= 1 &&
    charCount >= MIN_COVER_LENGTH &&
    !!estimatedDuration;
  // Say why Submit is disabled instead of leaving a dead button.
  const missingHint = !(bidAmount.trim().length > 0 && !isNaN(bidNum) && bidNum >= 1)
    ? 'Enter your bid amount'
    : !estimatedDuration
    ? 'Choose a duration'
    : charCount < MIN_COVER_LENGTH
    ? `Cover letter needs ${MIN_COVER_LENGTH - charCount} more character${MIN_COVER_LENGTH - charCount === 1 ? '' : 's'}`
    : '';

  return (
    <>
      {/* Full-screen Video Preview Modal */}
      <Modal
        visible={!!playingVideoUrl}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setPlayingVideoUrl(null)}>
        <View style={{flex: 1, backgroundColor: '#000'}}>
          <TouchableOpacity
            style={{position: 'absolute', top: insets.top + 12, right: 20, zIndex: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 22}}
            accessibilityRole="button"
            accessibilityLabel="Close video"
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

      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={handleClose}
        statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Tap-outside to dismiss */}
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={handleClose}
        />

        {/* Bottom Sheet */}
        <View style={styles.sheet}>
          {/* Handle bar */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderText}>
              <Text style={styles.sheetTitle}>Submit Proposal</Text>
              <Text style={styles.sheetSub} numberOfLines={1}>
                {job?.title}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              disabled={loading}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Budget hint banner */}
          {job?.budget && (
            <View style={styles.budgetBanner}>
              <Text style={styles.budgetBannerText}>
                💰 Client budget: <Text style={styles.budgetBannerAmt}>{job.budget}</Text>
              </Text>
            </View>
          )}

          {/* Scrollable Body */}
          <ScrollView
            style={styles.body}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.bodyContent, {paddingBottom: Spacing.lg + insets.bottom}]}>

            {/* Bid Amount */}
            <Text style={styles.fieldLabel}>Your Bid Amount *</Text>
            <View style={styles.bidInputRow}>
              <View style={styles.prefixBox}>
                <Text style={styles.prefixText}>
                  {getCurrencySymbol(job?.currency || 'USD')}
                </Text>
              </View>
              <TextInput
                style={styles.bidInput}
                value={bidAmount}
                onChangeText={t => {
                  setBidAmount(t.replace(/[^0-9.]/g, ''));
                  setError('');
                }}
                placeholder="e.g. 500"
                placeholderTextColor={Colors.textMuted}
                keyboardType="decimal-pad"
                returnKeyType="next"
              />
            </View>

            {/* Estimated Duration — required, same options as the website */}
            <Text style={styles.fieldLabel}>Estimated Duration *</Text>
            <View style={styles.durationRow}>
              {DURATION_OPTIONS.map(opt => {
                const selected = estimatedDuration === opt;
                return (
                  <TouchableOpacity
                    key={opt}
                    style={[styles.durationChip, selected && styles.durationChipActive]}
                    onPress={() => setEstimatedDuration(opt)}
                    activeOpacity={0.8}>
                    <Text
                      style={[
                        styles.durationChipText,
                        selected && styles.durationChipTextActive,
                      ]}>
                      {opt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Attachments — website allows JPEG/PNG/PDF up to 5MB */}
            <Text style={styles.fieldLabel}>Attachments</Text>
            <TouchableOpacity
              style={styles.attachBtn}
              onPress={handleAddAttachment}
              disabled={uploadingAttachment}
              activeOpacity={0.8}>
              {uploadingAttachment ? (
                <ActivityIndicator size="small" color={Colors.accentNavy} />
              ) : (
                <Text style={styles.attachBtnText}>+ Add file (JPEG, PNG, PDF · max 5MB)</Text>
              )}
            </TouchableOpacity>

            {attachments.map((url, i) => (
              <View key={`${url}-${i}`} style={styles.attachRow}>
                <Text style={styles.attachName} numberOfLines={1}>
                  {url.split('/').pop() || url}
                </Text>
                <TouchableOpacity
                  onPress={() => handleRemoveAttachment(i)}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                  <Text style={styles.attachRemove}>Remove</Text>
                </TouchableOpacity>
              </View>
            ))}

            {!!attachmentError && (
              <Text style={styles.attachError}>{attachmentError}</Text>
            )}

            {/* Cover Letter */}
            <View style={styles.fieldHeader}>
              <Text style={styles.fieldLabel}>Cover Letter *</Text>
              <Text
                style={[
                  styles.charCount,
                  charCount >= MIN_COVER_LENGTH && styles.charCountOk,
                ]}>
                {charCount}/{MIN_COVER_LENGTH}+
              </Text>
            </View>
            <TextInput
              style={styles.textArea}
              value={coverLetter}
              onChangeText={t => {
                setCoverLetter(t);
                setError('');
              }}
              placeholder={`Briefly describe why you're the best fit for this job... (min ${MIN_COVER_LENGTH} chars)`}
              placeholderTextColor={Colors.textMuted}
              multiline
              textAlignVertical="top"
            />

            {/* Resume Video Section */}
            <View style={{marginVertical: Spacing.md}}>
              <View style={styles.sectionHeader}>
                <Text style={styles.fieldLabel}>Resume Video</Text>
                <Text style={styles.optionalText}>Optional</Text>
              </View>

              {isOnPlus ? (
                <View>
                  {videos.length === 0 ? (
                    <View style={styles.noVideosBox}>
                      <Text style={styles.noVideosText}>No resume videos found on your profile.</Text>
                      {videos.length < 3 && !inlineUploadVisible && (
                        <TouchableOpacity
                          style={styles.addProfileVideoBtn}
                          onPress={() => setInlineUploadVisible(true)}>
                          <Text style={styles.addProfileVideoText}>+ Upload Video</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    <View style={styles.videosContainer}>
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm}}>
                        <Text style={styles.selectVideoHelp}>Attach an elevator pitch video to stand out:</Text>
                        {videos.length < 3 && !inlineUploadVisible && (
                          <TouchableOpacity
                            style={styles.inlineUploadBtn}
                            onPress={() => setInlineUploadVisible(true)}>
                            <Text style={styles.inlineUploadBtnText}>+ Upload Video</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {videos.map((v: any) => {
                        const isSelected = resumeID === v.url;
                        const videoSrc = v.url.startsWith('http') ? v.url : `${API_BASE_URL}${v.url}`;
                        return (
                          <TouchableOpacity
                            key={v.id || v._id}
                            style={[styles.videoSelectBtn, isSelected && styles.videoSelectBtnActive]}
                            onPress={() => setResumeID(isSelected ? null : v.url)}>
                            <Icon name={isSelected ? "check-circle" : "circle"} size={16} color={isSelected ? Colors.accent : Colors.textMuted} />
                            <TouchableOpacity
                              style={styles.videoPlayerContainer}
                              onPress={() => setPlayingVideoUrl(videoSrc)}
                              activeOpacity={0.8}>
                              {v.thumbnail ? (
                                <Image
                                  source={{uri: v.thumbnail.startsWith('http') ? v.thumbnail : `${API_BASE_URL}${v.thumbnail}`}}
                                  style={StyleSheet.absoluteFill}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Video
                                  source={{uri: videoSrc}}
                                  style={StyleSheet.absoluteFill}
                                  paused={true}
                                  resizeMode="cover"
                                  muted={true}
                                  volume={0}
                                  playInBackground={false}
                                  playWhenInactive={false}
                                />
                              )}
                              <View style={styles.playIconOverlay}>
                                <Icon name="play-circle" size={18} color="rgba(255,255,255,0.9)" />
                              </View>
                            </TouchableOpacity>
                            <Text style={[styles.videoSelectText, isSelected && styles.videoSelectTextActive]} numberOfLines={1}>
                              {v.title || 'Untitled pitch video'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  {inlineUploadVisible && (
                    <View style={styles.inlineUploadCard}>
                      <Text style={styles.inlineUploadTitle}>Upload Resume Video</Text>
                      <TextInput
                        style={styles.inlineInput}
                        value={newVideoTitle}
                        onChangeText={setNewVideoTitle}
                        placeholder="Video Title (e.g. Intro & Pitch)"
                        placeholderTextColor={Colors.textMuted}
                        editable={!isUploading}
                      />
                      <View style={{height: Spacing.xs}} />
                      
                      {selectedVideo ? (
                        <View style={styles.selectedFileRow}>
                          <Icon name="file" size={14} color={Colors.accent} />
                          <Text style={styles.selectedFileName} numberOfLines={1}>
                            {selectedVideo.name}
                          </Text>
                          <TouchableOpacity 
                            style={styles.changeFileBtn} 
                            onPress={handlePickVideo}
                            disabled={isUploading}>
                            <Text style={styles.changeFileText}>Change</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity 
                          style={styles.pickFileBtn} 
                          onPress={handlePickVideo}
                          disabled={isUploading}>
                          <Icon name="upload-cloud" size={16} color={Colors.accent} />
                          <Text style={styles.pickFileText}>Select Video File</Text>
                        </TouchableOpacity>
                      )}

                      <View style={styles.inlineUploadActions}>
                        <TouchableOpacity 
                          style={styles.cancelInlineBtn} 
                          onPress={() => {
                            setInlineUploadVisible(false);
                            setNewVideoTitle('');
                            setSelectedVideo(null);
                          }}
                          disabled={isUploading}>
                          <Text style={styles.cancelInlineText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.confirmInlineBtn}
                          onPress={handleInlineUpload}
                          disabled={isUploading || !newVideoTitle.trim() || !selectedVideo}>
                          {isUploading ? (
                            <ActivityIndicator size="small" color={Colors.white} />
                          ) : (
                            <Text style={styles.confirmInlineText}>Upload</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              ) : (
                /* LOCKED STATE */
                <View style={styles.lockedVideoContainer}>
                  <View style={styles.lockedHeader}>
                    <Icon name="lock" size={14} color="#ea580c" />
                    <Text style={styles.lockedTitle}>Resume Video Locked</Text>
                  </View>
                  <Text style={styles.lockedText}>
                    Plus Plan users can attach elevator pitches to stand out.
                  </Text>
                  <TouchableOpacity
                    style={styles.upgradeVideoBtn}
                    onPress={() => {
                      handleClose();
                      navigation.navigate('FreelancerPlans');
                    }}>
                    <Text style={styles.upgradeVideoBtnText}>Upgrade to Plus</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Inline Error */}
            {!!error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠ {error}</Text>
                {outOfBids && (
                  <TouchableOpacity
                    style={styles.upgradeBtn}
                    onPress={() => {
                      handleClose();
                      navigation.navigate('FreelancerMembership');
                    }}>
                    <Text style={styles.upgradeBtnText}>Upgrade Plan</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Submit Button with glow + scale */}
            <View style={styles.submitBtnWrapper}>
              <Animated.View
                style={[styles.submitBtnGlow, {opacity: submitGlowAnim}]}
                pointerEvents="none"
              />
              <TouchableOpacity
                style={[styles.submitBtn, (!isValid || loading) && styles.submitBtnDisabled]}
                onPress={handleSubmit}
                onPressIn={isValid && !loading ? handleSubmitPressIn : undefined}
                onPressOut={isValid && !loading ? handleSubmitPressOut : undefined}
                disabled={!isValid || loading}
                activeOpacity={1}>
                <Animated.View
                  style={[
                    styles.submitBtnInner,
                    {transform: [{scale: submitScaleAnim}]},
                  ]}>
                  {loading ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.submitBtnText}>Submit Proposal →</Text>
                  )}
                </Animated.View>
              </TouchableOpacity>
            </View>
            {!isValid && !loading && !!missingHint && (
              <Text style={styles.submitHint}>{missingHint}</Text>
            )}

            {/* Cancel */}
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={loading}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <View style={{height: 32}} />
          </ScrollView>
        </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    minHeight: '55%',
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    // top shadow
    shadowColor: '#000',
    shadowOffset: {width: 0, height: -4},
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 16,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.gray300,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },

  /* ── Header ── */
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  sheetHeaderText: {flex: 1, minWidth: 0, paddingRight: Spacing.sm},
  sheetTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  sheetSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  closeBtnText: {
    fontFamily: Fonts.family,
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: Typography.semibold,
  },

  /* ── Budget Banner ── */
  budgetBanner: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#fed7aa',
  },
  budgetBannerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  budgetBannerAmt: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
  },

  /* ── Body ── */
  body: {flex: 1},
  bodyContent: {padding: Spacing.lg},

  /* ── Fields ── */
  fieldLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  attachBtn: {
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: Spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  attachBtnText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  attachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.gray100,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
    gap: 10,
  },
  attachName: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: 12,
    color: Colors.text,
  },
  attachRemove: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: '#dc2626',
    fontWeight: '700',
  },
  attachError: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 10,
  },
  durationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  durationChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  durationChipActive: {
    backgroundColor: Colors.accentNavy,
    borderColor: Colors.accentNavy,
  },
  durationChipText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  durationChipTextActive: {
    color: Colors.white,
  },
  upgradeBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: Colors.accentNavy,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
  },
  upgradeBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: '700',
  },
  charCount: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
  },
  charCountOk: {
    color: Colors.success,
  },
  submitHint: {
    marginTop: Spacing.sm,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },

  /* Bid Input Row */
  bidInputRow: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.inputBg,
    overflow: 'hidden',
    height: 50,
  },
  prefixBox: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.inputBorder,
  },
  prefixText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },
  bidInput: {
    flex: 1,
    paddingHorizontal: Spacing.md,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
  },

  /* Text Area */
  textArea: {
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.inputBg,
    padding: Spacing.md,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 120,
    lineHeight: 20,
  },

  /* Error */
  errorBox: {
    backgroundColor: '#fef2f2',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    lineHeight: 18,
  },

  /* Submit Button */
  submitBtnWrapper: {
    marginTop: Spacing.lg,
    position: 'relative',
  },
  submitBtnGlow: {
    position: 'absolute',
    top: -8,
    left: -8,
    right: -8,
    bottom: -8,
    borderRadius: BorderRadius.lg + 8,
    backgroundColor: Colors.accent,
    opacity: 0,
  },
  submitBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    shadowColor: Colors.accent,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
    overflow: 'hidden',
  },
  submitBtnInner: {
    width: '100%',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: Colors.gray300,
    shadowOpacity: 0,
    elevation: 0,
  },
  submitBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.white,
    letterSpacing: 0.3,
  },

  /* Cancel */
  cancelBtn: {
    marginTop: Spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  cancelBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  optionalText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
  },
  noVideosBox: {
    backgroundColor: Colors.gray100,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderStyle: 'dashed',
  },
  noVideosText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  addProfileVideoBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    minHeight: 44,
    justifyContent: 'center',
  },
  addProfileVideoText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  videosContainer: {
    backgroundColor: Colors.gray100,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  selectVideoHelp: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    fontWeight: Typography.medium,
    flexShrink: 1,
  },
  videoSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    minHeight: 48,
    marginBottom: Spacing.xs,
  },
  videoSelectBtnActive: {
    borderColor: Colors.accent,
    backgroundColor: '#fff7ed',
  },
  videoSelectText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  videoSelectTextActive: {
    fontFamily: Fonts.family,
    fontWeight: Typography.semibold,
    color: Colors.accent,
  },
  lockedVideoContainer: {
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  lockedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  lockedTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: '#ea580c',
    marginLeft: Spacing.xs,
  },
  lockedText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    lineHeight: 16,
    marginBottom: Spacing.sm,
  },
  upgradeVideoBtn: {
    backgroundColor: '#ea580c',
    borderRadius: BorderRadius.sm,
    paddingVertical: Spacing.xs,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  upgradeVideoBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  inlineUploadBtn: {
    backgroundColor: Colors.accentGlow,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
  },
  inlineUploadBtnText: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.bold,
  },
  inlineUploadCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.accentGlow,
  },
  inlineUploadTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  inlineInput: {
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    minHeight: 44,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.text,
    backgroundColor: Colors.primaryLight,
  },
  inlineUploadActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  cancelInlineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  cancelInlineText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
    fontWeight: Typography.semibold,
  },
  confirmInlineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    minHeight: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmInlineText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.white,
    fontWeight: Typography.bold,
  },
  selectedFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    gap: 8,
  },
  selectedFileName: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.text,
  },
  changeFileBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accentGlow,
  },
  changeFileText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.accent,
    fontWeight: Typography.bold,
  },
  pickFileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.accent,
    borderStyle: 'dashed',
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
    minHeight: 44,
    backgroundColor: Colors.accentGlow,
    gap: 8,
  },
  pickFileText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },
  videoPlayerContainer: {
    width: 60,
    height: 45,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    marginRight: Spacing.sm,
    marginLeft: Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoPreviewPlayer: {
    width: '100%',
    height: '100%',
  },
  videoThumbnailPlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIconOverlay: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    opacity: 0.9,
  },
});

/**
 * Agency mode: the agency applies with its bids, which needs "Send proposals"
 * (the server checks it too).
 */
export default function ApplyNowModal(props: Props) {
  const {active, agency} = useActiveAgency();
  if (active && agency && !agency.myPermissions.send_proposals) {
    return <NoProposalPermissionModal visible={props.visible} agencyName={agency.name} onClose={props.onClose} />;
  }
  return <ApplyNowModalInner {...props} />;
}
