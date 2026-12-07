/**
 * VertoWork Mobile — "Check your inbox" after email sign-up (replaces the old
 * 6-digit OTP screen). Firebase emails a verification link; once it's opened,
 * "I've verified" exchanges the Firebase token for the VertoWork session.
 */
import React, {useEffect, useRef, useState, useMemo} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Animated,
  useWindowDimensions,
  ScrollView,
  ActivityIndicator,
  Alert,
  AppState,
} from 'react-native';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {AuthStackParamList} from '../../navigation/AppNavigator';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  continueAfterVerification,
  resendVerificationEmail,
  completeWithRole,
  firebaseSignOut,
  authErrorMessage,
} from '../../services/firebaseAuth';
import {askForRole} from '../../utils/askForRole';
import ScreenHeader from '../../components/common/ScreenHeader';

type Nav = NativeStackNavigationProp<AuthStackParamList, 'VerifyEmail'>;
type Route = RouteProp<AuthStackParamList, 'VerifyEmail'>;

const RESEND_SECONDS = 60;

export default function VerifyEmailScreen() {
  const {width, height} = useWindowDimensions();
  const styles = useMemo(() => makeStyles(width, height), [width, height]);
  const navigation = useNavigation<Nav>();
  const {email} = useRoute<Route>().params;

  const [isChecking, setIsChecking] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [notVerified, setNotVerified] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const iconScale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(iconScale, {toValue: 1, duration: 500, useNativeDriver: true}),
      Animated.parallel([
        Animated.timing(fadeAnim, {toValue: 1, duration: 500, useNativeDriver: true}),
        Animated.spring(slideAnim, {toValue: 0, tension: 60, friction: 8, useNativeDriver: true}),
      ]),
    ]).start();
  }, [fadeAnim, slideAnim, iconScale]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  // A ref, not state: the AppState listener keeps the first render's `check`.
  const checkingRef = useRef(false);
  const check = async (silent = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setIsChecking(true);
    try {
      let result = await continueAfterVerification();
      if (result.status === 'not_verified') {
        if (!silent) setNotVerified(true);
        return;
      }
      if (result.status === 'needs_role') {
        const role = await askForRole();
        if (!role) return;
        result = await completeWithRole(role);
      }
      // signed_in: authStore flips the navigator to the app.
    } catch (err: any) {
      if (!silent) Alert.alert('Could Not Continue', authErrorMessage(err));
    } finally {
      checkingRef.current = false;
      setIsChecking(false);
    }
  };

  // Coming back from the mail app — check automatically.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') check(true);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResend = async () => {
    setIsResending(true);
    try {
      await resendVerificationEmail();
      setCountdown(RESEND_SECONDS);
      Alert.alert('✅ Email Sent', `A new verification link has been sent to ${email}.`);
    } catch (err: any) {
      Alert.alert('Failed to Resend', authErrorMessage(err, 'Please try again later.'));
    } finally {
      setIsResending(false);
    }
  };

  const useDifferentAccount = async () => {
    await firebaseSignOut();
    navigation.popTo('SignIn');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.primary} />
      <View style={[styles.orb, styles.orb1]} />
      <View style={[styles.orb, styles.orb2]} />

      <ScreenHeader transparent />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>

        <Animated.View style={[styles.iconContainer, {transform: [{scale: iconScale}]}]}>
          <View style={styles.iconCircle}>
            <Text style={styles.icon}>✉</Text>
          </View>
        </Animated.View>

        <Animated.View style={[styles.card, {opacity: fadeAnim, transform: [{translateY: slideAnim}]}]}>
          <Text style={styles.title}>Verify Your Email</Text>
          <Text style={styles.subtitle}>
            We sent a verification link to{'\n'}
            <Text style={styles.email}>{email}</Text>
            {'\n'}Open it, then come back here.
          </Text>

          {notVerified && (
            <Text style={styles.warning}>
              Not verified yet — tap the link in the email first (check spam too).
            </Text>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, isChecking && styles.primaryBtnDisabled]}
            onPress={() => check()}
            disabled={isChecking}
            activeOpacity={0.85}>
            {isChecking ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>I've Verified — Continue →</Text>
            )}
          </TouchableOpacity>

          <View style={styles.resendRow}>
            {countdown > 0 ? (
              <Text style={styles.resendMuted}>Resend link in {countdown}s</Text>
            ) : (
              <TouchableOpacity onPress={handleResend} disabled={isResending} style={styles.resendBtn}>
                <Text style={styles.resendLink}>{isResending ? 'Sending…' : 'Resend Link'}</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity onPress={useDifferentAccount} style={styles.altRow}>
            <Text style={styles.altText}>Use a different account</Text>
          </TouchableOpacity>
        </Animated.View>
        </View>
      </ScrollView>
    </View>
  );
}

/** Built per window size so rotation / split-screen / tablets resize correctly. */
const makeStyles = (width: number, height: number) =>
  StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primary},
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing['3xl'],
    justifyContent: 'center',
  },
  content: {width: '100%', maxWidth: 640, alignSelf: 'center'},
  orb: {position: 'absolute', borderRadius: BorderRadius.full},
  orb1: {
    width: width * 0.7,
    height: width * 0.7,
    backgroundColor: Colors.accent,
    top: -width * 0.1,
    right: -width * 0.2,
    opacity: 0.08,
  },
  orb2: {
    width: width * 0.4,
    height: width * 0.4,
    backgroundColor: Colors.accentDark,
    bottom: height * 0.08,
    left: -width * 0.1,
    opacity: 0.06,
  },
  iconContainer: {alignItems: 'center', marginTop: Spacing.md, marginBottom: Spacing.xl},
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
  },
  icon: {fontFamily: Fonts.family, fontSize: 34, color: Colors.white},
  card: {
    backgroundColor: Colors.cardBg,
    borderRadius: BorderRadius['2xl'],
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    ...Shadows.lg,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.xl,
    lineHeight: 23,
  },
  email: {fontFamily: Fonts.family, fontWeight: Typography.bold, color: Colors.text},
  warning: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    textAlign: 'center',
  },
  primaryBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    minHeight: 54,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
  },
  primaryBtnDisabled: {backgroundColor: Colors.gray300, shadowOpacity: 0, elevation: 0},
  primaryBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.white,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  resendRow: {alignItems: 'center', justifyContent: 'center', marginTop: Spacing.md, minHeight: 44},
  resendBtn: {minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.md},
  resendMuted: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textMuted},
  resendLink: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.accent},
  altRow: {alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: Spacing.xs},
  altText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});
