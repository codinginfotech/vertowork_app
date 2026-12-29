import React, {useEffect} from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {NavigationContainer} from '@react-navigation/native';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';

import {navigationRef} from './navigationRef';
export {navigationRef};

import {useAuthStore} from '../store/authStore';
import {Fonts, Colors} from '../theme';
import BrandLogo from '../components/common/BrandLogo';

// Auth Screens
import WelcomeScreen from '../screens/auth/WelcomeScreen';
import SignInScreen from '../screens/auth/SignInScreen';
import SignUpScreen from '../screens/auth/SignUpScreen';
import VerifyEmailScreen from '../screens/auth/VerifyEmailScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';

// ── Route Param Types ────────────────────────────────────────
export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUp: undefined;
  /** After email sign-up: waits for the Firebase verification link. */
  VerifyEmail: {email: string};
  ForgotPassword: undefined;
};

export type MainStackParamList = {
  FreelancerHome: undefined;
  ClientHome: undefined;
  AdminHome: undefined;
  FreelancerProfile: undefined;
  FreelancerPlans: undefined;
  FreelancerMembership: undefined;
  /** Settings → Account & Privacy (both roles). */
  DeleteAccount: undefined;
  PaymentCenter: {initialTab?: 'overview' | 'transactions' | 'wallet' | 'withdraw'} | undefined;
  FreelancerSettings: undefined;
  FreelancerSearch: {jobId?: string} | undefined;
  Notifications: undefined;
  ChatDetail: {
    chatId: string;
    otherUserId: string;
    otherUserName: string;
    jobId?: string;
    conversation?: any;
  };
  DisputeDetail: { disputeId: string };
  ClientFindTalent: undefined;
  ClientFreelancerProfile: { userId: string };
  PostJob: { draftId?: string } | undefined;
  ClientPayment: {
    /** Full job payload — the payment endpoint CREATES the job from this. */
    jobPayload: any;
    budget: number;
    paymentOption: 'pay_now' | 'pay_later' | 'pay_wallet';
    /** Draft to clean up once the job is actually created. */
    draftId?: string;
  };
  ClientWallet: undefined;
  ClientJobDetail: {
    jobId: string;
    jobTitle: string;
    budget?: number;
    currency?: string;
    status?: string;
    proposalCount?: number;
  };
  ClientSettings: undefined;
  Skillz: {category?: string} | undefined;
  SkillzDetail: {id: string};
  MySkillz: undefined;
  /** No id = post a new Skillz; id = edit that one. */
  SkillzForm: {id?: string} | undefined;
  /** Account switch: a new client account (business page). */
  CreateBusinessPage: undefined;
  /** Job invitations from clients (website: freelancer dashboard → Invitations). */
  FreelancerInvitations: undefined;
  /** Freelancer sign-ups only, one agency each. */
  CreateAgency: undefined;
  /** An agency's public profile (website: /agency/:slug). */
  AgencyProfile: {slug: string};
};

// Re-export for use in screens
export type {NativeStackNavigationProp};

import ClientNavigator from './ClientNavigator';
import FreelancerNavigator from './FreelancerNavigator';
import FreelancerProfileScreen from '../screens/freelancer/FreelancerProfileScreen';
import FreelancerPlansScreen from '../screens/freelancer/FreelancerPlansScreen';
import FreelancerMembershipScreen from '../screens/freelancer/FreelancerMembershipScreen';
import DeleteAccountScreen from '../screens/account/DeleteAccountScreen';
import PaymentCenterScreen from '../screens/freelancer/PaymentCenterScreen';
import FreelancerSettingsScreen from '../screens/freelancer/FreelancerSettingsScreen';
import FreelancerSearchScreen from '../screens/freelancer/FreelancerSearchScreen';
import NotificationsScreen from '../screens/freelancer/NotificationsScreen';
import DisputeDetailScreen from '../screens/chat/DisputeDetailScreen';
import ChatDetailScreen from '../screens/chat/ChatDetailScreen';

// Admin accounts have no app screens (the website has the admin panel), so
// give them a way out instead of a dead end.
const AdminHomeScreen = () => (
  <View style={styles.placeholder}>
    <BrandLogo />
    <Text style={styles.placeholderText}>
      Admin accounts are managed on the website.
    </Text>
    <TouchableOpacity
      style={styles.adminSignOut}
      onPress={() => useAuthStore.getState().clearAuth()}>
      <Text style={styles.adminSignOutText}>Sign Out</Text>
    </TouchableOpacity>
  </View>
);

// New Client Screens
import ClientFindTalentScreen from '../screens/client/ClientFindTalentScreen';
import ClientFreelancerProfileScreen from '../screens/client/ClientFreelancerProfileScreen';
import PostJobScreen from '../screens/client/PostJobScreen';
import ClientPaymentScreen from '../screens/client/ClientPaymentScreen';
import ClientWalletScreen from '../screens/client/ClientWalletScreen';
import ClientJobDetailScreen from '../screens/client/ClientJobDetailScreen';
import ClientSettingsScreen from '../screens/client/ClientSettingsScreen';

