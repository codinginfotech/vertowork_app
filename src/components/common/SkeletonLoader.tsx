/**
 * VertoWork Mobile — Skeleton Shimmer Loader Components
 *
 * Pure React Native implementation using Animated API.
 * No external dependencies required.
 *
 * Usage:
 *   import { SkeletonBox, SkeletonJobCard, SkeletonDashboard, ... } from './SkeletonLoader';
 */

import React, {useEffect, useRef, ReactNode} from 'react';
import {
  View,
  Animated,
  StyleSheet,
} from 'react-native';
import {Colors, BorderRadius, Spacing} from '../../theme';

/* ─── Base Shimmer Animation ───────────────────────────────── */
interface ShimmerProps {
  style?: object | object[];
  children?: ReactNode;
}

export function Shimmer({style, children}: ShimmerProps) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  return (
    <Animated.View style={[{opacity}, style]}>
      {children}
    </Animated.View>
  );
}

/* ─── Skeleton Box ─────────────────────────────────────────── */
interface SkeletonBoxProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: object;
}

export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius = BorderRadius.sm,
  style,
}: SkeletonBoxProps) {
  return (
    <Shimmer style={[{width, height, borderRadius, backgroundColor: '#DDE3EE'}, style]} />
  );
}

/* ─── Skeleton Text Line ───────────────────────────────────── */
interface SkeletonTextProps {
  width?: number | string;
  height?: number;
  style?: object;
}

export function SkeletonText({width = '80%', height = 14, style}: SkeletonTextProps) {
  return (
    <SkeletonBox
      width={width}
      height={height}
      borderRadius={BorderRadius.xs}
      style={style}
    />
  );
}

/* ─── Skeleton Circle ──────────────────────────────────────── */
interface SkeletonCircleProps {
  size?: number;
  style?: object;
}

export function SkeletonCircle({size = 48, style}: SkeletonCircleProps) {
  return (
    <SkeletonBox
      width={size}
      height={size}
      borderRadius={size / 2}
      style={style}
    />
  );
}

/* ─── Skeleton Card Wrapper ────────────────────────────────── */
interface SkeletonCardProps {
  children: ReactNode;
  style?: object;
}

export function SkeletonCard({children, style}: SkeletonCardProps) {
  return (
    <View style={[skeletonStyles.card, style]}>
      {children}
    </View>
  );
}

/* ─── Skeleton: Job Card (matches RecommendedJobCard) ───────── */
export function SkeletonJobCard() {
  // Percentages of the card, not of the window, so it fits phones and tablets alike.
  return (
    <SkeletonCard>
      {/* Title row */}
      <View style={skeletonStyles.row}>
        <SkeletonBox width="55%" height={18} borderRadius={BorderRadius.xs} />
        <SkeletonBox width={70} height={18} borderRadius={BorderRadius.sm} />
      </View>
      {/* Category pill */}
      <SkeletonBox width={90} height={24} borderRadius={BorderRadius.full} style={{marginTop: 10}} />
      {/* Description lines */}
      <SkeletonText width="100%" height={12} style={{marginTop: 12}} />
      <SkeletonText width="85%" height={12} style={{marginTop: 6}} />
      <SkeletonText width="70%" height={12} style={{marginTop: 6}} />
      {/* Skills */}
      <View style={[skeletonStyles.row, {marginTop: 12, gap: 8}]}>
        <SkeletonBox width={60} height={26} borderRadius={BorderRadius.full} />
        <SkeletonBox width={80} height={26} borderRadius={BorderRadius.full} />
        <SkeletonBox width={55} height={26} borderRadius={BorderRadius.full} />
      </View>
      {/* Button */}
      <SkeletonBox width="100%" height={44} borderRadius={BorderRadius.lg} style={{marginTop: 14}} />
    </SkeletonCard>
  );
}

