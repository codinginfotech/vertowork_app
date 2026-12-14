/**
 * VertoWork Mobile — Post / edit a Skillz
 * (website: /skillz/new + /skillz/[id]/edit, ServiceForm.tsx + EditService.tsx)
 */
import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation, useRoute} from '@react-navigation/native';
import {launchImageLibrary} from 'react-native-image-picker';
import {Fonts, Colors, Typography, Spacing, BorderRadius} from '../../theme';
import {useSkillzDetail, useCreateSkillz, useUpdateSkillz} from '../../hooks/useSkillz';
import {
  Service,
  ServiceInput,
  ServiceCurrency,
  PriceUnit,
  PRICE_UNIT_OPTIONS,
  CURRENCIES,
  CURRENCY_SYMBOLS,
  MAX_SKILLZ_IMAGES,
  MAX_SKILLZ_TAGS,
  formatServicePrice,
  resolveMediaUrl,
  skillzErrorMessage,
  uploadSkillzImage,
} from '../../api/skillzApi';
import {CATEGORIES, CATEGORY_NAMES} from '../../constants/categories';
import {useAuthStore} from '../../store/authStore';
import SelectSheet from '../../components/skillz/SelectSheet';
import {SkeletonBox, SkeletonText} from '../../components/common/SkeletonLoader';
import ScreenHeader from '../../components/common/ScreenHeader';

const TITLE_PREFIX = /^I will\s+/i;

const emptyForm = (): ServiceInput => ({
  title: '',
  category: '',
  subCategory: '',
  description: '',
  price: '',
  currency: 'INR',
  priceUnit: 'project',
  customUnit: '',
  deliveryTime: '',
  skills: [],
  images: [],
});

const fromService = (s: Service): ServiceInput => ({
  title: s.title,
  category: s.category,
  subCategory: s.subCategory || '',
  description: s.description,
  price: s.price,
  currency: s.currency,
  priceUnit: s.priceUnit,
  customUnit: s.customUnit || '',
  deliveryTime: s.deliveryTime || '',
  skills: s.skills || [],
  images: s.images || [],
});

/** Server cap (skillz.routes.js MAX_SIZE); checked here to skip a doomed upload. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Keep digits and at most one decimal point ("1.2.3" -> "1.23"). */
const sanitizePrice = (v: string) => {
  const cleaned = v.replace(/[^0-9.]/g, '');
  const dot = cleaned.indexOf('.');
  return dot === -1 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '');
};

/** Same rules as the server's sanitizeServiceInput, so obvious mistakes skip the round trip. */
const validateInput = (input: ServiceInput): string | null => {
  const title = input.title.trim();
  if (title.length < 10 || title.length > 120) return 'Title must be between 10 and 120 characters';
  if (!input.category.trim()) return 'Category is required';
  const description = input.description.trim();
  if (description.length < 30) return 'Description must be at least 30 characters';
  if (description.length > 5000) return 'Description must be under 5000 characters';
  const price = Number(input.price);
  if (!Number.isFinite(price) || price <= 0) return 'Price must be a positive number';
  if (input.priceUnit === 'custom' && !input.customUnit.trim()) {
    return 'Describe your custom pricing unit (e.g. per page)';
  }
  return null;
};

const CATEGORY_OPTIONS = CATEGORY_NAMES.map(c => ({value: c, label: c}));
const CURRENCY_OPTIONS = CURRENCIES.map(c => ({value: c, label: `${c} (${CURRENCY_SYMBOLS[c]})`}));
const UNIT_OPTIONS = PRICE_UNIT_OPTIONS.map(o => ({value: o.value, label: o.label}));

