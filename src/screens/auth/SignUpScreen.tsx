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
  signUpWithEmail,
  signInWithGoogle,
  completeWithRole,
  authErrorMessage,
  AuthResult,
} from '../../services/firebaseAuth';
import BrandLogo from '../../components/common/BrandLogo';
import ScreenHeader from '../../components/common/ScreenHeader';
import {WEB_BASE_URL} from '../../config/env';
import {isStrongPassword, WEAK_PASSWORD_MESSAGE} from '../../utils/validation';

type SignUpNavProp = NativeStackNavigationProp<AuthStackParamList, 'SignUp'>;


type UserRole = 'freelancer' | 'client';

export default function SignUpScreen() {
  const {width, height} = useWindowDimensions();
  const styles = useMemo(() => makeStyles(width, height), [width, height]);
  const navigation = useNavigation<SignUpNavProp>();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('freelancer');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ── Animations ──────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(60)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;
  const orb1Anim = useRef(new Animated.Value(0)).current;
  const orb2Anim = useRef(new Animated.Value(0)).current;
  const roleSlide = useRef(new Animated.Value(role === 'freelancer' ? 0 : 1)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logoScale, {toValue: 1, duration: 500, useNativeDriver: true}),
      Animated.parallel([
        Animated.timing(fadeAnim, {toValue: 1, duration: 500, useNativeDriver: true}),
        Animated.spring(slideAnim, {toValue: 0, tension: 60, friction: 8, useNativeDriver: true}),
      ]),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(orb1Anim, {toValue: 1, duration: 5000, useNativeDriver: true}),
        Animated.timing(orb1Anim, {toValue: 0, duration: 5000, useNativeDriver: true}),
      ]),
      // One float cycle, then rest: an endless loop kept the screen redrawing at
      // ~60 fps and never let it go idle.
      {iterations: 1},
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(orb2Anim, {toValue: 1, duration: 3500, useNativeDriver: true}),
        Animated.timing(orb2Anim, {toValue: 0, duration: 3500, useNativeDriver: true}),
      ]),
      // One float cycle, then rest: an endless loop kept the screen redrawing at
      // ~60 fps and never let it go idle.
      {iterations: 1},
    ).start();
  }, []);

  const orb1Y = orb1Anim.interpolate({inputRange: [0, 1], outputRange: [0, -25]});
  const orb2Y = orb2Anim.interpolate({inputRange: [0, 1], outputRange: [0, 18]});

  const handleRoleSelect = (selected: UserRole) => {
    setRole(selected);
    Animated.spring(roleSlide, {
      toValue: selected === 'freelancer' ? 0 : 1,
      tension: 80,
      friction: 10,
      useNativeDriver: false,
    }).start();
  };

  // ── Validation ───────────────────────────────────────────────
  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      newErrors.name = 'Full name must be at least 2 characters';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = 'Enter a valid email address';
    }
    // Website rule. Sign-in does not check this, so older shorter passwords still work.
    if (!password || !isStrongPassword(password)) {
      newErrors.password = WEAK_PASSWORD_MESSAGE;
    }
    if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handlePressIn = () =>
    Animated.spring(btnScale, {toValue: 0.96, useNativeDriver: true}).start();
  const handlePressOut = () =>
    Animated.spring(btnScale, {toValue: 1, useNativeDriver: true}).start();

  /** Signed in → the navigator switches automatically via authStore. */
  const handleResult = async (result: AuthResult): Promise<void> => {
    if (result.status === 'needs_verification') {
      navigation.navigate('VerifyEmail', {email: result.email});
    } else if (result.status === 'needs_role') {
      // The role picker on this screen is the answer.
      await handleResult(await completeWithRole(role));
    }
  };

  const handleSignUp = async () => {
    if (!validate()) return;

    setIsLoading(true);
    try {
      await handleResult(
        await signUpWithEmail({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      );
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        Alert.alert(
          'Email Already in Use',
          'An account with this email already exists. Please sign in instead.',
          [
            {text: 'Sign In', onPress: () => navigation.popTo('SignIn')},
            {text: 'Cancel', style: 'cancel'},
          ],
        );
      } else {
        Alert.alert('Sign Up Failed', authErrorMessage(err, 'Could not create account. Please try again.'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setIsLoading(true);
    try {
      // New Google accounts are created with the role picked above.
      await handleResult(await signInWithGoogle(role));
    } catch (err: any) {
      console.warn('[Google Sign Up] Error:', err?.code, err);
      Alert.alert('Google Sign Up Failed', authErrorMessage(err, 'Could not sign up with Google. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  // ── Role toggle slider interpolation ────────────────────────
  const sliderLeft = roleSlide.interpolate({inputRange: [0, 1], outputRange: ['2%', '50%']});

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.primary} />

      {/* ── Floating Orbs ── */}
      <Animated.View style={[styles.orb, styles.orb1, {transform: [{translateY: orb1Y}]}]} />
      <Animated.View style={[styles.orb, styles.orb2, {transform: [{translateY: orb2Y}]}]} />

      <ScreenHeader transparent />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.content}>

          {/* ── Logo ── */}
          <Animated.View style={[styles.logoContainer, {transform: [{scale: logoScale}]}]}>
            <BrandLogo size={64} textSize={30} />
            <Text style={styles.brandName}>Join VertoWork</Text>
            <Text style={styles.brandTagline}>Start your journey today</Text>
          </Animated.View>

          {/* ── Form Card ── */}
          <Animated.View
            style={[
              styles.card,
              {opacity: fadeAnim, transform: [{translateY: slideAnim}]},
            ]}>
            <Text style={styles.welcomeText}>Create Account</Text>
            <Text style={styles.subText}>Fill in your details to get started</Text>

            {/* ── Role Selector ── */}
            <View style={styles.roleContainer}>
              <Animated.View style={[styles.roleSlider, {left: sliderLeft}]} />
              <TouchableOpacity
                style={styles.roleOption}
                onPress={() => handleRoleSelect('freelancer')}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.roleText,
                    role === 'freelancer' && styles.roleTextActive,
                  ]}>
                  <Icon name="user" size={15} />  Freelancer
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.roleOption}
                onPress={() => handleRoleSelect('client')}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.roleText,
                    role === 'client' && styles.roleTextActive,
                  ]}>
                  <Icon name="briefcase" size={15} />  Client
                </Text>
              </TouchableOpacity>
            </View>

            {/* Full Name */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Full Name</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'name' && styles.inputContainerFocused,
                  errors.name && styles.inputContainerError,
                ]}>
                <Icon name="user" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={val => {
                    setName(val);
                    if (errors.name) setErrors(p => ({...p, name: ''}));
                  }}
                  placeholder="Your full name"
                  placeholderTextColor={Colors.gray400}
                  autoCapitalize="words"
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
              {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}
            </View>

            {/* Email */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Email Address</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'email' && styles.inputContainerFocused,
                  errors.email && styles.inputContainerError,
                ]}>
                <Icon name="mail" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={val => {
                    setEmail(val);
                    if (errors.email) setErrors(p => ({...p, email: ''}));
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.gray400}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
              {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
            </View>

            {/* Password */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Password</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'password' && styles.inputContainerFocused,
                  errors.password && styles.inputContainerError,
                ]}>
                <Icon name="lock" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={val => {
                    setPassword(val);
                    if (errors.password) setErrors(p => ({...p, password: ''}));
                  }}
                  placeholder="At least 8 characters"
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
              {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
            </View>

            {/* Confirm Password */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Confirm Password</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'confirmPassword' && styles.inputContainerFocused,
                  errors.confirmPassword && styles.inputContainerError,
                ]}>
                <Icon name="lock" size={18} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={confirmPassword}
                  onChangeText={val => {
                    setConfirmPassword(val);
                    if (errors.confirmPassword) setErrors(p => ({...p, confirmPassword: ''}));
                  }}
                  placeholder="Re-enter your password"
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry={!showConfirm}
                  onFocus={() => setFocusedField('confirmPassword')}
                  onBlur={() => setFocusedField(null)}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirm(!showConfirm)}
                  accessibilityRole="button"
                  accessibilityLabel={showConfirm ? 'Hide password' : 'Show password'}
                  style={styles.eyeBtn}
                  hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                  <Icon name={showConfirm ? 'eye-off' : 'eye'} size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {errors.confirmPassword ? (
                <Text style={styles.errorText}>{errors.confirmPassword}</Text>
              ) : null}
            </View>

            {/* Sign Up Button */}
            <Animated.View style={{transform: [{scale: btnScale}], marginTop: Spacing.sm}}>
              <TouchableOpacity
                style={[styles.signUpBtn, isLoading && styles.signUpBtnDisabled]}
                onPress={handleSignUp}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={0.85}
                disabled={isLoading}>
                {isLoading ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <Text style={styles.signUpBtnText}>Create Account →</Text>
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
              onPress={handleGoogleSignUp}
              activeOpacity={0.85}
              disabled={isLoading}>
              <View style={styles.googleIconContainer}>
                <Text style={styles.googleIconText}>G</Text>
              </View>
              <Text style={styles.googleBtnText}>Sign Up with Google</Text>
            </TouchableOpacity>

            {/* Sign In Link */}
            <TouchableOpacity
              style={styles.signInRow}
              onPress={() => navigation.popTo('SignIn')}>
              <Text style={styles.signInPrompt}>Already have an account? </Text>
              <Text style={styles.signInLink}>Sign In</Text>
            </TouchableOpacity>
          </Animated.View>

          <Text style={styles.footerText}>
            By creating an account, you agree to our{' '}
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

  orb: {
    position: 'absolute',
    borderRadius: BorderRadius.full,
    opacity: 0.08,
  },
  orb1: {
    width: width * 0.65,
    height: width * 0.65,
    backgroundColor: Colors.accent,
    top: -width * 0.15,
    left: -width * 0.2,
  },
  orb2: {
    width: width * 0.5,
    height: width * 0.5,
    backgroundColor: Colors.accentDark,
    bottom: height * 0.05,
    right: -width * 0.15,
  },


  logoContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
    marginTop: Spacing.md,
  },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
    marginBottom: Spacing.sm,
  },
  logoText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.extrabold,
    color: Colors.white,
    letterSpacing: 2,
  },
  brandName: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.extrabold,
    color: Colors.text,
    letterSpacing: 1,
  },
  brandTagline: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 4,
  },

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
    marginBottom: 4,
  },
  subText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },

  // Role Selector
  roleContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.lg,
    padding: 4,
    marginBottom: Spacing.lg,
    position: 'relative',
    overflow: 'hidden',
    height: 48,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
  },
  roleSlider: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: '48%',
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.md,
    // iOS shadow only: Android draws a view with `elevation` above its siblings
    // whatever their zIndex, which hid the selected tab's label.
    shadowColor: Shadows.sm.shadowColor,
    shadowOffset: Shadows.sm.shadowOffset,
    shadowOpacity: Shadows.sm.shadowOpacity,
    shadowRadius: Shadows.sm.shadowRadius,
  },
  roleOption: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  roleText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  roleTextActive: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
  },

  fieldWrapper: {marginBottom: Spacing.md},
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
  inputContainerError: {borderColor: Colors.error},
  inputIcon: {marginRight: Spacing.sm},
  input: {flex: 1, fontFamily: Fonts.family, fontSize: Typography.base, color: Colors.text, paddingVertical: 0},
  eyeBtn: {minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  errorText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: 4,
    marginLeft: Spacing.xs,
  },

  signUpBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
  },
  signUpBtnDisabled: {opacity: 0.7},
  signUpBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.white,
    letterSpacing: 0.5,
  },

  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  dividerLine: {flex: 1, height: 1, backgroundColor: Colors.inputBorder},
  dividerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginHorizontal: Spacing.md,
    flexShrink: 1,
  },

  // ── Google Sign In/Up Button ──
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

  signInRow: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', minHeight: 44},
  signInPrompt: {fontFamily: Fonts.family, fontSize: Typography.base, color: Colors.textSecondary},
  signInLink: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },

  footerText: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    marginTop: Spacing.xl,
    lineHeight: 18,
  },
  footerLink: {color: Colors.accent, fontFamily: Fonts.family, fontWeight: Typography.medium},
});
