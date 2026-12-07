/**
 * An agency's logo, or its initial on a navy square (agencies are square,
 * people round — same as the website's AgencyLogo). Also the small
 * "Agency" / "Verified agency" tag.
 */
import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Typography } from '../../theme';
import { API_BASE_URL } from '../../config/env';

export const agencyLogoUri = (logo?: string | null): string | null => {
  if (!logo) return null;
  return /^(https?|data|file|content):/.test(logo) ? logo : `${API_BASE_URL}${logo}`;
};

export default function AgencyLogo({
  name,
  logo,
  size = 40,
  style,
}: {
  name: string;
  logo?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const uri = agencyLogoUri(logo);
  const radius = Math.round(size / 5);
  if (uri) {
    return <Image source={{ uri }} style={[{ width: size, height: size, borderRadius: radius }, style as any]} />;
  }
  return (
    <View style={[styles.fallback, { width: size, height: size, borderRadius: radius }, style]}>
      <Text style={[styles.initial, { fontSize: Math.max(12, size * 0.4) }]}>{(name || 'A').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export function AgencyTag({ verified }: { verified?: boolean }) {
  return (
    <View style={[styles.tag, verified && styles.tagVerified]}>
      <Icon name={verified ? 'check-circle' : 'users'} size={11} color={verified ? Colors.white : Colors.accentNavy} />
      <Text style={[styles.tagText, verified && { color: Colors.white }]} numberOfLines={1}>{verified ? 'Verified agency' : 'Agency'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { backgroundColor: Colors.accentNavy, alignItems: 'center', justifyContent: 'center' },
  initial: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: Colors.accentNavyGlow,
  },
  tagVerified: { backgroundColor: Colors.accentNavy },
  tagText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.accentNavy },
});