/* ─── Skeleton: Bid / Stats Card ────────────────────────────── */
export function SkeletonBidCard() {
  return (
    <SkeletonCard>
      <View style={skeletonStyles.row}>
        <SkeletonCircle size={48} />
        <View style={{flex: 1, marginLeft: 12}}>
          <SkeletonText width="40%" height={11} />
          <SkeletonText width="60%" height={28} style={{marginTop: 6}} />
        </View>
      </View>
      <View style={skeletonStyles.divider} />
      <View style={skeletonStyles.row}>
        <SkeletonText width="50%" height={12} />
        <SkeletonBox width={110} height={36} borderRadius={BorderRadius.lg} />
      </View>
    </SkeletonCard>
  );
}

/* ─── Skeleton: Header (name + avatar) ──────────────────────── */
export function SkeletonHeader() {
  return (
    <View style={[skeletonStyles.row, {marginBottom: Spacing.lg}]}>
      <SkeletonCircle size={52} />
      <View style={{marginLeft: 12, flex: 1}}>
        <SkeletonText width={90} height={13} />
        <SkeletonText width={140} height={22} style={{marginTop: 6}} />
      </View>
    </View>
  );
}

/* ─── Skeleton: Plan Badge ───────────────────────────────────── */
export function SkeletonPlanBadge() {
  return (
    <SkeletonBox width="100%" height={52} borderRadius={BorderRadius.xl} style={{marginBottom: Spacing.md}} />
  );
}

/* ─── Skeleton: Stat Row (3 cards side by side) ─────────────── */
export function SkeletonStatRow() {
  return (
    <View style={[skeletonStyles.row, {gap: Spacing.sm, marginBottom: Spacing.lg}]}>
      <SkeletonCard style={{flex: 1, padding: Spacing.md}}>
        <SkeletonText width="60%" height={11} />
        <SkeletonText width="80%" height={24} style={{marginTop: 6}} />
      </SkeletonCard>
      <SkeletonCard style={{flex: 1, padding: Spacing.md}}>
        <SkeletonText width="60%" height={11} />
        <SkeletonText width="80%" height={24} style={{marginTop: 6}} />
      </SkeletonCard>
      <SkeletonCard style={{flex: 1, padding: Spacing.md}}>
        <SkeletonText width="60%" height={11} />
        <SkeletonText width="80%" height={24} style={{marginTop: 6}} />
      </SkeletonCard>
    </View>
  );
}

/* ─── Skeleton: Section Title ────────────────────────────────── */
export function SkeletonSectionTitle() {
  return (
    <SkeletonText width={180} height={20} style={{marginBottom: Spacing.md, marginTop: Spacing.sm}} />
  );
}

/* ─── Skeleton: Profile Screen ───────────────────────────────── */
export function SkeletonProfile() {
  return (
    <View>
      {/* Cover + Avatar */}
      <SkeletonBox width="100%" height={140} borderRadius={0} />
      <View style={{paddingHorizontal: Spacing.lg}}>
        <SkeletonCircle size={80} style={{marginTop: -40, marginBottom: Spacing.sm}} />
        <SkeletonText width={180} height={22} />
        <SkeletonText width={120} height={14} style={{marginTop: 6}} />
        <SkeletonText width="90%" height={13} style={{marginTop: 12}} />
        <SkeletonText width="75%" height={13} style={{marginTop: 6}} />
        <SkeletonText width="60%" height={13} style={{marginTop: 6}} />
        {/* Skills */}
        <SkeletonSectionTitle />
        <View style={[skeletonStyles.row, {gap: 8, flexWrap: 'wrap'}]}>
          {[70, 90, 65, 80, 55, 95].map((w, i) => (
            <SkeletonBox key={i} width={w} height={30} borderRadius={BorderRadius.full} />
          ))}
        </View>
        {/* Stats */}
        <SkeletonStatRow />
      </View>
    </View>
  );
}

