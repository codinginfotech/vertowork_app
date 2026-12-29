import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  Linking,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import BidIcon from '../../components/common/BidIcon';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Feather';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useAuthStore} from '../../store/authStore';
import {
  useGetFreelancerMembershipStatus,
  useGetContactsInfo,
  useContactsInfoEdit,
} from '../../hooks/useProfile';
import {MainStackParamList} from '../../navigation/AppNavigator';
import {WEB_BASE_URL} from '../../config/env';
import {useAgencyMode} from '../../hooks/useAccount';
import ScreenHeader from '../../components/common/ScreenHeader';
import { apiErrorMessage } from '../../utils/errors';
import { INVALID_PHONE_MESSAGE, isValidPhone } from '../../utils/validation';

// Matches the PUT /api/contacts/[id] contract on the website.
interface ContactForm {
  phone: string;
  companyName: string;
  address: string;
  address2: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

const EMPTY_CONTACT: ContactForm = {
  phone: '',
  companyName: '',
  address: '',
  address2: '',
  city: '',
  state: '',
  zipCode: '',
  country: '',
};

const CONTACT_FIELDS: Array<{key: keyof ContactForm; label: string; keyboard?: 'phone-pad'}> = [
  {key: 'phone', label: 'Phone', keyboard: 'phone-pad'},
  {key: 'companyName', label: 'Company name'},
  {key: 'address', label: 'Address line 1'},
  {key: 'address2', label: 'Address line 2'},
  {key: 'city', label: 'City'},
  {key: 'state', label: 'State'},
  {key: 'zipCode', label: 'Zip code'},
  {key: 'country', label: 'Country'},
];

const openWebPage = async (path: string) => {
  const url = `${WEB_BASE_URL}${path}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open page', url);
  }
};

interface SettingItem {
  icon: string;
  label: string;
  sub: string;
  onPress?: () => void;
}

export default function FreelancerSettingsScreen() {
  const {user, clearAuth} = useAuthStore();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const {data: membershipData} = useGetFreelancerMembershipStatus();
  const {data: contactInfo} = useGetContactsInfo({userId: user?.id || ''});
  const contactEdit = useContactsInfoEdit();

  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactForm, setContactForm] = useState<ContactForm>(EMPTY_CONTACT);

  // Agency mode: the agency's plan and bids, bought on the website (as in the drawer).
  const agency = useAgencyMode();

  // Seed the form from the saved contact (also on open, dropping unsaved edits).
  const seedContactForm = () => {
    const c = (contactInfo as any)?.contact;
    if (!c) {
      setContactForm(EMPTY_CONTACT);
      return;
    }
    setContactForm({
      phone: c.phone ?? '',
      companyName: c.companyName ?? '',
      address: c.location?.address ?? '',
      address2: c.location?.address2 ?? '',
      city: c.location?.city ?? '',
      state: c.location?.state ?? '',
      zipCode: c.location?.zipCode ?? '',
      country: c.location?.country ?? '',
    });
  };

  const openContactModal = () => {
    seedContactForm();
    setContactModalOpen(true);
  };

  const handleSaveContact = async () => {
    if (!user?.id || contactEdit.isPending) return;
    // Optional, but if given it must look like a phone number (same rule as the server).
    if (contactForm.phone.trim() && !isValidPhone(contactForm.phone)) {
      Alert.alert('Invalid Phone Number', INVALID_PHONE_MESSAGE);
      return;
    }
    try {
      await contactEdit.mutateAsync({
        userId: user.id,
        data: {...contactForm, role: 'freelancer'},
      });
      setContactModalOpen(false);
      Alert.alert('Saved', 'Contact info saved.');
    } catch (err: any) {
      Alert.alert('Could not save', apiErrorMessage(err, 'Please try again.'));
    }
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('FreelancerHome');
    }
  };

  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const insets = useSafeAreaInsets();

  const bidsRemaining =
    membershipData?.bidsRemaining ??
    membershipData?.subscription?.bitsRemaining ??
    null;

  const planKey = membershipData?.planKey ?? membershipData?.subscription?.planKey;
  const isOnPlus = planKey === 'plus' || planKey === 'agency_plus';
  const planLabel =
    membershipData?.planLabel ??
    membershipData?.subscription?.planLabel ??
    (agency ? 'Agency Basic' : 'Basic');

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Sign Out', style: 'destructive', onPress: () => clearAuth()},
    ]);
  };

  const sections: Array<{title: string; items: SettingItem[]}> = [
    {
      title: 'Account',
      items: [
        {icon: 'user', label: 'Profile', sub: user?.name || 'View & edit your profile', onPress: () => navigation.navigate('FreelancerProfile')},
        {icon: 'mail', label: 'Email', sub: user?.email || 'Not set'},
        {
          icon: 'map-pin',
          label: 'Contact Info',
          sub: (contactInfo as any)?.contact?.phone || 'Add phone & address',
          onPress: openContactModal,
        },
      ],
    },
    {
      title: 'Membership & Bids',
      items: [
        // The server reports the plan in force (an expired Plus comes back as Basic).
        {icon: 'star', label: 'Current Plan', sub: isOnPlus ? `${planLabel} Plan (Active)` : `${planLabel} Plan`, onPress: agency ? undefined : () => navigation.navigate('FreelancerPlans')},
        {icon: 'bids', label: 'Bids Remaining', sub: bidsRemaining != null ? `${bidsRemaining} bids remaining` : 'Loading...', onPress: agency ? undefined : () => navigation.navigate('FreelancerMembership')},
        ...(agency
          ? []
          : [{icon: 'arrow-up-circle', label: 'Upgrade Plan', sub: 'Get more bids & features', onPress: () => navigation.navigate('FreelancerPlans')}]),
        {icon: 'list', label: 'Transactions', sub: 'View payment history', onPress: () => navigation.navigate('PaymentCenter', {initialTab: 'transactions'})},
      ],
    },
    {
      title: 'Earnings & Withdrawals',
      items: [
        {
          icon: 'trending-down',
          label: 'Withdrawals',
          sub: 'Manage your earnings',
          onPress: () => navigation.navigate('PaymentCenter', {initialTab: 'withdraw'}),
        },
        {
          icon: 'credit-card',
          label: 'Payment Methods',
          sub: 'Add or edit payout accounts',
          onPress: () => navigation.navigate('PaymentCenter', {initialTab: 'wallet'}),
        },
      ],
    },
    {
      title: 'Support',
      items: [
        {
          icon: 'help-circle',
          label: 'Help Center',
          sub: 'FAQs and guides',
          onPress: () => openWebPage('/help-center'),
        },
        {
          icon: 'file-text',
          label: 'Terms of Service',
          sub: 'View terms',
          onPress: () => openWebPage('/terms-and-conditions'),
        },
        {
          icon: 'lock',
          label: 'Privacy Policy',
          sub: 'How we use your data',
          onPress: () => openWebPage('/privacy-policy'),
        },
      ],
    },
    {
      title: 'Account & Privacy',
      items: [
        {
          icon: 'trash-2',
          label: 'Delete my account',
          sub: 'This can’t be undone',
          onPress: () => navigation.navigate('DeleteAccount'),
        },
      ],
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Settings" onBack={handleBack} applyTopInset={false} />
      <ScrollView
        contentContainerStyle={[styles.content, isWide && styles.wideContent]}
        showsVerticalScrollIndicator={false}>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>
              {(user?.name || 'F').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName} numberOfLines={2}>{user?.name || 'Freelancer'}</Text>
            <Text style={styles.profileEmail} numberOfLines={1}>{user?.email}</Text>
            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>Freelancer</Text>
            </View>
          </View>
        </View>

        {/* Bids Banner */}
        <View style={styles.bidsBanner}>
          <BidIcon size={28} color={Colors.accent} style={styles.bidsIcon} />
          <View style={styles.bidsInfo}>
            <Text style={styles.bidsTitle}>Bids Balance</Text>
            <Text style={styles.bidsValue}>
              {bidsRemaining != null ? bidsRemaining : '—'}
              <Text style={styles.bidsSub}> bids remaining</Text>
            </Text>
          </View>
          {!agency && (
            <TouchableOpacity
              style={styles.bidsBtn}
              onPress={() => navigation.navigate('FreelancerMembership')}>
              <Text style={styles.bidsBtnText}>Buy More</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Sections */}
        {sections.map(section => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionCard}>
              {section.items.map((item, index) => (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    styles.settingRow,
                    index < section.items.length - 1 && styles.settingRowBorder,
                  ]}
                  onPress={item.onPress}
                  activeOpacity={item.onPress ? 0.7 : 1}>
                  <View style={styles.settingIcon}>
                    {item.icon === 'bids' ? (
                      <BidIcon size={20} color={Colors.accentNavy} />
                    ) : (
                      <Icon name={item.icon} size={19} color={Colors.accentNavy} />
                    )}
                  </View>
                  <View style={styles.settingContent}>
                    <Text style={styles.settingLabel}>{item.label}</Text>
                    <Text style={styles.settingSub} numberOfLines={1}>{item.sub}</Text>
                  </View>
                  {item.onPress && <Text style={styles.chevron}>›</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}><Icon name="log-out" size={16} />  Sign Out</Text>
        </TouchableOpacity>

        <View style={{height: 24}} />
      </ScrollView>

      {/* ── Contact Info editor (PUT /api/contacts/:id) ── */}
      <Modal
        visible={contactModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setContactModalOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalCard, {paddingBottom: Spacing.lg + insets.bottom}]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Contact Info</Text>
              <TouchableOpacity
                onPress={() => setContactModalOpen(false)}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <Icon name="x" size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {CONTACT_FIELDS.map(f => (
                <View key={f.key} style={styles.field}>
                  <Text style={styles.fieldLabel}>{f.label}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={contactForm[f.key]}
                    onChangeText={t => setContactForm(prev => ({...prev, [f.key]: t}))}
                    keyboardType={f.keyboard ?? 'default'}
                    placeholder={f.label}
                    placeholderTextColor={Colors.gray300}
                  />
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveBtn, contactEdit.isPending && styles.saveBtnDisabled]}
              onPress={handleSaveContact}
              disabled={contactEdit.isPending}>
              {contactEdit.isPending ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>Save</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    maxHeight: '88%',
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  modalCloseBtn: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12},
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
  },
  modalTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.text,
  },
  modalBody: {
    flexGrow: 0,
  },
  field: {
    marginBottom: Spacing.md,
  },
  fieldLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  fieldInput: {
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 48,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
    backgroundColor: Colors.white,
  },
  saveBtn: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.accentNavy,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: '700',
  },
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {padding: Spacing.lg},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  pageTitle: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.text, marginBottom: Spacing.lg},

  profileCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: '#6366f1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatarText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold},
  profileInfo: {flex: 1, minWidth: 0, marginLeft: Spacing.md},
  profileName: {fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text},
  profileEmail: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: 6},
  roleBadge: {
    backgroundColor: '#ede9fe',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  roleText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#7c3aed', fontWeight: Typography.semibold},

  bidsBanner: {
    backgroundColor: '#fef3c7',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.sm,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  bidsIcon: {marginRight: Spacing.md},
  bidsInfo: {flex: 1, minWidth: 120},
  bidsTitle: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#92400e', textTransform: 'uppercase', letterSpacing: 0.5},
  bidsValue: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: '#78350f'},
  bidsSub: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.regular, color: '#92400e'},
  bidsBtn: {
    backgroundColor: '#d97706',
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
  },
  bidsBtnText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.bold},

  section: {marginBottom: Spacing.lg},
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    ...Shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  settingRow: {flexDirection: 'row', alignItems: 'center', padding: Spacing.lg},
  settingRowBorder: {borderBottomWidth: 1, borderBottomColor: Colors.gray200},
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  settingContent: {flex: 1, minWidth: 0},
  settingLabel: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.medium, color: Colors.text},
  settingSub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 2},
  chevron: {fontFamily: Fonts.family, fontSize: 22, color: Colors.textMuted, marginLeft: Spacing.sm},

  logoutBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  logoutText: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.error},
});
