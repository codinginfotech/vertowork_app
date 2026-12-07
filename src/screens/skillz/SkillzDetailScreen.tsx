/**
 * VertoWork Mobile — Skillz detail (website: /skillz/[id], ServiceDetail.tsx)
 */
import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useSkillzDetail} from '../../hooks/useSkillz';
import {
  PRICE_UNIT_OPTIONS,
  Service,
  formatServiceAmount,
  formatServiceUnit,
  resolveMediaUrl,
} from '../../api/skillzApi';
import {findOrCreateChat} from '../../api/chatApi';
import {useAuthStore} from '../../store/authStore';
import {
  SellerAvatar,
  SkillzCoverPlaceholder,
  useSellerDisplayName,
} from '../../components/skillz/SkillzCard';
import {SkeletonBox, SkeletonText} from '../../components/common/SkeletonLoader';

export default function SkillzDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const id: string = route.params?.id;
  const {user} = useAuthStore();

  // Don't count the owner's own visits: if this id is in the cached "My Skillz"
  // list, it is ours (same rule the edit form uses with view=0).
  const queryClient = useQueryClient();
  const ownsCached = !!queryClient
    .getQueryData<Service[]>(['skillz', 'mine'])
    ?.some(s => String(s._id) === String(id));
  const {data: service, isLoading, isError, refetch} = useSkillzDetail(id, !ownsCached);
  const [activeImage, setActiveImage] = useState(0);
  const [contacting, setContacting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const isOwner = !!service && !!user?.id && String(service.userId) === String(user.id);
  const sellerName = useSellerDisplayName(service?.seller);

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const contactSeller = async () => {
    if (!service) return;
    setContacting(true);
    try {
      const res = await findOrCreateChat(String(service.userId));
      navigation.navigate('ChatDetail', {
        chatId: res.chatId,
        otherUserId: String(service.userId),
        otherUserName: sellerName,
      });
    } catch (err: any) {
      Alert.alert('Could not open chat', err?.message || 'Please try again.');
    } finally {
      setContacting(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.backBtn}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Go back">
        <Icon name="arrow-left" size={20} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>
        Skillz
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {header}
        <View style={{padding: Spacing.base, gap: 12}}>
          <SkeletonText width="40%" />
          <SkeletonText width="90%" height={22} />
          <SkeletonText width="60%" />
          <SkeletonBox height={200} borderRadius={BorderRadius.md} />
          <SkeletonText width="100%" />
          <SkeletonText width="85%" />
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !service) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {header}
        <View style={styles.notFound}>
          <Icon name="alert-circle" size={44} color={Colors.textMuted} />
          <Text style={styles.notFoundTitle}>Skillz not found</Text>
          <Text style={styles.notFoundSub}>It may have been removed or paused by its seller.</Text>
          <TouchableOpacity
            style={[styles.accentBtn, {marginTop: Spacing.lg, paddingHorizontal: 24, flex: 0}]}
            onPress={() => navigation.navigate('Skillz')}>
            <Text style={styles.accentBtnText}>Browse Skillz</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const images = (service.images || []).map(resolveMediaUrl).filter(Boolean) as string[];
  const mainImage = images[Math.min(activeImage, images.length - 1)];
  const seller = service.seller;
  const sellerMeta = [seller?.title, seller?.location].filter(Boolean).join(' · ');
  const unitLabel =
    service.priceUnit !== 'custom'
      ? PRICE_UNIT_OPTIONS.find(o => o.value === service.priceUnit)?.label
      : null;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />
        }>
        {/* Breadcrumb */}
        <View style={styles.breadcrumb}>
          <TouchableOpacity onPress={() => navigation.navigate('Skillz', {category: '', crumbAt: Date.now()})}>
            <Text style={styles.crumbLink}>Skillz</Text>
          </TouchableOpacity>
          <Icon name="chevron-right" size={13} color={Colors.textMuted} />
          <TouchableOpacity
            style={{flexShrink: 1}}
            onPress={() => navigation.navigate('Skillz', {category: service.category, crumbAt: Date.now()})}>
            <Text style={styles.crumbLink} numberOfLines={1}>
              {service.category}
            </Text>
          </TouchableOpacity>
          {!!service.subCategory && (
            <>
              <Icon name="chevron-right" size={13} color={Colors.textMuted} />
              <Text style={styles.crumbText} numberOfLines={1}>
                {service.subCategory}
              </Text>
            </>
          )}
        </View>

        {isOwner && service.status === 'paused' && (
          <View style={styles.pausedBanner}>
            <Icon name="pause-circle" size={16} color="#92400E" />
            <Text style={styles.pausedBannerText}>
              This Skillz is paused — only you can see it. Resume it from My Skillz.
            </Text>
          </View>
        )}

        <Text style={styles.title}>{service.title}</Text>

        {/* Seller */}
        <View style={styles.sellerRow}>
          <SellerAvatar name={sellerName} image={seller?.image} size={44} />
          <View style={{flex: 1}}>
            <TouchableOpacity
              disabled={isOwner}
              onPress={() => navigation.navigate('ClientFreelancerProfile', {userId: String(service.userId)})}>
              <Text style={styles.sellerName}>{sellerName}</Text>
            </TouchableOpacity>
            {!!sellerMeta && (
              <Text style={styles.sellerMeta} numberOfLines={1}>
                {sellerMeta}
              </Text>
            )}
          </View>
          {!!seller?.rating && seller.rating > 0 && (
            <View style={styles.rating}>
              <Icon name="star" size={14} color={Colors.warning} />
              <Text style={styles.ratingText}>{seller.rating.toFixed(1)}</Text>
            </View>
          )}
        </View>

        {/* Gallery */}
        <View style={styles.gallery}>
          {mainImage ? (
            <Image source={{uri: mainImage}} style={styles.mainImage} resizeMode="cover" />
          ) : (
            <SkillzCoverPlaceholder category={service.category} iconSize={40} />
          )}
        </View>
        {images.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
            {images.map((uri, i) => (
              <TouchableOpacity
                key={uri + i}
                onPress={() => setActiveImage(i)}
                style={[styles.thumb, i === activeImage && styles.thumbActive]}
                accessibilityRole="button"
                accessibilityLabel={`Show image ${i + 1} of ${images.length}`}
                accessibilityState={{selected: i === activeImage}}>
                <Image source={{uri}} style={styles.thumbImage} resizeMode="cover" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Price card */}
        <View style={styles.card}>
          <Text style={styles.priceLabel}>PRICE</Text>
          <Text style={styles.price}>
            {formatServiceAmount(service.price, service.currency)}
            <Text style={styles.priceUnit}> / {formatServiceUnit(service)}</Text>
          </Text>
          {!!unitLabel && <Text style={styles.unitLabel}>{unitLabel}</Text>}
          <View style={styles.dl}>
            {!!service.deliveryTime && (
              <DetailRow icon="clock" label="Delivery" value={service.deliveryTime} />
            )}
            <DetailRow icon="tag" label="Category" value={service.subCategory || service.category} />
            <DetailRow icon="eye" label="Views" value={String(service.views ?? 0)} />
          </View>
        </View>

        {/* About */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>About this Skillz</Text>
          <Text style={styles.description}>{service.description}</Text>
        </View>

        {service.skills?.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tools & tags</Text>
            <View style={styles.tags}>
              {service.skills.map(s => (
                <View key={s} style={styles.tag}>
                  <Text style={styles.tagText}>{s}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {!isOwner && (
          <Text style={styles.note}>Agree the scope and price with the seller in chat before starting.</Text>
        )}
      </ScrollView>

      {/* Action bar */}
      <View style={styles.actionBar}>
        {isOwner ? (
          <>
            <TouchableOpacity style={styles.outlineBtn} onPress={() => navigation.navigate('MySkillz')}>
              <Text style={styles.outlineBtnText}>Manage my Skillz</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navyBtn}
              onPress={() => navigation.navigate('SkillzForm', {id: service._id})}>
              <Icon name="edit-2" size={16} color={Colors.white} />
              <Text style={styles.accentBtnText}>Edit Skillz</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => navigation.navigate('ClientFreelancerProfile', {userId: String(service.userId)})}>
              <Text style={styles.outlineBtnText}>View profile</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.accentBtn} onPress={contactSeller} disabled={contacting}>
              {contacting ? (
                <ActivityIndicator color={Colors.white} size="small" />
              ) : (
                <>
                  <Icon name="message-circle" size={16} color={Colors.white} />
                  <Text style={styles.accentBtnText}>Contact seller</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function DetailRow({icon, label, value}: {icon: string; label: string; value: string}) {
  return (
    <View style={styles.dlRow}>
      <View style={styles.dlLabel}>
        <Icon name={icon} size={14} color={Colors.textSecondary} />
        <Text style={styles.dlLabelText}>{label}</Text>
      </View>
      <Text style={styles.dlValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  backBtn: {padding: 6},
  headerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginLeft: Spacing.md,
    flex: 1,
  },
  content: {padding: Spacing.base, paddingBottom: Spacing['2xl']},

  breadcrumb: {flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: Spacing.md},
  crumbLink: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.accentNavy, fontWeight: Typography.medium},
  crumbText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, flexShrink: 1},

  pausedBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  pausedBannerText: {fontFamily: Fonts.family, flex: 1, color: '#92400E', fontSize: Typography.sm, lineHeight: 19},

  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.text,
    lineHeight: 29,
  },
  sellerRow: {flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginTop: Spacing.base},
  sellerName: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accentNavy},
  sellerMeta: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},
  rating: {flexDirection: 'row', alignItems: 'center', gap: 4},
  ratingText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},

  gallery: {
    aspectRatio: 16 / 9,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.primaryMid,
    marginTop: Spacing.base,
  },
  mainImage: {width: '100%', height: '100%'},
  thumbs: {gap: Spacing.sm, paddingTop: Spacing.sm},
  thumb: {
    width: 96,
    aspectRatio: 16 / 9,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbActive: {borderColor: Colors.accentNavy},
  thumbImage: {width: '100%', height: '100%'},

  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.base,
    marginTop: Spacing.base,
  },
  priceLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
    letterSpacing: 0.8,
  },
  price: {
    fontFamily: Fonts.family,
    fontSize: Typography['3xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: 4,
  },
  priceUnit: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.medium, color: Colors.textSecondary},
  unitLabel: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 2},
  dl: {marginTop: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.sm},
  dlRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, gap: 12},
  dlLabel: {flexDirection: 'row', alignItems: 'center', gap: 6},
  dlLabelText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
  dlValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },

  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  description: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 21},
  tags: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  tag: {backgroundColor: Colors.primaryMid, paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full},
  tagText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.text, fontWeight: Typography.medium},
  note: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.base,
  },

  notFound: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl},
  notFoundTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  notFoundSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 6,
    textAlign: 'center',
  },

  actionBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  outlineBtn: {
    flex: 1,
    height: 48,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.accentNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {fontFamily: Fonts.family, color: Colors.accentNavy, fontWeight: Typography.semibold, fontSize: Typography.sm},
  accentBtn: {
    flex: 1,
    height: 48,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  navyBtn: {
    flex: 1,
    height: 48,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accentNavy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  accentBtnText: {fontFamily: Fonts.family, color: Colors.white, fontWeight: Typography.semibold, fontSize: Typography.sm},
});
