/**
 * VertoWork Mobile — Skillz listing card (mirrors the website's ServiceCard).
 */
import React from 'react';
import {View, Text, Image, StyleSheet, TouchableOpacity} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  Service,
  formatServiceAmount,
  formatServiceUnit,
  resolveMediaUrl,
} from '../../api/skillzApi';
import {SkeletonBox, SkeletonText} from '../common/SkeletonLoader';
import {useAuthStore} from '../../store/authStore';
import {getPrivacyAwareName} from '../../utils/chatUtils';

/**
 * Seller name as this viewer may see it: freelancers only get a client's
 * initials (same rule as chat).
 */
export function useSellerDisplayName(seller?: Service['seller']): string {
  const viewerRole = useAuthStore(s => s.user?.role);
  if (!seller?.name) return 'Seller';
  return getPrivacyAwareName(
    {name: seller.name, role: seller.role ?? undefined},
    viewerRole as any,
  );
}

const AVATAR_COLORS = ['#7C3AED', '#2563EB', '#059669', '#E11D48', '#D97706', '#0891B2'];

const getInitials = (name?: string | null) => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts.length === 1
    ? parts[0][0].toUpperCase()
    : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export function SellerAvatar({
  name,
  image,
  size = 36,
}: {
  name?: string | null;
  image?: string | null;
  size?: number;
}) {
  const uri = resolveMediaUrl(image);
  if (uri) {
    return <Image source={{uri}} style={{width: size, height: size, borderRadius: size / 2}} />;
  }
  const color = AVATAR_COLORS[(name || 'U').charCodeAt(0) % AVATAR_COLORS.length];
  return (
    <View
      style={[
        styles.avatarFallback,
        {width: size, height: size, borderRadius: size / 2, backgroundColor: color},
      ]}>
      <Text style={[styles.avatarText, {fontSize: size * 0.38}]}>{getInitials(name)}</Text>
    </View>
  );
}

/** Gradient-ish placeholder used when a listing has no images. */
export function SkillzCoverPlaceholder({category, iconSize = 32}: {category?: string; iconSize?: number}) {
  return (
    <View style={styles.placeholder}>
      <Icon name="zap" size={iconSize} color={Colors.accentNavy} style={{opacity: 0.5}} />
      {!!category && (
        <Text style={styles.placeholderText} numberOfLines={1}>
          {category}
        </Text>
      )}
    </View>
  );
}

interface SkillzCardProps {
  service: Service;
  onPress: () => void;
  /** Owner view: hides the seller row, shows views and renders these actions. */
  ownerActions?: React.ReactNode;
}

export default function SkillzCard({service, onPress, ownerActions}: SkillzCardProps) {
  const cover = resolveMediaUrl(service.images?.[0]);
  const isPaused = service.status === 'paused';
  const skills = service.skills || [];
  const sellerName = useSellerDisplayName(service.seller);

  return (
    <View style={styles.card}>
      <TouchableOpacity activeOpacity={0.9} onPress={onPress}>
        <View style={styles.cover}>
          {cover ? (
            <Image source={{uri: cover}} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <SkillzCoverPlaceholder category={service.category} />
          )}
          {isPaused && (
            <View style={styles.pausedBadge}>
              <Text style={styles.pausedText}>Paused</Text>
            </View>
          )}
        </View>

        <View style={styles.body}>
          {!ownerActions && (
            <View style={styles.sellerRow}>
              <SellerAvatar name={sellerName} image={service.seller?.image} size={32} />
              <View style={{flex: 1}}>
                <Text style={styles.sellerName} numberOfLines={1}>
                  {sellerName}
                </Text>
                {!!service.seller?.title && (
                  <Text style={styles.sellerTitle} numberOfLines={1}>
                    {service.seller.title}
                  </Text>
                )}
              </View>
            </View>
          )}

          <Text style={styles.title} numberOfLines={2}>
            {service.title}
          </Text>
          <Text style={styles.description} numberOfLines={2}>
            {service.description}
          </Text>

          {skills.length > 0 && (
            <View style={styles.chips}>
              {skills.slice(0, 3).map(s => (
                <View key={s} style={styles.chip}>
                  <Text style={styles.chipText} numberOfLines={1}>
                    {s}
                  </Text>
                </View>
              ))}
              {skills.length > 3 && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>+{skills.length - 3}</Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.footer}>
            <View style={styles.meta}>
              {!!service.deliveryTime && (
                <View style={styles.metaItem}>
                  <Icon name="clock" size={13} color={Colors.textSecondary} />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {service.deliveryTime}
                  </Text>
                </View>
              )}
              {!!ownerActions && (
                <View style={styles.metaItem}>
                  <Icon name="eye" size={13} color={Colors.textSecondary} />
                  <Text style={styles.metaText} numberOfLines={1}>{service.views ?? 0}</Text>
                </View>
              )}
            </View>
            <View style={styles.priceBox}>
              <Text style={styles.startingAt}>STARTING AT</Text>
              <Text style={styles.price} numberOfLines={2}>
                {formatServiceAmount(service.price, service.currency)}
                <Text style={styles.unit}> / {formatServiceUnit(service)}</Text>
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {!!ownerActions && <View style={styles.ownerActions}>{ownerActions}</View>}
    </View>
  );
}

export function SkeletonSkillzCard() {
  return (
    <View style={styles.card}>
      <SkeletonBox height={170} borderRadius={0} />
      <View style={[styles.body, {gap: 10}]}>
        <SkeletonText width="45%" />
        <SkeletonText width="90%" height={16} />
        <SkeletonText width="70%" />
        <SkeletonText width="35%" height={18} style={{alignSelf: 'flex-end'}} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    overflow: 'hidden',
    marginBottom: Spacing.base,
    ...Shadows.sm,
    shadowOpacity: 0.07,
  },
  cover: {aspectRatio: 16 / 10, backgroundColor: Colors.primaryLight},
  coverImage: {width: '100%', height: '100%'},
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2F7',
    paddingHorizontal: Spacing.base,
  },
  placeholderText: {
    fontFamily: Fonts.family,
    marginTop: 8,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  pausedBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: Colors.warning,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  pausedText: {fontFamily: Fonts.family, color: Colors.white, fontSize: Typography.xs, fontWeight: Typography.semibold},
  body: {padding: Spacing.base},
  sellerRow: {flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: Spacing.md},
  avatarFallback: {alignItems: 'center', justifyContent: 'center'},
  avatarText: {fontFamily: Fonts.family, color: Colors.white, fontWeight: Typography.semibold},
  sellerName: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  sellerTitle: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 1},
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    lineHeight: 21,
  },
  description: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 19,
  },
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.md},
  chip: {
    backgroundColor: Colors.primaryMid,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.xs,
    maxWidth: 140,
  },
  chipText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, fontWeight: Typography.medium},
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: Spacing.md,
    marginTop: Spacing.base,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  meta: {flexDirection: 'row', gap: 12, flexShrink: 1},
  metaItem: {flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1},
  metaText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary},
  startingAt: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    fontWeight: Typography.medium,
  },
  priceBox: {alignItems: 'flex-end', flexShrink: 1},
  price: {fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text, textAlign: 'right'},
  unit: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.medium, color: Colors.textSecondary},
  ownerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
});
