import React, {useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Animated,
  TouchableWithoutFeedback,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';

export interface RecommendedJob {
  id: string;
  title: string;
  budget: string;
  /** Raw job currency code, carried through so the proposal uses the job's own currency. */
  currency?: string;
  category: string;
  hasApplied: boolean;
  description?: string;
  skills?: string[];
}

interface Props {
  job: RecommendedJob;
  onApply: (job: RecommendedJob) => void;
  isApplying?: boolean;
  index?: number; // for staggered entrance animation
  /** Outer style, e.g. a column width when the cards sit in a grid. */
  style?: StyleProp<ViewStyle>;
}

export default function RecommendedJobCard({
  job,
  onApply,
  isApplying = false,
  index = 0,
  style,
}: Props) {
  const {title, budget, category, hasApplied} = job;
  const btnDisabled = hasApplied || isApplying;

  // Card press scale
  const scaleAnim = useRef(new Animated.Value(1)).current;
  // Card entrance animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;
  // Button press scale
  const btnScaleAnim = useRef(new Animated.Value(1)).current;
  // Button glow opacity
  const glowAnim = useRef(new Animated.Value(0)).current;
  // Shimmer for Applied state
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  const [btnPressed, setBtnPressed] = useState(false);

  // Entrance animation on mount (staggered by index)
  React.useEffect(() => {
    const delay = index * 80;
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        delay,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 60,
        friction: 9,
        delay,
        useNativeDriver: true,
      }),
    ]).start();

    // Shimmer loop for applied state
    if (hasApplied) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerAnim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(shimmerAnim, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
        // A short shimmer, not forever: endless loops keep the screen redrawing.
        {iterations: 3},
      ).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Card press handlers — always open detail drawer regardless of applied state
  const handleCardPressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      tension: 80,
      friction: 6,
      useNativeDriver: true,
    }).start();
  };

  const handleCardPressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 60,
      friction: 7,
      useNativeDriver: true,
    }).start();
  };

  // Button press handlers
  const handleBtnPressIn = () => {
    if (btnDisabled) return;
    setBtnPressed(true);
    Animated.parallel([
      Animated.spring(btnScaleAnim, {
        toValue: 0.93,
        tension: 100,
        friction: 5,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleBtnPressOut = () => {
    if (btnDisabled) return;
    setBtnPressed(false);
    Animated.parallel([
      Animated.spring(btnScaleAnim, {
        toValue: 1,
        tension: 60,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const appliedOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1],
  });

  return (
    <Animated.View
      style={[
        styles.cardWrapper,
        style,
        {
          opacity: fadeAnim,
          transform: [{translateY: slideAnim}, {scale: scaleAnim}],
        },
      ]}>
      <TouchableWithoutFeedback
        onPressIn={handleCardPressIn}
        onPressOut={handleCardPressOut}
        onPress={() => onApply(job)}>
        <View style={[styles.card, styles.cardFill]}>
          {/* Left accent bar animated */}
          <View style={styles.accentBar} />

          {/* ── Top Row: Title + Apply Button ── */}
          <View style={styles.topRow}>
            {/* Left: Title + Budget */}
            <View style={styles.info}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              <Text style={styles.budget}>{budget}</Text>
            </View>

            {/* Right: Apply Button with glow effect */}
            <View style={styles.btnWrapper}>
              {/* Glow layer behind the button */}
              <Animated.View
                style={[styles.btnGlow, {opacity: glowAnim}]}
                pointerEvents="none"
              />

              <Pressable
                onPressIn={handleBtnPressIn}
                onPressOut={handleBtnPressOut}
                onPress={() => !btnDisabled && onApply(job)}
                disabled={btnDisabled}
                hitSlop={{top: 6, bottom: 6, left: 4, right: 4}}
                accessibilityRole="button">
                <Animated.View
                  style={[
                    styles.applyBtn,
                    hasApplied && styles.applyBtnApplied,
                    isApplying && styles.applyBtnLoading,
                    btnPressed && !btnDisabled && styles.applyBtnPressed,
                    {transform: [{scale: btnScaleAnim}]},
                    hasApplied && {opacity: appliedOpacity},
                  ]}>
                  {isApplying ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : hasApplied ? (
                    <Text style={styles.applyBtnTextApplied}>✓ Applied</Text>
                  ) : (
                    <Text style={styles.applyBtnText}>Apply Now</Text>
                  )}
                </Animated.View>
              </Pressable>
            </View>
          </View>

          {/* ── Bottom Row: Category Tag ── */}
          <View style={styles.tagRow}>
            <View style={styles.tag}>
              <Text style={styles.tagText} numberOfLines={1}>
                {category}
              </Text>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardWrapper: {
    marginBottom: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: '#C8D3E8',
    overflow: 'hidden',
    ...Shadows.sm,
  },
  cardFill: {flexGrow: 1},

  /* Animated left accent bar */
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: '#1B365D',
    borderTopLeftRadius: BorderRadius.xl,
    borderBottomLeftRadius: BorderRadius.xl,
  },

  /* ── Top row ── */
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingLeft: Spacing.sm,
  },
  info: {
    flex: 1,
    paddingRight: Spacing.xs,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: '#1B365D',
    lineHeight: 20,
    marginBottom: 3,
  },
  budget: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },

  /* ── Apply Button ── */
  btnWrapper: {
    position: 'relative',
    alignSelf: 'flex-start',
  },
  btnGlow: {
    position: 'absolute',
    top: -6,
    left: -6,
    right: -6,
    bottom: -6,
    borderRadius: BorderRadius.lg + 6,
    backgroundColor: Colors.accent,
    opacity: 0,
  },
  applyBtn: {
    backgroundColor: Colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    minWidth: 90,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accent,
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 5,
  },
  applyBtnPressed: {
    backgroundColor: Colors.accentDark,
    shadowOpacity: 0.5,
    elevation: 3,
  },
  applyBtnApplied: {
    backgroundColor: '#dcfce7',
    shadowOpacity: 0,
    elevation: 0,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  applyBtnLoading: {
    backgroundColor: Colors.accentDark,
    minWidth: 90,
  },
  applyBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    letterSpacing: 0.3,
  },
  applyBtnTextApplied: {
    color: '#16a34a',
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
  },

  /* ── Tag Row ── */
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: Spacing.sm,
    paddingLeft: Spacing.sm,
    gap: Spacing.xs,
  },
  tag: {
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
    maxWidth: '80%',
    borderWidth: 1,
    borderColor: '#C8D3E8',
  },
  tagText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#1B365D',
    fontWeight: Typography.semibold,
  },
});