/* ─── Skeleton: Full Dashboard (Freelancer) ──────────────────── */
export function SkeletonDashboard() {
  return (
    <View style={{padding: Spacing.lg}}>
      <SkeletonHeader />
      <SkeletonPlanBadge />
      <SkeletonBidCard />
      <SkeletonSectionTitle />
      <SkeletonCard style={{marginBottom: Spacing.md}}>
        <SkeletonText width="40%" height={13} />
        <SkeletonText width="85%" height={13} style={{marginTop: 8}} />
        <SkeletonText width="70%" height={13} style={{marginTop: 6}} />
      </SkeletonCard>
      <SkeletonSectionTitle />
      <SkeletonJobCard />
      <SkeletonJobCard />
    </View>
  );
}

/* ─── Skeleton: Client Dashboard ────────────────────────────── */
export function SkeletonClientDashboard() {
  return (
    <View style={{padding: Spacing.lg}}>
      <SkeletonText width={200} height={28} style={{marginBottom: 6}} />
      <SkeletonText width={160} height={14} style={{marginBottom: Spacing.xl}} />
      <SkeletonBidCard />
      <SkeletonSectionTitle />
      <SkeletonStatRow />
      <SkeletonSectionTitle />
      {[0, 1, 2].map(i => (
        <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
          <View style={skeletonStyles.row}>
            <SkeletonCircle size={48} />
            <View style={{flex: 1, marginLeft: 12}}>
              <SkeletonText width="60%" height={16} />
              <SkeletonText width="40%" height={12} style={{marginTop: 6}} />
            </View>
          </View>
          <SkeletonBox width="100%" height={40} borderRadius={BorderRadius.lg} style={{marginTop: 12}} />
        </SkeletonCard>
      ))}
    </View>
  );
}

/* ─── Skeleton: Jobs List ────────────────────────────────────── */
export function SkeletonJobList({count = 4}: {count?: number}) {
  return (
    <View style={{padding: Spacing.lg}}>
      <SkeletonText width={160} height={24} style={{marginBottom: 4}} />
      <SkeletonText width={220} height={13} style={{marginBottom: Spacing.lg}} />
      <SkeletonStatRow />
      {Array.from({length: count}).map((_, i) => (
        <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
          <View style={skeletonStyles.row}>
            <SkeletonCircle size={44} />
            <View style={{flex: 1, marginLeft: 12}}>
              <SkeletonText width="70%" height={16} />
              <SkeletonText width="50%" height={12} style={{marginTop: 6}} />
            </View>
            <SkeletonBox width={70} height={26} borderRadius={BorderRadius.full} />
          </View>
          <View style={[skeletonStyles.row, {marginTop: Spacing.md, gap: Spacing.sm}]}>
            <SkeletonBox width="48%" height={38} borderRadius={BorderRadius.md} />
            <SkeletonBox width="48%" height={38} borderRadius={BorderRadius.md} />
          </View>
        </SkeletonCard>
      ))}
    </View>
  );
}

/* ─── Skeleton: Inline Jobs Loading (inside scroll) ─────────── */
export function SkeletonInlineJobs({count = 3}: {count?: number}) {
  return (
    <>
      {Array.from({length: count}).map((_, i) => (
        <SkeletonJobCard key={i} />
      ))}
    </>
  );
}

/* ─── Skeleton: Invitation Cards ────────────────────────────── */
export function SkeletonInvitations({count = 3}: {count?: number}) {
  return (
    <View style={{padding: Spacing.lg}}>
      <SkeletonText width={180} height={24} style={{marginBottom: 4}} />
      <SkeletonText width={230} height={13} style={{marginBottom: Spacing.lg}} />
      {Array.from({length: count}).map((_, i) => (
        <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
          <View style={skeletonStyles.row}>
            <SkeletonCircle size={44} />
            <View style={{flex: 1, marginLeft: 12}}>
              <SkeletonText width="65%" height={16} />
              <SkeletonText width="45%" height={12} style={{marginTop: 5}} />
            </View>
            <SkeletonBox width={80} height={28} borderRadius={BorderRadius.full} />
          </View>
          <SkeletonText width="100%" height={12} style={{marginTop: 10}} />
          <SkeletonText width="80%" height={12} style={{marginTop: 5}} />
          <View style={[skeletonStyles.row, {marginTop: Spacing.md, gap: Spacing.sm}]}>
            <SkeletonBox width="48%" height={44} borderRadius={BorderRadius.lg} />
            <SkeletonBox width="48%" height={44} borderRadius={BorderRadius.lg} />
          </View>
        </SkeletonCard>
      ))}
    </View>
  );
}