export default function SkillzFormScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const editId: string | undefined = route.params?.id;
  const {user} = useAuthStore();

  // Edit mode loads without counting a view (?view=0), like the website's EditService.
  const {
    data: existing,
    isLoading: loadingExisting,
    isError: loadFailed,
    error: loadError,
    refetch: refetchExisting,
  } = useSkillzDetail(editId || '', false);
  const createMutation = useCreateSkillz();
  const updateMutation = useUpdateSkillz();

  const [form, setForm] = useState<ServiceInput>(emptyForm);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [skillInput, setSkillInput] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const saving = createMutation.isPending || updateMutation.isPending;
  const isEdit = !!editId;

  useEffect(() => {
    if (existing && existing._id !== loadedId) {
      setForm(fromService(existing));
      setLoadedId(existing._id);
    }
  }, [existing, loadedId]);

  // Back / header back: confirm before throwing away entered data (as PostJobScreen does).
  const allowLeaveRef = useRef(false);
  const baseline = isEdit ? (existing && loadedId ? fromService(existing) : null) : emptyForm();
  const isDirty =
    !!baseline && (JSON.stringify(form) !== JSON.stringify(baseline) || !!skillInput.trim());
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e: any) => {
        if (allowLeaveRef.current || !isDirty || !navigation.isFocused()) return;
        e.preventDefault();
        Alert.alert('Discard changes?', 'You have unsaved changes. Leave without saving them?', [
          {text: 'Keep Editing', style: 'cancel'},
          {text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action)},
        ]);
      }),
    [navigation, isDirty],
  );

  const set = <K extends keyof ServiceInput>(key: K, value: ServiceInput[K]) =>
    setForm(f => ({...f, [key]: value}));

  const showError = (msg: string) => {
    setError(msg);
    scrollRef.current?.scrollTo({y: 0, animated: true});
  };

  // ── Tags ──
  const addSkill = (raw: string) => {
    const tag = raw.replace(/,+$/, '').trim();
    if (!tag) return;
    setForm(f => {
      if (f.skills.length >= MAX_SKILLZ_TAGS) return f;
      if (f.skills.some(s => s.toLowerCase() === tag.toLowerCase())) return f;
      return {...f, skills: [...f.skills, tag]};
    });
    setSkillInput('');
  };

  const onSkillChange = (text: string) => {
    if (text.endsWith(',')) addSkill(text);
    else setSkillInput(text);
  };

  const removeSkill = (tag: string) => set('skills', form.skills.filter(s => s !== tag));

  // ── Images ──
  const pickImages = async () => {
    const remaining = MAX_SKILLZ_IMAGES - form.images.length;
    if (remaining <= 0) {
      showError(`You can add up to ${MAX_SKILLZ_IMAGES} images`);
      return;
    }
    const res = await launchImageLibrary({mediaType: 'photo', selectionLimit: remaining, quality: 0.8});
    if (res.didCancel) return;
    if (res.errorCode || res.errorMessage) {
      showError(res.errorMessage || 'Could not open your photos');
      return;
    }
    const assets = (res.assets || []).slice(0, remaining);
    if (!assets.length) return;

    setError('');
    setUploading(true);
    try {
      // One at a time, like the website, so a failure keeps the earlier uploads.
      for (const asset of assets) {
        if (!asset.uri) continue;
        if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
          showError('Image too large. Max size is 5MB.');
          continue;
        }
        const url = await uploadSkillzImage({
          uri: asset.uri,
          name: asset.fileName,
          type: asset.type,
        });
        setForm(f => ({...f, images: [...f.images, url].slice(0, MAX_SKILLZ_IMAGES)}));
      }
    } catch (err: any) {
      showError(skillzErrorMessage(err, 'Image upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const makeCover = (index: number) =>
    setForm(f => {
      const images = [...f.images];
      const [img] = images.splice(index, 1);
      return {...f, images: [img, ...images]};
    });

  const removeImage = (index: number) =>
    setForm(f => ({...f, images: f.images.filter((_, i) => i !== index)}));

  // ── Submit ──
  const submit = () => {
    setError('');
    const skills = [...form.skills];
    const leftover = skillInput.replace(/,+$/, '').trim();
    if (
      leftover &&
      skills.length < MAX_SKILLZ_TAGS &&
      !skills.some(s => s.toLowerCase() === leftover.toLowerCase())
    ) {
      skills.push(leftover);
    }
    const input: ServiceInput = {...form, skills};
    const invalid = validateInput(input);
    if (invalid) {
      showError(invalid);
      return;
    }
    const onError = (err: any) => showError(skillzErrorMessage(err, 'Could not save your Skillz'));

    if (isEdit && editId) {
      // Back to the detail/My Skillz screen we came from; the mutation invalidates its query.
      updateMutation.mutate(
        {id: editId, input},
        {
          onSuccess: () => {
            allowLeaveRef.current = true;
            navigation.goBack();
          },
          onError,
        },
      );
    } else {
      createMutation.mutate(input, {
        onSuccess: service => {
          allowLeaveRef.current = true;
          navigation.replace('SkillzDetail', {id: service._id});
        },
        onError,
      });
    }
  };

  const header = <ScreenHeader title={isEdit ? 'Edit Skillz' : 'New Skillz'} />;

  // ── Edit-mode gates ──
  if (isEdit && loadingExisting) {
    return (
      <View style={styles.container}>
        {header}
        <View style={[styles.content, {gap: 14}]}>
          <SkeletonText width="50%" height={22} />
          <SkeletonBox height={46} />
          <SkeletonBox height={46} />
          <SkeletonBox height={160} />
        </View>
      </View>
    );
  }

  // A failed load that is not a 404 (offline, 500) is not "not found": offer a retry.
  const loadStatus = (loadError as any)?.status;
  if (isEdit && !existing && loadFailed && loadStatus !== 404) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.locked}>
          <Icon name="wifi-off" size={40} color={Colors.textMuted} />
          <Text style={styles.lockedTitle}>Could not load this Skillz</Text>
          <TouchableOpacity
            style={[styles.submitBtn, {marginTop: Spacing.lg, flex: 0, paddingHorizontal: 24}]}
            onPress={() => refetchExisting()}>
            <Text style={styles.submitText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (isEdit && (!existing || String(existing.userId) !== String(user?.id))) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.locked}>
          <Icon name="lock" size={40} color={Colors.textMuted} />
          <Text style={styles.lockedTitle}>
            {!existing ? 'Skillz not found' : 'You can only edit your own Skillz'}
          </Text>
          <TouchableOpacity
            style={[styles.submitBtn, {marginTop: Spacing.lg, flex: 0, paddingHorizontal: 24}]}
            onPress={() => navigation.navigate('MySkillz')}>
            <Text style={styles.submitText}>Go to My Skillz</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const subOptions = form.category ? CATEGORIES[form.category] || [] : [];
  const titleBody = form.title.replace(TITLE_PREFIX, '');
  const priceNum = Number(form.price);
  const pricePreview =
    priceNum > 0 && (form.priceUnit !== 'custom' || form.customUnit.trim())
      ? formatServicePrice({
          price: priceNum,
          currency: form.currency,
          priceUnit: form.priceUnit,
          customUnit: form.customUnit.trim(),
        })
      : null;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {header}
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.pageTitle}>{isEdit ? 'Edit your Skillz' : 'Post a Skillz'}</Text>
          <Text style={styles.pageSub}>
            Describe the service you offer and what it costs. Posting is free — buyers will contact
            you in chat.
          </Text>

          {!!error && (
            <View style={styles.errorBanner}>
              <Icon name="alert-circle" size={16} color="#B91C1C" />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}

          {/* ── Overview ── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Overview</Text>

            <Text style={styles.label}>Skillz title</Text>
            <View style={styles.prefixRow}>
              <View style={styles.prefix}>
                <Text style={styles.prefixText}>I will</Text>
              </View>
              <TextInput
                style={[styles.input, styles.prefixInput]}
                value={titleBody}
                onChangeText={v => set('title', `I will ${v.replace(TITLE_PREFIX, '')}`)}
                maxLength={113}
                placeholder="build a responsive website for your business"
                placeholderTextColor={Colors.textMuted}
              />
            </View>
            <Text style={styles.hint}>
              {form.title.length}/120 · Say exactly what the buyer gets.
            </Text>

            <View style={styles.gap} />
            <SelectSheet
              label="Category"
              value={form.category}
              placeholder="Select a category"
              options={CATEGORY_OPTIONS}
              onChange={v => setForm(f => ({...f, category: v, subCategory: ''}))}
            />

            <View style={styles.gap} />
            {subOptions.length > 0 ? (
              <SelectSheet
                label="Subcategory"
                value={form.subCategory}
                placeholder="Select a subcategory"
                options={subOptions.map(s => ({value: s, label: s}))}
                onChange={v => set('subCategory', v)}
              />
            ) : (
              <>
                <Text style={styles.label}>Subcategory</Text>
                <TextInput
                  style={[styles.input, !form.category && {opacity: 0.5}]}
                  editable={!!form.category}
                  value={form.subCategory}
                  onChangeText={v => set('subCategory', v)}
                  placeholder={form.category ? 'Type your own' : 'Pick a category first'}
                  placeholderTextColor={Colors.textMuted}
                />
              </>
            )}

            <View style={styles.gap} />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              value={form.description}
              onChangeText={v => set('description', v)}
              multiline
              maxLength={5000}
              textAlignVertical="top"
              placeholder="What is included, how you work, what you need from the buyer, and what they will receive."
              placeholderTextColor={Colors.textMuted}
            />
            <Text style={styles.hint}>{form.description.length}/5000 · At least 30 characters.</Text>
          </View>

          {/* ── Pricing ── */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, {marginBottom: 0}]}>Pricing</Text>
              {!!pricePreview && (
                <View style={styles.previewChip}>
                  <Text style={styles.previewText}>{pricePreview}</Text>
                </View>
              )}
            </View>

            <View style={styles.row}>
              <View style={{flex: 1}}>
                <SelectSheet
                  label="Currency"
                  value={form.currency}
                  options={CURRENCY_OPTIONS}
                  onChange={v => set('currency', v as ServiceCurrency)}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.label}>Amount</Text>
                <TextInput
                  style={styles.input}
                  value={String(form.price)}
                  onChangeText={v => set('price', sanitizePrice(v))}
                  keyboardType="decimal-pad"
                  placeholder="500"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            </View>

            <View style={styles.gap} />
            <SelectSheet
              label="Charged"
              value={form.priceUnit}
              options={UNIT_OPTIONS}
              onChange={v => set('priceUnit', v as PriceUnit)}
            />

            {form.priceUnit === 'custom' && (
              <>
                <View style={styles.gap} />
                <Text style={styles.label}>Your unit</Text>
                <View style={styles.prefixRow}>
                  <View style={styles.prefix}>
                    <Text style={styles.prefixText} numberOfLines={1}>
                      {CURRENCY_SYMBOLS[form.currency]}
                      {form.price || '0'} /
                    </Text>
                  </View>
                  <TextInput
                    style={[styles.input, styles.prefixInput]}
                    value={form.customUnit}
                    onChangeText={v => set('customUnit', v)}
                    maxLength={40}
                    placeholder="per page · per video · per 1,000 words"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              </>
            )}

            <View style={styles.gap} />
            <Text style={styles.label}>Typical delivery time (optional)</Text>
            <TextInput
              style={styles.input}
              value={form.deliveryTime}
              onChangeText={v => set('deliveryTime', v)}
              maxLength={60}
              placeholder="e.g. 3 days, 1–2 weeks, same day"
              placeholderTextColor={Colors.textMuted}
            />
          </View>

          {/* ── Tags ── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tools & tags</Text>
            <View style={styles.tagBox}>
              {form.skills.map(tag => (
                <View key={tag} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                  <TouchableOpacity
                    onPress={() => removeSkill(tag)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove tag ${tag}`}>
                    <Icon name="x" size={13} color={Colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              ))}
              {form.skills.length < MAX_SKILLZ_TAGS && (
                <TextInput
                  style={styles.tagInput}
                  value={skillInput}
                  onChangeText={onSkillChange}
                  onSubmitEditing={() => addSkill(skillInput)}
                  onBlur={() => addSkill(skillInput)}
                  onKeyPress={({nativeEvent}) => {
                    if (nativeEvent.key === 'Backspace' && !skillInput && form.skills.length) {
                      removeSkill(form.skills[form.skills.length - 1]);
                    }
                  }}
                  blurOnSubmit={false}
                  returnKeyType="done"
                  placeholder={form.skills.length ? 'Add more…' : 'React, Figma, WordPress… press Enter'}
                  placeholderTextColor={Colors.textMuted}
                />
              )}
            </View>
            <Text style={styles.hint}>Up to {MAX_SKILLZ_TAGS}. Buyers can search by these.</Text>
          </View>

          {/* ── Images ── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Images <Text style={styles.optional}>(optional, up to {MAX_SKILLZ_IMAGES})</Text>
            </Text>
            <Text style={[styles.hint, {marginTop: 0, marginBottom: Spacing.md}]}>
              The first image is the cover shown in search results. JPG, PNG, WEBP or GIF, max 5MB each.
            </Text>
            <View style={styles.imageGrid}>
              {form.images.map((url, i) => (
                <View key={url + i} style={styles.imageTile}>
                  <Image source={{uri: resolveMediaUrl(url)}} style={styles.tileImage} resizeMode="cover" />
                  {i === 0 && (
                    <View style={styles.coverBadge}>
                      <Text style={styles.coverBadgeText}>Cover</Text>
                    </View>
                  )}
                  <View style={styles.tileActions}>
                    {i !== 0 && (
                      <TouchableOpacity style={styles.tileBtn} onPress={() => makeCover(i)} hitSlop={8}>
                        <Text style={styles.tileBtnText}>Make cover</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.tileBtn, styles.tileIconBtn]}
                      onPress={() => removeImage(i)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove image ${i + 1}`}>
                      <Icon name="trash-2" size={13} color={Colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              {form.images.length < MAX_SKILLZ_IMAGES && (
                <TouchableOpacity
                  style={[styles.imageTile, styles.addTile]}
                  onPress={pickImages}
                  disabled={uploading}>
                  {uploading ? (
                    <>
                      <ActivityIndicator color={Colors.accentNavy} />
                      <Text style={styles.addTileText}>Uploading…</Text>
                    </>
                  ) : (
                    <>
                      <Icon name="image" size={24} color={Colors.textSecondary} />
                      <Text style={styles.addTileText}>Add image</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        </ScrollView>

        {/* ── Actions ── */}
        <View style={styles.actionBar}>
          <View style={styles.actionInner}>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()} disabled={saving}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitBtn, (saving || uploading) && {opacity: 0.6}]}
            onPress={submit}
            disabled={saving || uploading}>
            {saving ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <Text style={styles.submitText}>{isEdit ? 'Save changes' : 'Publish Skillz'}</Text>
            )}
          </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  // Centred and capped on tablets so the form stays readable.
  content: {
    padding: Spacing.base,
    paddingBottom: Spacing['2xl'],
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  pageTitle: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy},
  pageSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 19,
  },

  errorBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginTop: Spacing.base,
  },
  errorBannerText: {fontFamily: Fonts.family, flex: 1, color: '#B91C1C', fontSize: Typography.sm},

  section: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.base,
    marginTop: Spacing.base,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  optional: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.regular, color: Colors.textSecondary},
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 6,
  },
  hint: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 6},
  gap: {height: Spacing.base},
  row: {flexDirection: 'row', gap: Spacing.sm},
  input: {
    fontFamily: Fonts.family,
    minHeight: 46,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: Typography.sm,
    color: Colors.text,
    backgroundColor: Colors.white,
  },
  textarea: {minHeight: 160},
  prefixRow: {flexDirection: 'row'},
  prefix: {
    justifyContent: 'center',
    maxWidth: '45%',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.primaryMid,
    borderWidth: 1,
    borderRightWidth: 0,
    borderColor: Colors.inputBorder,
    borderTopLeftRadius: BorderRadius.sm,
    borderBottomLeftRadius: BorderRadius.sm,
  },
  prefixText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textSecondary},
  prefixInput: {flex: 1, minWidth: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0},
  previewChip: {
    backgroundColor: Colors.accentNavyGlow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    flexShrink: 1,
  },
  previewText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.accentNavy},

  tagBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.sm,
    padding: 8,
    minHeight: 46,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryMid,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  tagText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.medium, color: Colors.text},
  tagInput: {
    fontFamily: Fonts.family,
    flexGrow: 1,
    minWidth: 140,
    fontSize: Typography.sm,
    color: Colors.text,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },

  imageGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm},
  imageTile: {
    width: '48.5%',
    aspectRatio: 16 / 10,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    backgroundColor: Colors.primaryMid,
  },
  tileImage: {width: '100%', height: '100%'},
  coverBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: Colors.accentNavy,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  coverBadgeText: {fontFamily: Fonts.family, color: Colors.white, fontSize: 10, fontWeight: Typography.semibold},
  tileActions: {position: 'absolute', bottom: 6, right: 6, flexDirection: 'row', gap: 6},
  tileBtn: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 8,
    height: 30,
    borderRadius: BorderRadius.xs,
    justifyContent: 'center',
  },
  tileIconBtn: {width: 30, paddingHorizontal: 0, alignItems: 'center'},
  tileBtnText: {fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.semibold, color: Colors.accentNavy},
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.gray300,
    backgroundColor: Colors.white,
  },
  addTileText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.medium, color: Colors.textSecondary},

  locked: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl},
  lockedTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: Spacing.md,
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
  actionInner: {flexDirection: 'row', gap: Spacing.sm, width: '100%', maxWidth: 640, alignSelf: 'center'},
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.gray300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textSecondary},
  submitBtn: {
    flex: 2,
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.white},
});
