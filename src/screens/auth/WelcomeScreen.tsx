import React, {useEffect, useRef} from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Animated,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {AuthStackParamList} from '../../navigation/AppNavigator';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import BrandLogo from '../../components/common/BrandLogo';

type WelcomeNavProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;


export default function WelcomeScreen() {
  const navigation = useNavigation<WelcomeNavProp>();

  // ── Animations ──────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const logoScale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim, logoScale]);

  const features = [
    {
      icon: '🧠',
      title: 'AI-Powered Matching',
      desc: 'Connect with the perfect talent or project based on smart compatibility scoring.',
    },
    {
      icon: '🛡️',
      title: 'Secure Escrow Payments',
      desc: 'Your funds are held securely and released only when milestones are completed.',
    },
    {
      icon: '🎖️',
      title: 'Verified Skills',
      desc: 'Expert assessments and client ratings build authentic trust inside the community.',
    },
    {
      icon: '💬',
      title: 'Integrated Collaboration',
      desc: 'Real-time chat, contract agreements, and work tracking in a single dashboard.',
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.white} />
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── HERO SECTION ── */}
        <Animated.View 
          style={[
            styles.heroContainer, 
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
          ]}
        >
          {/* Logo Brand Header */}
          <Animated.View style={[styles.brandContainer, { transform: [{ scale: logoScale }] }]}>
            <BrandLogo size={44} textSize={26} />
          </Animated.View>

          {/* Tagline */}
          <Text style={styles.heroTitle}>
            Where Talent Meets{'\n'}
            <Text style={styles.heroAccent}>Opportunity</Text>
          </Text>

          {/* Description */}
          <Text style={styles.heroSubTitle}>
            Build your business, not just your portfolio. Join the premium destination for serious freelancers and clients who value quality.
          </Text>
        </Animated.View>

        {/* ── STATS SECTION ── */}
        <Animated.View 
          style={[
            styles.statsSection,
            { opacity: fadeAnim }
          ]}
        >
          <View style={styles.statCard}>
            <Text style={styles.statValue}>50K+</Text>
            <Text style={styles.statLabel}>Projects Completed</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>$250M+</Text>
            <Text style={styles.statLabel}>Payments Processed</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>25K+</Text>
            <Text style={styles.statLabel}>Active Professionals</Text>
          </View>
        </Animated.View>

        {/* ── FEATURES SECTION ── */}
        <Animated.View 
          style={[
            styles.featuresContainer,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
          ]}
        >
          <Text style={styles.sectionTitle}>Why Choose VertoWork?</Text>
          
          {features.map((feature, index) => (
            <View key={index} style={styles.featureItem}>
              <View style={styles.featureIconBox}>
                <Text style={styles.featureIcon}>{feature.icon}</Text>
              </View>
              <View style={styles.featureTextBox}>
                <Text style={styles.featureItemTitle}>{feature.title}</Text>
                <Text style={styles.featureItemDesc}>{feature.desc}</Text>
              </View>
            </View>
          ))}
        </Animated.View>

        {/* ── ACTIONS SECTION (CTAs) ── */}
        <Animated.View 
          style={[
            styles.actionsContainer,
            { opacity: fadeAnim }
          ]}
        >
          <TouchableOpacity 
            style={styles.primaryBtn} 
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SignUp')}
          >
            <Text style={styles.primaryBtnText}>Get Started Free</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.secondaryBtn} 
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SignIn')}
          >
            <Text style={styles.secondaryBtnText}>Sign In to Account</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* ── FOOTER TRUST SIGNALS ── */}
        <View style={styles.footerContainer}>
          <Text style={styles.footerText}>
            🛡️ SOC 2 Certified  •  🔒 256-bit SSL  •  🎖️ Trusted Globally
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  scrollContent: {
    paddingBottom: Spacing['3xl'],
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  
  // Hero Styles
  heroContainer: {
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.base,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  logoBox: {
    backgroundColor: Colors.text,
    width: 34,
    height: 34,
    borderRadius: BorderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  logoLetter: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
  },
  brandName: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  brandAccent: {
    color: Colors.accent,
  },
  heroTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 34,
    marginBottom: Spacing.md,
  },
  heroAccent: {
    color: Colors.accent,
  },
  heroSubTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.sm,
  },

  // Stats Styles
  statsSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    marginVertical: Spacing.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    marginHorizontal: Spacing.xs,
    alignItems: 'center',
    ...Shadows.sm,
  },
  statValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accent,
    marginBottom: 2,
  },
  statLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    fontWeight: Typography.medium,
  },

  // Features Styles
  featuresContainer: {
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.base,
    textAlign: 'center',
  },
  featureItem: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray100,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    alignItems: 'center',
  },
  featureIconBox: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  featureIcon: {
    fontFamily: Fonts.family,
    fontSize: 22,
  },
  featureTextBox: {
    flex: 1,
  },
  featureItemTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 2,
  },
  featureItemDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    lineHeight: 18,
  },

  // Actions Styles
  actionsContainer: {
    paddingHorizontal: Spacing.xl,
    marginTop: Spacing.sm,
  },
  primaryBtn: {
    backgroundColor: Colors.accent,
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    ...Shadows.accent,
  },
  primaryBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },
  secondaryBtn: {
    backgroundColor: Colors.white,
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: Colors.text,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Colors.text,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },

  // Footer Styles
  footerContainer: {
    marginTop: Spacing.xl,
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  footerText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
    textAlign: 'center',
  },
});
