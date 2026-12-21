import React, {useState, useRef, useEffect, useMemo} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Animated,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {AuthStackParamList} from '../../navigation/AppNavigator';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  signInWithEmail,
  signInWithGoogle,
  completeWithRole,
  authErrorMessage,
  AuthResult,
} from '../../services/firebaseAuth';
import {askForRole} from '../../utils/askForRole';
import BrandLogo from '../../components/common/BrandLogo';
import ScreenHeader from '../../components/common/ScreenHeader';
import {WEB_BASE_URL} from '../../config/env';

type SignInNavProp = NativeStackNavigationProp<AuthStackParamList, 'SignIn'>;


export default function SignInScreen() {
  const {width, height} = useWindowDimensions();
  const styles = useMemo(() => makeStyles(width, height), [width, height]);
  const navigation = useNavigation<SignInNavProp>();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [errors, setErrors] = useState<{email?: string; password?: string}>({});

  // ── Animations ──────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;
  const orb1Anim = useRef(new Animated.Value(0)).current;
  const orb2Anim = useRef(new Animated.Value(0)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Entry animation sequence
    Animated.sequence([
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 60,
          friction: 8,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Floating orb animations
    Animated.loop(
      Animated.sequence([
        Animated.timing(orb1Anim, {toValue: 1, duration: 4000, useNativeDriver: true}),
        Animated.timing(orb1Anim, {toValue: 0, duration: 4000, useNativeDriver: true}),
      ]),
      // One float cycle, then rest: an endless loop kept the screen redrawing at
      // ~60 fps and never let it go idle.
      {iterations: 1},
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(orb2Anim, {toValue: 1, duration: 3000, useNativeDriver: true}),
        Animated.timing(orb2Anim, {toValue: 0, duration: 3000, useNativeDriver: true}),
      ]),
      // One float cycle, then rest: an endless loop kept the screen redrawing at
      // ~60 fps and never let it go idle.
      {iterations: 1},
    ).start();
  }, []);

  const orb1Y = orb1Anim.interpolate({inputRange: [0, 1], outputRange: [0, -20]});
  const orb2Y = orb2Anim.interpolate({inputRange: [0, 1], outputRange: [0, 20]});

  // ── Validation ───────────────────────────────────────────────
  const validate = () => {
    const newErrors: {email?: string; password?: string} = {};
    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = 'Enter a valid email';
    }
    if (!password) {
      newErrors.password = 'Password is required';
    } else if (password.length < 6) {
      newErrors.password = 'Minimum 6 characters';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ── Handlers ─────────────────────────────────────────────────
  const handlePressIn = () => {
    Animated.spring(btnScale, {toValue: 0.96, useNativeDriver: true}).start();
  };
  const handlePressOut = () => {
    Animated.spring(btnScale, {toValue: 1, useNativeDriver: true}).start();
  };

  /** Signed in → the navigator switches automatically via authStore. */
  const handleResult = async (result: AuthResult): Promise<void> => {
    if (result.status === 'needs_verification') {
      navigation.navigate('VerifyEmail', {email: result.email});
    } else if (result.status === 'needs_role') {
      const role = await askForRole();
      if (role) await handleResult(await completeWithRole(role));
    }
  };

  const handleSignIn = async () => {
    if (!validate()) return;

    setIsLoading(true);
    try {
      await handleResult(await signInWithEmail(email.trim().toLowerCase(), password));
    } catch (err: any) {
      Alert.alert('Sign In Failed', authErrorMessage(err, 'Invalid email or password. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      await handleResult(await signInWithGoogle());
    } catch (err: any) {
      console.warn('[Google Sign In] Error:', err?.code, err);
      Alert.alert('Google Sign In Failed', authErrorMessage(err, 'Could not sign in with Google. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.primary} />

      {/* ── Floating Background Orbs ── */}
      <Animated.View
        style={[styles.orb, styles.orb1, {transform: [{translateY: orb1Y}]}]}
      />
      <Animated.View
        style={[styles.orb, styles.orb2, {transform: [{translateY: orb2Y}]}]}
      />
      <View style={styles.orb3} />

      <ScreenHeader transparent />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.content}>

          {/* ── Logo & Header ── */}
          <Animated.View style={[styles.logoContainer, {transform: [{scale: logoScale}]}]}>
            <BrandLogo size={64} textSize={30} />
            <Text style={styles.brandTagline}>Where talent meets opportunity</Text>
          </Animated.View>

          {/* ── Form Card ── */}
          <Animated.View
            style={[
              styles.card,
              {
                opacity: fadeAnim,
                transform: [{translateY: slideAnim}],
              },
            ]}>

            <Text style={styles.welcomeText}>Welcome Back</Text>
            <Text style={styles.subText}>Sign in to continue your journey</Text>

            {/* Email Field */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Email Address</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'email' && styles.inputContainerFocused,
                  errors.email ? styles.inputContainerError : null,
                ]}>
                <Icon name="mail" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={val => {
                    setEmail(val);
                    if (errors.email) setErrors(prev => ({...prev, email: undefined}));
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
              {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
            </View>

            {/* Password Field */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Password</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'password' && styles.inputContainerFocused,
                  errors.password ? styles.inputContainerError : null,
                ]}>
                <Icon name="lock" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={val => {
                    setPassword(val);
                    if (errors.password) setErrors(prev => ({...prev, password: undefined}));
                  }}
                  placeholder="Enter your password"
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry={!showPassword}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={styles.eyeBtn}
                  hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                  <Icon name={showPassword ? 'eye-off' : 'eye'} size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {errors.password ? (
                <Text style={styles.errorText}>{errors.password}</Text>
              ) : null}
            </View>

            {/* Forgot Password */}
            <TouchableOpacity 
              style={styles.forgotBtn}
              onPress={() => navigation.navigate('ForgotPassword')}>
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* Sign In Button */}
            <Animated.View style={{transform: [{scale: btnScale}]}}>
              <TouchableOpacity
                style={[styles.signInBtn, isLoading && styles.signInBtnDisabled]}
                onPress={handleSignIn}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={0.85}
                disabled={isLoading}>
                {isLoading ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <Text style={styles.signInBtnText}>Sign In →</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            {/* Divider */}
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign In Button */}
            <TouchableOpacity
              style={[styles.googleBtn, isLoading && styles.googleBtnDisabled]}
              onPress={handleGoogleSignIn}
              activeOpacity={0.85}
              disabled={isLoading}>
              <View style={styles.googleIconContainer}>
                <Text style={styles.googleIconText}>G</Text>
              </View>
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </TouchableOpacity>

            {/* Sign Up Link */}
            <TouchableOpacity
              style={styles.signUpRow}
              onPress={() => navigation.popTo('SignUp')}>
              <Text style={styles.signUpPrompt}>Don't have an account? </Text>
              <Text style={styles.signUpLink}>Create one</Text>
            </TouchableOpacity>
          </Animated.View>

          <Text style={styles.footerText}>
            By signing in, you agree to our{' '}
            <Text
              style={styles.footerLink}
              onPress={() => Linking.openURL(`${WEB_BASE_URL}/terms-and-conditions`).catch(() => {})}>
              Terms
            </Text>{' '}
            &{' '}
            <Text
              style={styles.footerLink}
              onPress={() => Linking.openURL(`${WEB_BASE_URL}/privacy-policy`).catch(() => {})}>
              Privacy Policy
            </Text>
          </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Built per window size so rotation / split-screen / tablets resize correctly. */
const makeStyles = (width: number, height: number) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary,
  },
  flex: {flex: 1},
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing['3xl'],
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },

  // ── Orbs ──
  orb: {
    position: 'absolute',
    borderRadius: BorderRadius.full,
    opacity: 0.08,
  },
  orb1: {
    width: width * 0.7,
    height: width * 0.7,
    backgroundColor: Colors.accent,
    top: -width * 0.2,
    right: -width * 0.2,
  },
  orb2: {
    width: width * 0.5,
    height: width * 0.5,
    backgroundColor: Colors.accentLight,
    bottom: height * 0.05,
    left: -width * 0.15,
  },
  orb3: {
    position: 'absolute',
    width: width * 0.3,
    height: width * 0.3,
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.full,
    top: height * 0.4,
    right: -width * 0.05,
    opacity: 0.2,
  },


  // ── Logo ──
  logoContainer: {
    alignItems: 'center',
    marginBottom: Spacing['2xl'],
    marginTop: Spacing.lg,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
    marginBottom: Spacing.md,
  },
  logoText: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.extrabold,
    color: Colors.white,
    letterSpacing: 2,
  },
  brandName: {
    fontFamily: Fonts.family,
    fontSize: Typography['3xl'],
    fontWeight: Typography.extrabold,
    color: Colors.text,
    letterSpacing: 1,
  },
  brandTagline: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    letterSpacing: 0.5,
  },

  // ── Card ──
  card: {
    backgroundColor: Colors.cardBg,
    borderRadius: BorderRadius['2xl'],
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    ...Shadows.lg,
  },
  welcomeText: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  subText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
  },

  // ── Form Fields ──
  fieldWrapper: {
    marginBottom: Spacing.md,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    paddingHorizontal: Spacing.md,
    height: 52,
  },
  inputContainerFocused: {
    borderColor: Colors.accent,
    backgroundColor: 'rgba(255, 107, 53, 0.06)',
  },
  inputContainerError: {
    borderColor: Colors.error,
  },
  inputIcon: {marginRight: Spacing.sm},
  input: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
    paddingVertical: 0,
  },
  eyeBtn: {minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  errorText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: 4,
    marginLeft: Spacing.xs,
  },

  // ── Forgot ──
  forgotBtn: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  forgotText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.accent,
    fontWeight: Typography.medium,
  },

  // ── Sign In Button ──
  signInBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
  },
  signInBtnDisabled: {
    opacity: 0.7,
  },
  signInBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.white,
    letterSpacing: 0.5,
  },

  // ── Divider ──
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.inputBorder,
  },
  dividerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginHorizontal: Spacing.md,
    flexShrink: 1,
  },

  // ── Google Sign In Button ──
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.lg,
    height: 52,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  googleBtnDisabled: {
    opacity: 0.7,
  },
  googleIconContainer: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  googleIconText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
    fontSize: 16,
  },
  googleBtnText: {
    color: Colors.text,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
    fontSize: Typography.base,
  },

  // ── Sign Up ──
  signUpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 44,
  },
  signUpPrompt: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.textSecondary,
  },
  signUpLink: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },

  // ── Footer ──
  footerText: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    marginTop: Spacing.xl,
    lineHeight: 18,
  },
  footerLink: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.medium,
  },
});