// Skillz (service marketplace)
import SkillzBrowseScreen from '../screens/skillz/SkillzBrowseScreen';
import SkillzDetailScreen from '../screens/skillz/SkillzDetailScreen';
import MySkillzScreen from '../screens/skillz/MySkillzScreen';
import SkillzFormScreen from '../screens/skillz/SkillzFormScreen';

// Accounts: client accounts and agencies
import CreateBusinessPageScreen from '../screens/account/CreateBusinessPageScreen';
import FreelancerInvitationsScreen from '../screens/freelancer/FreelancerInvitationsScreen';
import CreateAgencyScreen from '../screens/account/CreateAgencyScreen';
import AgencyProfileScreen from '../screens/account/AgencyProfileScreen';


// ── Stack Navigators ─────────────────────────────────────────
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainStack = createNativeStackNavigator<MainStackParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator
      initialRouteName="Welcome"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: {backgroundColor: Colors.primary},
      }}>
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="SignIn" component={SignInScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
      <AuthStack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function MainNavigator() {
  const {user} = useAuthStore();

  // Determine initial route based on role
  const initialRoute: keyof MainStackParamList =
    user?.role === 'client'
      ? 'ClientHome'
      : user?.role === 'admin'
      ? 'AdminHome'
      : 'FreelancerHome';

  return (
    <MainStack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: {backgroundColor: Colors.primary},
      }}>
      <MainStack.Screen name="FreelancerHome" component={FreelancerNavigator} />
      <MainStack.Screen name="ClientHome" component={ClientNavigator} />
      <MainStack.Screen name="AdminHome" component={AdminHomeScreen} />
      <MainStack.Screen name="FreelancerProfile" component={FreelancerProfileScreen} />
      <MainStack.Screen name="FreelancerPlans" component={FreelancerPlansScreen} />
      <MainStack.Screen name="FreelancerMembership" component={FreelancerMembershipScreen} />
      <MainStack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
      <MainStack.Screen name="PaymentCenter" component={PaymentCenterScreen} />
      <MainStack.Screen name="FreelancerSettings" component={FreelancerSettingsScreen} />
      <MainStack.Screen name="FreelancerSearch" component={FreelancerSearchScreen} />
      <MainStack.Screen name="Notifications" component={NotificationsScreen} />
      <MainStack.Screen
        name="ChatDetail"
        component={ChatDetailScreen}
        options={{ animation: 'slide_from_right' }}
      />
      <MainStack.Screen name="DisputeDetail" component={DisputeDetailScreen} options={{ animation: 'slide_from_right' }} />
      <MainStack.Screen name="ClientFindTalent" component={ClientFindTalentScreen} />
      <MainStack.Screen name="ClientFreelancerProfile" component={ClientFreelancerProfileScreen} />
      <MainStack.Screen name="PostJob" component={PostJobScreen} />
      <MainStack.Screen name="ClientPayment" component={ClientPaymentScreen} />
      <MainStack.Screen name="ClientWallet" component={ClientWalletScreen} />
      <MainStack.Screen name="ClientJobDetail" component={ClientJobDetailScreen} />
      <MainStack.Screen name="ClientSettings" component={ClientSettingsScreen} />
      <MainStack.Screen name="Skillz" component={SkillzBrowseScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="SkillzDetail" component={SkillzDetailScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="MySkillz" component={MySkillzScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="SkillzForm" component={SkillzFormScreen} options={{animation: 'slide_from_bottom'}} />
      <MainStack.Screen name="CreateBusinessPage" component={CreateBusinessPageScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="FreelancerInvitations" component={FreelancerInvitationsScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="CreateAgency" component={CreateAgencyScreen} options={{animation: 'slide_from_right'}} />
      <MainStack.Screen name="AgencyProfile" component={AgencyProfileScreen} options={{animation: 'slide_from_right'}} />
    </MainStack.Navigator>
  );
}

// ── Root Navigator ───────────────────────────────────────────
function RootNavigator() {
  const {isAuthenticated, isHydrated, hydrateFromStorage} = useAuthStore();

  useEffect(() => {
    console.log('[RootNavigator] Mount, starting hydration...');
    hydrateFromStorage().then(() => {
      console.log('[RootNavigator] Hydration promise resolved');
    }).catch(err => {
      console.error('[RootNavigator] Hydration promise rejected:', err);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  console.log('[RootNavigator] Render - isHydrated:', isHydrated, 'isAuthenticated:', isAuthenticated);

  if (!isHydrated) {
    return (
      <View style={styles.splash}>
        {/* Branded splash — no spinner */}
        <BrandLogo size={56} textSize={30} />
      </View>
    );
  }

  return isAuthenticated ? <MainNavigator /> : <AuthNavigator />;
}

// ── App Navigator ────────────────────────────────────────────
export default function AppNavigator() {
  return (
    <NavigationContainer ref={navigationRef}>
      <RootNavigator />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    flex: 1,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    marginTop: 16,
    fontFamily: Fonts.family,
    fontSize: 16,
    color: Colors.textSecondary,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  adminSignOut: {
    marginTop: 24,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.accentNavy,
  },
  adminSignOutText: {
    fontFamily: Fonts.family,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.white,
  },
});
