import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Image,
  Modal,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Feather';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useAuthStore} from '../../store/authStore';
import {
  useProfileDetails,
  useUpdateProfile,
  useGetResumeVideosByUserId,
  usePostResumeVideos,
  useDeleteResumeVideoById,
  useGetFreelancerMembershipStatus,
} from '../../hooks/useProfile';
import {MainStackParamList} from '../../navigation/AppNavigator';
import ScreenHeader, {HeaderIconButton} from '../../components/common/ScreenHeader';
import {SkeletonProfile} from '../../components/common/SkeletonLoader';
import {launchImageLibrary} from 'react-native-image-picker';
import Video from 'react-native-video';
import axiosInstance from '../../api/axiosInstance';
import {API_BASE_URL} from '../../config/env';
import { apiErrorMessage } from '../../utils/errors';
import { isValidHttpUrl } from '../../utils/validation';

type ProfileScreenNavProp = NativeStackNavigationProp<MainStackParamList, 'FreelancerProfile'>;

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

type ProfileTab = 'details' | 'portfolio' | 'history';

export default function FreelancerProfileScreen() {
  const {user} = useAuthStore();
  const navigation = useNavigation<ProfileScreenNavProp>();
  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>('details');

  // Basic Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [location, setLocation] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [coverPhoto, setCoverPhoto] = useState('');

  // Preferences & Privacy settings
  const [visibility, setVisibility] = useState('Public');
  const [customUrl, setCustomUrl] = useState('');
  const [projectPreference, setProjectPreference] = useState('Both short-term and long-term projects');
  const [earningsPrivacy, setEarningsPrivacy] = useState('Hide my VertoWork earnings');
  const [experienceLevel, setExperienceLevel] = useState<'entry' | 'intermediate' | 'expert'>('intermediate');

  // Lists states
  const [languages, setLanguages] = useState<Array<{language: string; level: string}>>([]);
  const [workExperience, setWorkExperience] = useState<Array<{_id?: string; title: string; company: string; startDate: string; endDate: string; duration: string}>>([]);
  const [education, setEducation] = useState<Array<{_id?: string; degree: string; school: string}>>([]);
  const [certifications, setCertifications] = useState<Array<{_id?: string; name: string; issuedBy: string; year: string}>>([]);
  const [portfolio, setPortfolio] = useState<Array<{_id?: string; title: string; description: string; image: string; url: string}>>([]);

  // Video states
  const [isUploading, setIsUploading] = useState(false);
  const [isAddingVideo, setIsAddingVideo] = useState(false);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<{ uri: string; type: string; name: string } | null>(null);
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);


  // Expandable form helpers for adding new items
  const [showAddLanguage, setShowAddLanguage] = useState(false);
  const [newLang, setNewLang] = useState('');
  const [newLangLevel, setNewLangLevel] = useState('Conversational');

  const [showAddExp, setShowAddExp] = useState(false);
  const [newExpTitle, setNewExpTitle] = useState('');
  const [newExpCompany, setNewExpCompany] = useState('');
  const [newExpStart, setNewExpStart] = useState('');
  const [newExpEnd, setNewExpEnd] = useState('');
  const [newExpDuration, setNewExpDuration] = useState('');

  const [showAddEdu, setShowAddEdu] = useState(false);
  const [newEduDegree, setNewEduDegree] = useState('');
  const [newEduSchool, setNewEduSchool] = useState('');

  const [showAddCert, setShowAddCert] = useState(false);
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');
  const [newCertYear, setNewCertYear] = useState('');

  const [showAddPort, setShowAddPort] = useState(false);
  const [newPortTitle, setNewPortTitle] = useState('');
  const [newPortDesc, setNewPortDesc] = useState('');
  const [newPortImage, setNewPortImage] = useState('');
  const [newPortUrl, setNewPortUrl] = useState('');

  const userId = user?.id || '';

  // Data fetching
  const {data: profileData, isLoading: profileLoading, refetch: refetchProfile} = useProfileDetails(userId);
  const {data: videosData, isLoading: videosLoading, refetch: refetchVideos} = useGetResumeVideosByUserId(userId);
  const {data: membershipStatus, isLoading: membershipLoading, refetch: refetchMembership} = useGetFreelancerMembershipStatus();

  const profileMutation = useUpdateProfile();
  const postVideoMutation = usePostResumeVideos();
  const deleteVideoMutation = useDeleteResumeVideoById();

  const freelancer = React.useMemo(() => profileData?.profile || {}, [profileData]);
  const name = freelancer.name || user?.name || 'Freelancer';
  const videos = videosData?.data || [];
  console.log('[ProfileScreen] videosData:', JSON.stringify(videosData), 'videos:', JSON.stringify(videos), 'userId:', userId);

  // Membership status check
  const isOnPlus =
    membershipStatus?.planKey === 'plus' &&
    !!membershipStatus?.planExpiry &&
    new Date(membershipStatus.planExpiry) > new Date();

  // Copy the saved profile into the form state. Also used by Cancel so
  // unsaved edits do not linger in the view mode.
  const populateFromProfile = () => {
    if (profileData?.profile) {
      setTitle(freelancer.title || '');
      setDescription(freelancer.about || freelancer.description || freelancer.bio || '');
      setHourlyRate(String(freelancer.hourlyRate || ''));
      setLocation(freelancer.location || '');
      setSkillsText(freelancer.skills?.join(', ') || '');
      setProfileImage(freelancer.profileImage || '');
      setCoverPhoto(freelancer.coverPhoto || '');

      setVisibility(freelancer.visibility || 'Public');
      setCustomUrl(freelancer.customUrl || '');
      setProjectPreference(freelancer.projectPreference || 'Both short-term and long-term projects');
      setEarningsPrivacy(freelancer.earningsPrivacy || 'Hide my VertoWork earnings');
      // NOTE: the website uses `experience` for the WORK EXPERIENCE ARRAY.
      // The app's experience *level* lives under `experienceLevel`; fall back to
      // a legacy string in `experience` for profiles saved by older builds.
      const legacyLevel =
        typeof freelancer.experience === 'string' ? freelancer.experience : null;
      setExperienceLevel(
        (freelancer.experienceLevel || legacyLevel || 'intermediate') as
          | 'entry'
          | 'intermediate'
          | 'expert',
      );

      setLanguages(freelancer.languages || []);
      setWorkExperience(freelancer.workExperience || []);
      setEducation(freelancer.education || []);
      setCertifications(freelancer.certifications || []);
      setPortfolio(freelancer.portfolio || []);
    }
  };

  // Populate form when data loads
  useEffect(() => {
    populateFromProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileData, freelancer]);

  const handleCancelEdit = () => {
    populateFromProfile();
    setIsEditing(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchProfile(), refetchVideos(), refetchMembership()]);
    setRefreshing(false);
  };

  type ListOverrides = Partial<{
    workExperience: typeof workExperience;
    education: typeof education;
    certifications: typeof certifications;
    portfolio: typeof portfolio;
  }>;

  // `overrides` carries a list that was just changed: the state setter has not
  // applied yet in this render, so reading the state would save the old list.
  const handleSaveProfile = async (overrides: ListOverrides = {}) => {
    if (!title.trim()) {
      Alert.alert('Validation Error', 'Professional title is required.');
      return;
    }
    const parsedRate = parseFloat(hourlyRate);
    if (isNaN(parsedRate) || parsedRate <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid hourly rate greater than 0.');
      return;
    }
    // Image fields must be empty or an http(s) URL. A value that was already
    // saved (e.g. an uploaded image path) is left alone.
    const badImage = (v: string, saved?: string) => !!v.trim() && v.trim() !== (saved || '') && !isValidHttpUrl(v);
    if (badImage(profileImage, freelancer.profileImage) || badImage(coverPhoto, freelancer.coverPhoto)) {
      Alert.alert('Validation Error', 'Please enter a valid image URL (starting with https://).');
      return;
    }

    const skillsArray = skillsText
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    const existingContact = freelancer.contact || freelancer.contactInfo || {};
    const contactDetails = {
      email: existingContact.email || user?.email || '',
      phone: existingContact.phone || '',
      website: existingContact.website || '',
      linkedin: existingContact.linkedin || '',
      github: existingContact.github || '',
    };

    const nextWorkExperience = overrides.workExperience ?? workExperience;
    const nextEducation = overrides.education ?? education;
    const nextCertifications = overrides.certifications ?? certifications;
    const nextPortfolio = overrides.portfolio ?? portfolio;

    const updatePayload = {
      // Website sends these too; omitting them left the profile incomplete.
      name: freelancer.name || user?.name || '',
      occupationTime: freelancer.occupationTime || 'Available now',
      title,
      about: description,
      description,
      hourlyRate: parsedRate,
      location,
      skills: skillsArray,
      profileImage: profileImage.trim(),
      coverPhoto: coverPhoto.trim(),
      visibility,
      customUrl,
      projectPreference,
      earningsPrivacy,
      // Website semantics: `experience` mirrors the work-experience array.
      // The app's level selector is kept on its own key so it cannot clobber it.
      experience: nextWorkExperience,
      experienceLevel,
      // The website reads `contact`; older app builds wrote `contactInfo`.
      // Write both so the two clients stay in sync.
      contact: contactDetails,
      contactInfo: contactDetails,
      languages,
      workExperience: nextWorkExperience,
      education: nextEducation,
      certifications: nextCertifications,
      portfolio: nextPortfolio,
    };

    profileMutation.mutate(updatePayload, {
      onSuccess: () => {
        Alert.alert('Success', 'Profile updated successfully!');
        setIsEditing(false);
        refetchProfile();
      },
      onError: (err: any) => {
        console.error('Update profile error:', err);
        Alert.alert('Error', apiErrorMessage(err, 'Failed to update profile. Please try again.'));
      },
    });
  };

  // ── Video management for Plus users ──────────────────────────────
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

  const handleAddVideo = () => {
    Keyboard.dismiss();
    if (!newVideoTitle.trim()) {
      Alert.alert('Validation Error', 'Please enter a video title.');
      return;
    }
    if (!selectedVideo) {
      Alert.alert('Validation Error', 'Please select a video file.');
      return;
    }

    if (videos.length >= 3) {
      Alert.alert('Limit Reached', 'You can upload a maximum of 3 resume videos on the Plus Plan.');
      return;
    }

    setIsUploading(true);

    const formData = new FormData();
    formData.append('videos', {
      uri: selectedVideo.uri,
      type: selectedVideo.type,
      name: selectedVideo.name,
    } as any);

    axiosInstance
      .post('/api/upload/video', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })
      .then(uploadRes => {
        if (uploadRes.data?.success && uploadRes.data?.urls?.length > 0) {
          const uploadedUrl = uploadRes.data.urls[0];
          const newVideo = {
            id: Math.random().toString(36).substr(2, 9),
            url: uploadedUrl,
            title: newVideoTitle.trim(),
          };

          postVideoMutation.mutate({ videos: [newVideo], append: true }, {
            onSuccess: () => {
              Alert.alert('Success', 'Resume video uploaded and saved successfully!');
              setNewVideoTitle('');
              setSelectedVideo(null);
              setIsAddingVideo(false);
              refetchVideos();
            },
            onError: (err: any) => {
              Alert.alert('Error', apiErrorMessage(err, 'Failed to save video metadata.'));
            },
          });
        } else {
          Alert.alert('Error', uploadRes.data?.message || 'Failed to upload video to server.');
        }
      })
      .catch((err: any) => {
        console.error('Video upload error:', err);
        Alert.alert('Error', apiErrorMessage(err, 'Video upload failed.'));
      })
      .finally(() => {
        setIsUploading(false);
      });
  };

  const handleDeleteVideo = (videoId: string) => {
    Alert.alert('Delete Video', 'Are you sure you want to delete this resume video?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (deleteVideoMutation.isPending) return;
          deleteVideoMutation.mutate(videoId, {
            onSuccess: () => {
              Alert.alert('Success', 'Video deleted.');
              refetchVideos();
            },
            onError: (err: any) => {
              Alert.alert('Error', apiErrorMessage(err, 'Failed to delete video.'));
            },
          });
        },
      },
    ]);
  };

  // Helper function to append item to a list in editing mode
  const appendLanguage = () => {
    if (!newLang.trim()) return;
    setLanguages([...languages, {language: newLang.trim(), level: newLangLevel}]);
    setNewLang('');
    setShowAddLanguage(false);
  };

  const appendWorkExperience = () => {
    if (!newExpTitle.trim() || !newExpCompany.trim()) return null;
    const next = [
      ...workExperience,
      {
        title: newExpTitle.trim(),
        company: newExpCompany.trim(),
        startDate: newExpStart.trim(),
        endDate: newExpEnd.trim(),
        duration: newExpDuration.trim(),
      },
    ];
    setWorkExperience(next);
    setNewExpTitle('');
    setNewExpCompany('');
    setNewExpStart('');
    setNewExpEnd('');
    setNewExpDuration('');
    setShowAddExp(false);
    return next;
  };

  const appendEducation = () => {
    if (!newEduDegree.trim() || !newEduSchool.trim()) return null;
    const next = [
      ...education,
      {
        degree: newEduDegree.trim(),
        school: newEduSchool.trim(),
      },
    ];
    setEducation(next);
    setNewEduDegree('');
    setNewEduSchool('');
    setShowAddEdu(false);
    return next;
  };

  const appendCertification = () => {
    if (!newCertName.trim() || !newCertIssuer.trim()) return null;
    const next = [
      ...certifications,
      {
        name: newCertName.trim(),
        issuedBy: newCertIssuer.trim(),
        year: newCertYear.trim(),
      },
    ];
    setCertifications(next);
    setNewCertName('');
    setNewCertIssuer('');
    setNewCertYear('');
    setShowAddCert(false);
    return next;
  };

  const appendPortfolio = () => {
    if (!newPortTitle.trim()) return null;
    const next = [
      ...portfolio,
      {
        title: newPortTitle.trim(),
        description: newPortDesc.trim(),
        image: newPortImage.trim(),
        url: newPortUrl.trim(),
      },
    ];
    setPortfolio(next);
    setNewPortTitle('');
    setNewPortDesc('');
    setNewPortImage('');
    setNewPortUrl('');
    setShowAddPort(false);
    return next;
  };

  if (profileLoading || videosLoading || membershipLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader title={isEditing ? 'Edit Profile' : 'My Profile'} applyTopInset={false} />
        <ScrollView
          style={styles.container}
          contentContainerStyle={isWide && styles.wideContent}
          showsVerticalScrollIndicator={false}>
          <SkeletonProfile />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const userAvatar = freelancer.profileImage || freelancer.image || '';
  const userCover = freelancer.coverPhoto || '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Video Preview Modal */}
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
      <ScreenHeader
        title={isEditing ? 'Edit Profile' : 'My Profile'}
        applyTopInset={false}
        right={
          isEditing ? (
            <TouchableOpacity
              style={styles.saveHeaderBtn}
              onPress={() => handleSaveProfile()}
              accessibilityRole="button"
              disabled={profileMutation.isPending}>
              {profileMutation.isPending ? (
                <ActivityIndicator size="small" color={Colors.accent} />
              ) : (
                <Text style={styles.saveHeaderBtnText}>Save</Text>
              )}
            </TouchableOpacity>
          ) : (
            <HeaderIconButton icon="edit-2" label="Edit profile" color={Colors.accent} onPress={() => setIsEditing(true)} />
          )
        }
      />

      {/* Tabs */}
      {!isEditing && (
        <View style={styles.tabContainer}>
          <View style={[styles.tabRow, isWide && styles.wideContent]}>
          {(['details', 'portfolio', 'history'] as const).map(tab => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabButton, activeTab === tab && styles.tabButtonActive]}
              onPress={() => setActiveTab(tab)}>
              <Text style={[styles.tabButtonText, activeTab === tab && styles.tabButtonTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
          </View>
        </View>
      )}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isWide && styles.wideContent]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>
        
        {/* Cover Photo */}
        <View style={styles.coverWrapper}>
          {userCover ? (
            <Image source={{uri: userCover}} style={styles.coverImage} />
          ) : (
            <View style={styles.coverPlaceholder} />
          )}
          
          {/* Avatar Photo Overlapping */}
          <View style={styles.avatarWrapper}>
            {userAvatar ? (
              <Image source={{uri: userAvatar}} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarTextWrap, {backgroundColor: '#6366f1'}]}>
                <Text style={styles.avatarText}>{getInitials(name)}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.nameCard}>
          <Text style={styles.profileName} numberOfLines={2}>{name}</Text>
          <Text style={styles.profileRoleText}>Freelancer</Text>
          {freelancer.profileCompleteness != null && (
            <View style={styles.progressContainer}>
              <View style={styles.progressBg}>
                <View style={[styles.progressBar, {width: `${freelancer.profileCompleteness}%`}]} />
              </View>
              <Text style={styles.progressText}>{freelancer.profileCompleteness}% Complete</Text>
            </View>
          )}
        </View>

        {isEditing ? (
          /* EDIT MODE FORM */
          <View style={styles.formCard}>
            <Text style={styles.formSectionTitle}>Basic Details</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Profile Image URL</Text>
              <TextInput
                style={styles.input}
                value={profileImage}
                onChangeText={setProfileImage}
                placeholder="https://example.com/avatar.jpg"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Cover Photo URL</Text>
              <TextInput
                style={styles.input}
                value={coverPhoto}
                onChangeText={setCoverPhoto}
                placeholder="https://example.com/cover.jpg"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Professional Title</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Senior Full-Stack Engineer"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Hourly Rate ($/hr)</Text>
              <TextInput
                style={styles.input}
                value={hourlyRate}
                onChangeText={setHourlyRate}
                keyboardType="numeric"
                placeholder="e.g. 50"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Location</Text>
              <TextInput
                style={styles.input}
                value={location}
                onChangeText={setLocation}
                placeholder="e.g. New York, USA"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Professional Bio</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={5}
                placeholder="Tell clients about your background, tools, and expertise..."
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Skills (comma separated)</Text>
              <TextInput
                style={styles.input}
                value={skillsText}
                onChangeText={setSkillsText}
                placeholder="React Native, TypeScript, Node.js"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.separator} />
            <Text style={styles.formSectionTitle}>Preferences & Privacy</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Visibility ({visibility})</Text>
              <View style={styles.optionRow}>
                {['Public', 'Private'].map(val => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.optionBtn, visibility === val && styles.optionBtnActive]}
                    onPress={() => setVisibility(val)}>
                    <Text style={[styles.optionBtnText, visibility === val && styles.optionBtnTextActive]}>{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Custom Profile URL</Text>
              <TextInput
                style={styles.input}
                value={customUrl}
                onChangeText={setCustomUrl}
                placeholder="/freelancers/username"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Project Preference</Text>
              <TextInput
                style={styles.input}
                value={projectPreference}
                onChangeText={setProjectPreference}
                placeholder="e.g. Both short-term and long-term projects"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Earnings Privacy</Text>
              <TextInput
                style={styles.input}
                value={earningsPrivacy}
                onChangeText={setEarningsPrivacy}
                placeholder="e.g. Hide my VertoWork earnings"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Experience Level ({experienceLevel})</Text>
              <View style={styles.optionRow}>
                {['entry', 'intermediate', 'expert'].map(val => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.optionBtn, experienceLevel === val && styles.optionBtnActive]}
                    onPress={() => setExperienceLevel(val as any)}>
                    <Text style={[styles.optionBtnText, experienceLevel === val && styles.optionBtnTextActive]}>
                      {val.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.separator} />
            
            {/* Manage Languages */}
            <View style={styles.listHeaderRow}>
              <Text style={styles.formSectionTitle}>Languages</Text>
              <TouchableOpacity style={styles.listAddBtn} onPress={() => setShowAddLanguage(!showAddLanguage)}>
                <Text style={styles.listAddBtnText}>{showAddLanguage ? 'Cancel' : '+ Add'}</Text>
              </TouchableOpacity>
            </View>

            {showAddLanguage && (
              <View style={styles.itemAddBox}>
                <TextInput
                  style={styles.subInput}
                  value={newLang}
                  onChangeText={setNewLang}
                  placeholder="Language (e.g. Spanish)"
                  placeholderTextColor={Colors.textMuted}
                />
                <TextInput
                  style={[styles.subInput, {marginTop: 6}]}
                  value={newLangLevel}
                  onChangeText={setNewLangLevel}
                  placeholder="Proficiency (e.g. Fluent)"
                  placeholderTextColor={Colors.textMuted}
                />
                <TouchableOpacity style={styles.confirmAddBtn} onPress={appendLanguage}>
                  <Text style={styles.confirmAddBtnText}>Save Language</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.itemTags}>
              {languages.map((l, idx) => (
                <View key={idx} style={styles.itemTag}>
                  <Text style={styles.itemTagText}>{l.language} ({l.level})</Text>
                  <TouchableOpacity
                    hitSlop={{top: 12, bottom: 12, left: 8, right: 12}}
                    accessibilityRole="button"
                    accessibilityLabel="Remove language"
                    onPress={() => setLanguages(languages.filter((_, i) => i !== idx))}>
                    <Icon name="x" size={14} color="#ef4444" style={{marginLeft: 4}} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelEdit}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={() => handleSaveProfile()}
                disabled={profileMutation.isPending}>
                {profileMutation.isPending ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* VIEW MODE - TAB SWITCHED CONTENT */
          <View style={styles.viewContainer}>
            {/* ── DETAILS TAB ── */}
            {activeTab === 'details' && (
              <View>
                {/* Meta details */}
                <View style={styles.card}>
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Title</Text>
                      <Text style={styles.metaVal}>{freelancer.title || 'No title set'}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Hourly Rate</Text>
                      <Text style={[styles.metaVal, {color: Colors.success}]}>
                        {freelancer.hourlyRate ? `$${freelancer.hourlyRate}/hr` : 'N/A'}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.metaRow, {marginTop: Spacing.md}]}>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Location</Text>
                      <Text style={styles.metaVal}>📍 {freelancer.location || 'Not specified'}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Experience</Text>
                      <Text style={styles.metaVal}>{String(
                        freelancer.experienceLevel ||
                          (typeof freelancer.experience === 'string' && freelancer.experience) ||
                          'intermediate',
                      ).toUpperCase()}</Text>
                    </View>
                  </View>
                </View>

                {/* About & Bio */}
                <Text style={styles.sectionTitle}>About Me</Text>
                <View style={styles.card}>
                  <Text style={styles.bioText}>
                    {description || 'No biography details set. Tap edit to write an intro.'}
                  </Text>
                </View>

                {/* Skills */}
                <Text style={styles.sectionTitle}>Skills</Text>
                <View style={styles.skillsCard}>
                  {freelancer.skills && freelancer.skills.length > 0 ? (
                    <View style={styles.skillsRow}>
                      {freelancer.skills.map((skill: string) => (
                        <View key={skill} style={styles.skillChip}>
                          <Text style={styles.skillChipText}>{skill}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.emptyText}>No skills listed yet.</Text>
                  )}
                </View>



                {/* Languages */}
                <Text style={styles.sectionTitle}>Languages</Text>
                <View style={styles.card}>
                  {languages && languages.length > 0 ? (
                    languages.map((l, index) => (
                      <View key={index} style={[styles.listCardItem, index > 0 && styles.listCardBorder]}>
                        <Text style={styles.listCardTitle}>{l.language}</Text>
                        <Text style={styles.listCardMeta}>{l.level}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyText}>No languages declared.</Text>
                  )}
                </View>

                {/* Preferences summary */}
                <Text style={styles.sectionTitle}>Preferences</Text>
                <View style={styles.card}>
                  <Text style={styles.prefLabel}>Visibility: <Text style={{fontFamily: Fonts.family, fontWeight: 'normal', color: Colors.textSecondary}}>{visibility}</Text></Text>
                  <Text style={styles.prefLabel}>Custom URL: <Text style={{fontFamily: Fonts.family, fontWeight: 'normal', color: Colors.textSecondary}}>{customUrl || 'None'}</Text></Text>
                  <Text style={styles.prefLabel}>Project Preference: <Text style={{fontFamily: Fonts.family, fontWeight: 'normal', color: Colors.textSecondary}}>{projectPreference}</Text></Text>
                  <Text style={styles.prefLabel}>Earnings Privacy: <Text style={{fontFamily: Fonts.family, fontWeight: 'normal', color: Colors.textSecondary}}>{earningsPrivacy}</Text></Text>
                </View>
              </View>
            )}

            {/* ── PORTFOLIO TAB ── */}
            {activeTab === 'portfolio' && (
              <View>
                {/* PORTFOLIO SECTION (ALL USERS) */}
                <View style={styles.videoHeaderRow}>
                  <Text style={styles.sectionTitle}>Portfolio Items</Text>
                  <TouchableOpacity style={styles.addVideoBtn} onPress={() => setShowAddPort(!showAddPort)}>
                    <Text style={styles.addVideoBtnText}>{showAddPort ? 'Cancel' : '+ Add Item'}</Text>
                  </TouchableOpacity>
                </View>

                {showAddPort && (
                  <View style={styles.addVideoCard}>
                    <TextInput
                      style={styles.input}
                      value={newPortTitle}
                      onChangeText={setNewPortTitle}
                      placeholder="Project Title"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newPortDesc}
                      onChangeText={setNewPortDesc}
                      placeholder="Description"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newPortImage}
                      onChangeText={setNewPortImage}
                      placeholder="Project Image URL"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newPortUrl}
                      onChangeText={setNewPortUrl}
                      placeholder="Project URL link"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TouchableOpacity style={styles.confirmVideoBtn} onPress={() => {
                      const next = appendPortfolio();
                      if (next) handleSaveProfile({portfolio: next});
                    }}>
                      <Text style={styles.confirmVideoBtnText}>Save Portfolio Item</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {portfolio.length === 0 ? (
                  <View style={[styles.card, styles.emptyCard]}>
                    <Icon name="briefcase" size={32} color={Colors.textMuted} style={styles.emptyIcon} />
                    <Text style={styles.emptyTitle}>No portfolio items yet</Text>
                    <Text style={styles.emptySub}>Add details of projects you have worked on previously.</Text>
                  </View>
                ) : (
                  portfolio.map((item, idx) => (
                    <View key={idx} style={styles.portfolioCardItem}>
                      {item.image ? (
                        <Image source={{uri: item.image}} style={styles.portImage} />
                      ) : (
                        <View style={styles.portImagePlaceholder}>
                          <Icon name="image" size={24} color="#CBD5E1" />
                        </View>
                      )}
                      <View style={styles.portContent}>
                        <Text style={styles.portTitle}>{item.title}</Text>
                        <Text style={styles.portDesc} numberOfLines={2}>{item.description}</Text>
                        {item.url ? <Text style={styles.portUrl}>{item.url}</Text> : null}
                      </View>
                      <TouchableOpacity
                        style={styles.portDeleteBtn}
                        onPress={() => {
                          const next = portfolio.filter((_, i) => i !== idx);
                          setPortfolio(next);
                          handleSaveProfile({portfolio: next});
                        }}>
                        <Icon name="trash-2" size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                {/* RESUME VIDEOS SECTION (PLUS PLAN ONLY) */}
                <View style={styles.separator} />
                <View style={styles.videoHeaderRow}>
                  <Text style={styles.sectionTitle}>Resume Videos (Plus Plan)</Text>
                  {isOnPlus && (
                    <TouchableOpacity style={styles.addVideoBtn} onPress={() => setIsAddingVideo(!isAddingVideo)}>
                      <Text style={styles.addVideoBtnText}>{isAddingVideo ? 'Cancel' : '+ Add Video'}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {isOnPlus ? (
                  /* PLUS USER FLOW */
                  <View>
                    {isAddingVideo && (
                      <View style={styles.addVideoCard}>
                        <Text style={styles.addVideoTitle}>New Resume Video</Text>
                        <TextInput
                          style={styles.input}
                          value={newVideoTitle}
                          onChangeText={setNewVideoTitle}
                          placeholder="Video Title (e.g. Intro & Experience Summary)"
                          placeholderTextColor={Colors.textMuted}
                          editable={!isUploading}
                        />
                        <View style={{height: Spacing.sm}} />
                        
                        {selectedVideo ? (
                          <View style={styles.selectedFileRow}>
                            <Icon name="file" size={16} color={Colors.accent} />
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
                            <Icon name="upload-cloud" size={18} color={Colors.accent} />
                            <Text style={styles.pickFileText}>Select Video from Gallery</Text>
                          </TouchableOpacity>
                        )}

                        <View style={styles.addVideoActions}>
                          <TouchableOpacity 
                            style={styles.cancelVideoBtn} 
                            onPress={() => {
                              setIsAddingVideo(false);
                              setNewVideoTitle('');
                              setSelectedVideo(null);
                            }}
                            disabled={isUploading}>
                            <Text style={styles.cancelVideoBtnText}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.confirmVideoBtn}
                            onPress={handleAddVideo}
                            disabled={isUploading || postVideoMutation.isPending || !newVideoTitle.trim() || !selectedVideo}>
                            {isUploading || postVideoMutation.isPending ? (
                              <ActivityIndicator size="small" color={Colors.white} />
                            ) : (
                              <Text style={styles.confirmVideoBtnText}>Upload & Save</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {videos.length === 0 ? (
                      <View style={[styles.card, styles.emptyCard]}>
                        <Icon name="video" size={32} color={Colors.textMuted} style={styles.emptyIcon} />
                        <Text style={styles.emptyTitle}>No resume videos</Text>
                        <Text style={styles.emptySub}>Add demonstration or elevator pitches to showcase to clients (Max 3).</Text>
                      </View>
                    ) : (
                      videos.map((vid: any) => (
                        <View key={vid.id || vid._id} style={styles.videoCard}>
                          <TouchableOpacity
                            style={styles.videoPlayerContainer}
                            onPress={() => setPlayingVideoUrl(vid.url.startsWith('http') ? vid.url : `${API_BASE_URL}${vid.url}`)}
                            activeOpacity={0.85}>
                            {vid.thumbnail ? (
                              <Image
                                source={{uri: vid.thumbnail.startsWith('http') ? vid.thumbnail : `${API_BASE_URL}${vid.thumbnail}`}}
                                style={StyleSheet.absoluteFill}
                                resizeMode="cover"
                              />
                            ) : (
                              <Video
                                source={{uri: vid.url.startsWith('http') ? vid.url : `${API_BASE_URL}${vid.url}`}}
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
                              <Icon name="play-circle" size={28} color="rgba(255,255,255,0.9)" />
                            </View>
                          </TouchableOpacity>
                          <View style={styles.videoContent}>
                            <Text style={styles.videoTitleText}>{vid.title || 'Resume Video'}</Text>
                            <Text style={styles.videoUrlText} numberOfLines={1}>
                              Tap ▶ to preview
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.deleteVideoBtn}
                            disabled={deleteVideoMutation.isPending}
                            onPress={() => handleDeleteVideo(vid.id || vid._id)}>
                            <Icon name="trash-2" size={16} color={Colors.error} />
                          </TouchableOpacity>
                        </View>
                      ))
                    )}
                  </View>
                ) : (
                  /* LOCKED UPSELL VIEW FOR BASIC USERS */
                  <View style={styles.lockedCard}>
                    <Icon name="lock" size={36} color="#FF6B35" style={styles.lockedIcon} />
                    <Text style={styles.lockedTitle}>Resume Video Upload Locked</Text>
                    <Text style={styles.lockedDesc}>
                      Upgrade to the Plus Plan to attach resume videos to your profile and proposals. Let clients hear your pitch!
                    </Text>
                    <TouchableOpacity
                      style={styles.upgradeBtn}
                      onPress={() => navigation.navigate('FreelancerPlans')}>
                      <Text style={styles.upgradeBtnText}>Upgrade to Plus — Starting ₹499/mo</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ── HISTORY TAB ── */}
            {activeTab === 'history' && (
              <View>
                {/* WORK EXPERIENCE */}
                <View style={styles.videoHeaderRow}>
                  <Text style={styles.sectionTitle}>Work Experience</Text>
                  <TouchableOpacity style={styles.addVideoBtn} onPress={() => setShowAddExp(!showAddExp)}>
                    <Text style={styles.addVideoBtnText}>{showAddExp ? 'Cancel' : '+ Add Work'}</Text>
                  </TouchableOpacity>
                </View>

                {showAddExp && (
                  <View style={styles.addVideoCard}>
                    <TextInput
                      style={styles.input}
                      value={newExpTitle}
                      onChangeText={setNewExpTitle}
                      placeholder="Job Title (e.g. Senior iOS Developer)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newExpCompany}
                      onChangeText={setNewExpCompany}
                      placeholder="Company Name"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newExpStart}
                      onChangeText={setNewExpStart}
                      placeholder="Start Date (e.g. Jan 2023)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newExpEnd}
                      onChangeText={setNewExpEnd}
                      placeholder="End Date (e.g. Present)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newExpDuration}
                      onChangeText={setNewExpDuration}
                      placeholder="Duration (e.g. 1 yr 6 mos)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TouchableOpacity style={styles.confirmVideoBtn} onPress={() => {
                      const next = appendWorkExperience();
                      if (next) handleSaveProfile({workExperience: next});
                    }}>
                      <Text style={styles.confirmVideoBtnText}>Save Experience</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {workExperience.length === 0 ? (
                  <View style={[styles.card, styles.emptyCard]}>
                    <Icon name="clock" size={32} color={Colors.textMuted} style={styles.emptyIcon} />
                    <Text style={styles.emptyTitle}>No work experience listed</Text>
                    <Text style={styles.emptySub}>Declare your employment history to gain clients' trust.</Text>
                  </View>
                ) : (
                  workExperience.map((exp, idx) => (
                    <View key={idx} style={styles.portfolioCardItem}>
                      <View style={styles.iconBox}>
                        <Icon name="briefcase" size={18} color="#FF6B35" />
                      </View>
                      <View style={styles.portContent}>
                        <Text style={styles.portTitle}>{exp.title}</Text>
                        <Text style={styles.portDesc}>{exp.company}</Text>
                        <Text style={styles.durationText}>
                          {exp.startDate} - {exp.endDate || 'Present'} {exp.duration ? `(${exp.duration})` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.portDeleteBtn}
                        onPress={() => {
                          const next = workExperience.filter((_, i) => i !== idx);
                          setWorkExperience(next);
                          handleSaveProfile({workExperience: next});
                        }}>
                        <Icon name="trash-2" size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                {/* EDUCATION */}
                <View style={styles.separator} />
                <View style={styles.videoHeaderRow}>
                  <Text style={styles.sectionTitle}>Education</Text>
                  <TouchableOpacity style={styles.addVideoBtn} onPress={() => setShowAddEdu(!showAddEdu)}>
                    <Text style={styles.addVideoBtnText}>{showAddEdu ? 'Cancel' : '+ Add Edu'}</Text>
                  </TouchableOpacity>
                </View>

                {showAddEdu && (
                  <View style={styles.addVideoCard}>
                    <TextInput
                      style={styles.input}
                      value={newEduDegree}
                      onChangeText={setNewEduDegree}
                      placeholder="Degree / Certificate (e.g. BS Computer Science)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newEduSchool}
                      onChangeText={setNewEduSchool}
                      placeholder="School Name"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TouchableOpacity style={styles.confirmVideoBtn} onPress={() => {
                      const next = appendEducation();
                      if (next) handleSaveProfile({education: next});
                    }}>
                      <Text style={styles.confirmVideoBtnText}>Save Education</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {education.length === 0 ? (
                  <View style={[styles.card, styles.emptyCard]}>
                    <Icon name="book" size={32} color={Colors.textMuted} style={styles.emptyIcon} />
                    <Text style={styles.emptyTitle}>No education details listed</Text>
                    <Text style={styles.emptySub}>Declare colleges, degrees, and certificates.</Text>
                  </View>
                ) : (
                  education.map((edu, idx) => (
                    <View key={idx} style={styles.portfolioCardItem}>
                      <View style={styles.iconBox}>
                        <Icon name="book-open" size={18} color="#FF6B35" />
                      </View>
                      <View style={styles.portContent}>
                        <Text style={styles.portTitle}>{edu.degree}</Text>
                        <Text style={styles.portDesc}>{edu.school}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.portDeleteBtn}
                        onPress={() => {
                          const next = education.filter((_, i) => i !== idx);
                          setEducation(next);
                          handleSaveProfile({education: next});
                        }}>
                        <Icon name="trash-2" size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                {/* CERTIFICATIONS */}
                <View style={styles.separator} />
                <View style={styles.videoHeaderRow}>
                  <Text style={styles.sectionTitle}>Certifications</Text>
                  <TouchableOpacity style={styles.addVideoBtn} onPress={() => setShowAddCert(!showAddCert)}>
                    <Text style={styles.addVideoBtnText}>{showAddCert ? 'Cancel' : '+ Add Cert'}</Text>
                  </TouchableOpacity>
                </View>

                {showAddCert && (
                  <View style={styles.addVideoCard}>
                    <TextInput
                      style={styles.input}
                      value={newCertName}
                      onChangeText={setNewCertName}
                      placeholder="Certification Name"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newCertIssuer}
                      onChangeText={setNewCertIssuer}
                      placeholder="Issued By (e.g. AWS)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TextInput
                      style={[styles.input, {marginTop: 6}]}
                      value={newCertYear}
                      onChangeText={setNewCertYear}
                      placeholder="Year (e.g. 2024)"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <TouchableOpacity style={styles.confirmVideoBtn} onPress={() => {
                      const next = appendCertification();
                      if (next) handleSaveProfile({certifications: next});
                    }}>
                      <Text style={styles.confirmVideoBtnText}>Save Certification</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {certifications.length === 0 ? (
                  <View style={[styles.card, styles.emptyCard]}>
                    <Icon name="award" size={32} color={Colors.textMuted} style={styles.emptyIcon} />
                    <Text style={styles.emptyTitle}>No certifications yet</Text>
                    <Text style={styles.emptySub}>Add details of verified achievements, credentials, or licenses.</Text>
                  </View>
                ) : (
                  certifications.map((cert, idx) => (
                    <View key={idx} style={styles.portfolioCardItem}>
                      <View style={styles.iconBox}>
                        <Icon name="award" size={18} color="#FF6B35" />
                      </View>
                      <View style={styles.portContent}>
                        <Text style={styles.portTitle}>{cert.name}</Text>
                        <Text style={styles.portDesc}>{cert.issuedBy} · {cert.year}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.portDeleteBtn}
                        onPress={() => {
                          const next = certifications.filter((_, i) => i !== idx);
                          setCertifications(next);
                          handleSaveProfile({certifications: next});
                        }}>
                        <Icon name="trash-2" size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        )}
        <View style={{height: 32}} />
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  scrollContent: {paddingHorizontal: Spacing.lg, paddingBottom: 24},
  
  flex: {flex: 1},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  saveHeaderBtn: {minWidth: 48, minHeight: 48, paddingHorizontal: Spacing.sm, justifyContent: 'center', alignItems: 'center'},
  saveHeaderBtnText: {color: Colors.accent, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.sm},

  // Tabbed system style
  tabRow: {flexDirection: 'row'},
  tabContainer: {
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  tabButton: {
    minHeight: 44,
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: Colors.accent,
  },
  tabButtonText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },
  tabButtonTextActive: {
    color: Colors.accent,
  },

  // Cover Photo
  coverWrapper: {
    height: 140,
    position: 'relative',
    marginTop: Spacing.md,
    borderRadius: BorderRadius.lg,
    overflow: 'visible',
  },
  coverImage: {
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.lg,
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#cbd5e1',
    borderRadius: BorderRadius.lg,
  },

  // Avatar Overlapping Cover Photo
  avatarWrapper: {
    position: 'absolute',
    bottom: -40,
    left: '50%',
    marginLeft: -40,
    width: 80,
    height: 80,
    borderRadius: BorderRadius.full,
    borderWidth: 3,
    borderColor: Colors.white,
    overflow: 'hidden',
    backgroundColor: Colors.white,
    ...Shadows.sm,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.full,
  },
  avatarTextWrap: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
  },

  // Name Card
  nameCard: {
    alignItems: 'center',
    marginTop: 48,
    marginBottom: Spacing.md,
  },
  profileName: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  profileRoleText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  progressBg: {
    width: 100,
    maxWidth: '50%',
    height: 6,
    backgroundColor: Colors.gray200,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: Colors.success,
  },
  progressText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.bold,
    color: Colors.textSecondary,
  },

  // Cards & Views
  viewContainer: {flex: 1},
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: '#1B365D',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.xs,
    marginTop: Spacing.md,
  },
  emptyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },

  // Meta row layout
  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md},
  metaItem: {flexGrow: 1, flexBasis: 120},
  metaLabel: {fontFamily: Fonts.family, fontSize: Typography.xs - 2, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2},
  metaVal: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.text},

  // Bio
  bioText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
  },

  // Skills styling
  skillsCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  skillsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  skillChip: {backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: '#bfdbfe'},
  skillChipText: {fontFamily: Fonts.family, fontSize: Typography.xs - 1, color: '#1d4ed8', fontWeight: Typography.semibold},

  // Contact list rows
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  contactText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },

  // Preferences styles
  prefLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginVertical: 4,
  },

  // Portfolio items
  portfolioCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  portImage: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    marginRight: Spacing.md,
    backgroundColor: '#F1F5F9',
  },
  portImagePlaceholder: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  portContent: {
    minWidth: 0,
    flex: 1,
  },
  portTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  portDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  portUrl: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 3,
    color: Colors.accent,
    marginTop: 2,
    textDecorationLine: 'underline',
  },
  portDeleteBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  // Plus resume videos locked view
  lockedCard: {
    backgroundColor: '#fff7ed',
    borderRadius: BorderRadius.xl,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderStyle: 'dashed',
    padding: Spacing.lg,
    alignItems: 'center',
    textAlign: 'center',
  },
  lockedIcon: {
    marginBottom: Spacing.xs,
  },
  lockedTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs + 1,
    fontWeight: Typography.bold,
    color: '#ea580c',
    marginBottom: 4,
  },
  lockedDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 1,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: Spacing.md,
  },
  upgradeBtn: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  upgradeBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
  },

  // Video display items
  videoHeaderRow: {
    flexWrap: 'wrap',
    gap: Spacing.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  addVideoBtn: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: Colors.accentGlow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
  },
  addVideoBtnText: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.bold,
  },
  addVideoCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.accentGlow,
    ...Shadows.sm,
  },
  addVideoTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  addVideoActions: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  cancelVideoBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  cancelVideoBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
    fontWeight: Typography.semibold,
  },
  confirmVideoBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    marginTop: 6,
    alignItems: 'center',
  },
  confirmVideoBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.white,
    fontWeight: Typography.bold,
  },
  videoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  videoIconWrap: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  videoContent: {
    minWidth: 0,
    flex: 1,
  },
  videoTitleText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  videoUrlText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 3,
    color: Colors.textMuted,
    marginTop: 1,
  },
  deleteVideoBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xs,
  },
  emptyCard: {
    alignItems: 'center',
    padding: Spacing.lg,
  },
  emptyIcon: {
    marginBottom: Spacing.xs,
  },
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs + 1,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 2,
  },
  emptySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
    textAlign: 'center',
  },

  // Edit Mode Form Styling
  formCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
    marginTop: Spacing.xs,
  },
  formSectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginVertical: 6,
  },
  inputGroup: {
    marginBottom: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 1,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 4,
  },
  input: {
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
  subInput: {
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    minHeight: 44,
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 1,
    color: Colors.text,
    backgroundColor: Colors.primaryLight,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingVertical: Spacing.sm,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.gray200,
    marginVertical: Spacing.md,
  },
  optionRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
  },
  optionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: BorderRadius.md,
    paddingVertical: 6,
    paddingHorizontal: 4,
    minHeight: 44,
    minWidth: 80,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
  },
  optionBtnActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentGlow,
  },
  optionBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },
  optionBtnTextActive: {
    color: Colors.accent,
  },
  formActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray300,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
  },
  cancelBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },
  saveBtn: {
    flex: 2,
    minHeight: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.white,
  },

  // List additions
  listHeaderRow: {
    flexWrap: 'wrap',
    gap: Spacing.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  listAddBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accentGlow,
  },
  listAddBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },
  itemAddBox: {
    backgroundColor: Colors.primaryLight,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    marginBottom: Spacing.sm,
  },
  confirmAddBtn: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.md,
    paddingVertical: 6,
    alignItems: 'center',
    marginTop: 8,
  },
  confirmAddBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    fontWeight: Typography.bold,
  },
  itemTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  itemTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  itemTagText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
  },

  // History layouts
  listCardItem: {
    paddingVertical: 8,
  },
  listCardBorder: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  listCardTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  listCardMeta: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 2,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    backgroundColor: '#fff7ed',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  durationText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs - 3,
    color: Colors.textMuted,
    marginTop: 2,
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
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.accent,
    borderStyle: 'dashed',
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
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
    width: 80,
    height: 60,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    marginRight: Spacing.sm,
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
    bottom: 4,
    right: 4,
    opacity: 0.9,
  },
});
