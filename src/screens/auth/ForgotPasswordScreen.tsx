import React, {useState, useRef, useEffect} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {AuthStackParamList} from '../../navigation/AppNavigator';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {sendPasswordReset, authErrorMessage} from '../../services/firebaseAuth';

type ForgotPasswordNavProp = NativeStackNavigationProp<AuthStackParamList, 'ForgotPassword'>;

const {width, height} = Dimensions.get('window');

export default function ForgotPasswordScreen() {
  const navigation = useNavigation<ForgotPasswordNavProp>();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  // ── Animations ──────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;
  const orbAnim = useRef(new Animated.Value(0)).current;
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
        Animated.timing(orbAnim, {toValue: 1, duration: 4000, useNativeDriver: true}),
        Animated.timing(orbAnim, {toValue: 0, duration: 4000, useNativeDriver: true}),
      ]),
    ).start();
  }, []);

  const orbY = orbAnim.interpolate({inputRange: [0, 1], outputRange: [0, -20]});

  const handlePressIn = () =>
    Animated.spring(btnScale, {toValue: 0.96, useNativeDriver: true}).start();
  const handlePressOut = () =>
    Animated.spring(btnScale, {toValue: 1, useNativeDriver: true}).start();

  const handleSendCode = async () => {
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setError('Email is required');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address');
      return;
    }

    setError(undefined);
    setIsLoading(true);

    try {
      // Firebase emails a secure link; the new password is set on its page.
      await sendPasswordReset(email.trim().toLowerCase());
      Alert.alert(
        '✅ Check Your Email',
        'If an account exists for this email, we have sent a link to reset your password. Open it, choose a new password, then sign in.',
        [{text: 'Back to Sign In', onPress: () => navigation.navigate('SignIn')}],
      );
    } catch (err: any) {
      console.warn('[ForgotPassword] Error:', err);
      Alert.alert('Request Failed', authErrorMessage(err, 'Could not send the reset email. Please try again.'), [
        {text: 'OK'},
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.primary} />

      {/* Animated Orbs */}
      <Animated.View style={[styles.orb, styles.orb1, {transform: [{translateY: orbY}]}]} />
      <View style={styles.orb2} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>

          {/* Back Button */}
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}>
            <Text style={styles.backIcon}>←</Text>
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          {/* Icon Header */}
          <Animated.View style={[styles.logoContainer, {transform: [{scale: logoScale}]}]}>
            <View style={styles.logoCircle}>
              <Text style={styles.keyIcon}>🔑</Text>
            </View>
          </Animated.View>

          {/* Main Card */}
          <Animated.View
            style={[
              styles.card,
              {opacity: fadeAnim, transform: [{translateY: slideAnim}]},
            ]}>

            <Text style={styles.title}>Forgot Password?</Text>
            <Text style={styles.subtitle}>
              Enter your account email and we'll send you a link to choose a new password.
            </Text>

            {/* Email Field */}
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Email Address</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'email' && styles.inputContainerFocused,
                  error ? styles.inputContainerError : null,
                ]}>
                <Text style={styles.inputIcon}>✉</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={val => {
                    setEmail(val);
                    if (error) setError(undefined);
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  editable={!isLoading}
                />
              </View>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </View>

            {/* Submit Button */}
            <Animated.View style={{transform: [{scale: btnScale}]}}>
              <TouchableOpacity
                style={[styles.sendBtn, isLoading && styles.sendBtnDisabled]}
                onPress={handleSendCode}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={0.85}
                disabled={isLoading}>
                {isLoading ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <Text style={styles.sendBtnText}>Send Reset Link →</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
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
    minHeight: height,
  },
  orb: {
    position: 'absolute',
    borderRadius: BorderRadius.full,
    opacity: 0.08,
  },
  orb1: {
    width: width * 0.7,
    height: width * 0.7,
    backgroundColor: Colors.accent,
    top: -width * 0.1,
    right: -width * 0.2,
  },
  orb2: {
    position: 'absolute',
    width: width * 0.4,
    height: width * 0.4,
    backgroundColor: Colors.accentDark,
    borderRadius: BorderRadius.full,
    bottom: height * 0.08,
    left: -width * 0.1,
    opacity: 0.06,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: Spacing['2xl'],
    marginBottom: Spacing.xl,
    paddingVertical: Spacing.xs,
    paddingRight: Spacing.md,
  },
  backIcon: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    color: Colors.text,
    marginRight: Spacing.xs,
  },
  backText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
  },
  keyIcon: {
    fontFamily: Fonts.family,
    fontSize: 36,
  },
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
    lineHeight: 22,
  },
  fieldWrapper: {
    marginBottom: Spacing.xl,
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
  inputIcon: {
    fontFamily: Fonts.family,
    fontSize: 16,
    marginRight: Spacing.sm,
    color: Colors.textSecondary,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
    paddingVertical: 0,
  },
  errorText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: 4,
    marginLeft: Spacing.xs,
  },
  sendBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    height: 54,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.accent,
    marginBottom: Spacing.lg,
  },
  sendBtnDisabled: {
    backgroundColor: Colors.gray300,
    shadowOpacity: 0,
    elevation: 0,
  },
  sendBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.white,
    letterSpacing: 0.5,
  },
});