/* ─── Skeleton: Bid Insights ─────────────────────────────────── */
export function SkeletonBidInsights() {
  return (
    <View style={{padding: Spacing.lg}}>
      <SkeletonText width={180} height={24} style={{marginBottom: 4}} />
      <SkeletonText width={230} height={13} style={{marginBottom: Spacing.lg}} />
      <SkeletonStatRow />
      <SkeletonSectionTitle />
      {[0, 1, 2, 3].map(i => (
        <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
          <View style={skeletonStyles.row}>
            <View style={{flex: 1}}>
              <SkeletonText width="70%" height={16} />
              <SkeletonText width="50%" height={12} style={{marginTop: 6}} />
            </View>
            <SkeletonBox width={80} height={28} borderRadius={BorderRadius.full} />
          </View>
          <View style={[skeletonStyles.row, {marginTop: 10}]}>
            <SkeletonBox width={60} height={20} borderRadius={BorderRadius.xs} />
            <SkeletonBox width={60} height={20} borderRadius={BorderRadius.xs} />
          </View>
        </SkeletonCard>
      ))}
    </View>
  );
}


/* ─── Skeleton: Talent List (matches ClientFindTalentScreen) ─── */
export function SkeletonTalentList({count = 3}: {count?: number}) {
  return (
    <View style={{padding: Spacing.lg}}>
      {Array.from({length: count}).map((_, i) => (
        <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
          {/* Header row (avatar + name info) */}
          <View style={skeletonStyles.row}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <SkeletonCircle size={44} />
              <View style={{marginLeft: 12}}>
                <SkeletonText width={120} height={16} />
                <SkeletonText width={160} height={12} style={{marginTop: 6}} />
                <SkeletonText width={80} height={10} style={{marginTop: 6}} />
              </View>
            </View>
            <SkeletonBox width={24} height={24} borderRadius={4} />
          </View>
          {/* Metrics row */}
          <View style={[skeletonStyles.row, {marginTop: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#F3F4F6', paddingVertical: 10}]}>
            <View style={{alignItems: 'center', flex: 1}}>
              <SkeletonText width={60} height={14} />
              <SkeletonText width={40} height={10} style={{marginTop: 4}} />
            </View>
            <View style={{alignItems: 'center', flex: 1}}>
              <SkeletonText width={40} height={14} />
              <SkeletonText width={40} height={10} style={{marginTop: 4}} />
            </View>
            <View style={{alignItems: 'center', flex: 1}}>
              <SkeletonText width={30} height={14} />
              <SkeletonText width={50} height={10} style={{marginTop: 4}} />
            </View>
          </View>
          {/* Skills row */}
          <View style={[skeletonStyles.row, {marginTop: 12, gap: 6, justifyContent: 'flex-start'}]}>
            <SkeletonBox width={65} height={24} borderRadius={BorderRadius.full} />
            <SkeletonBox width={80} height={24} borderRadius={BorderRadius.full} />
            <SkeletonBox width={70} height={24} borderRadius={BorderRadius.full} />
          </View>
          {/* Button */}
          <SkeletonBox width="100%" height={40} borderRadius={BorderRadius.lg} style={{marginTop: 16}} />
        </SkeletonCard>
      ))}
    </View>
  );
}

/* ─── Styles ─────────────────────────────────────────────────── */
const skeletonStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: {
    height: 1,
    backgroundColor: '#EEF2FF',
    marginVertical: Spacing.sm,
  },
});
