import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import ClientHeader from '../../components/common/ClientHeader';
import { useCreateJobDraft, useUpdateJobDraft } from '../../hooks/useProfile';
import { CATEGORIES, CATEGORY_NAMES } from '../../constants/categories';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { centeredContent, useResponsiveLayout, MAX_CONTENT_WIDTH } from './responsiveLayout';
import { apiErrorMessage } from '../../utils/errors';

// A plain number (optionally with paise) — "1,000", "5..0" or pasted text would
// otherwise reach the server as NaN/null.
const isNumericBudget = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim());

export default function PostJobScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { draftData, initialStep } = route.params || {};
  const { width } = useResponsiveLayout();
  // Footer spans the screen (top border) but its buttons line up with the centred content.
  const footerPadX = Math.max(Spacing.lg, (width - MAX_CONTENT_WIDTH) / 2 + Spacing.lg);

  // "Post Job" on a complete draft opens straight at review (step 5).
  const draftComplete = !!(
    draftData?.category &&
    draftData?.subCategory &&
    draftData?.title &&
    draftData?.description &&
    draftData?.skills?.length &&
    isNumericBudget(String(draftData?.budget ?? '')) &&
    Number(draftData.budget) >= 500
  );
  const [step, setStep] = useState(initialStep === 5 && draftComplete ? 5 : 1);
  const [loading, setLoading] = useState(false);

  // Form States
  const [title, setTitle] = useState(draftData?.title || '');
  const [description, setDescription] = useState(draftData?.description || '');
  const [category, setCategory] = useState(draftData?.category || '');
  const [subCategory, setSubCategory] = useState(draftData?.subCategory || '');
  const [skillsText, setSkillsText] = useState(draftData?.skills?.join(', ') || '');
  const [budget, setBudget] = useState(draftData?.budget ? String(draftData.budget) : '');
  const [duration, setDuration] = useState(draftData?.projectDuration || 'Less than 1 month');
  const [expLevel, setExpLevel] = useState(draftData?.experienceLevel || 'Entry');
  const [paymentOption, setPaymentOption] = useState<'pay_now' | 'pay_later' | 'pay_wallet'>('pay_now');

  const createDraft = useCreateJobDraft();
  // Posting from a client account tags the job with it (website: ?businessId=).
  const activeBusinessId = useActiveBusinessPageId();
  const businessPageId: string | undefined = draftData?.businessPageId || activeBusinessId;
  const updateDraft = useUpdateJobDraft();

  // Same fixed taxonomy as the website's post-page (constants/categories.ts).
  const subcategories = category ? CATEGORIES[category] || [] : [];
  const isOtherCategory = category === 'Other';

  // Android back / header back: confirm before throwing away entered data.
  const initialRef = useRef({ title, description, category, subCategory, skillsText, budget, duration, expLevel });
  const allowLeaveRef = useRef(false);
  const current = { title, description, category, subCategory, skillsText, budget, duration, expLevel };
  const isDirty = (Object.keys(current) as (keyof typeof current)[]).some(
    k => current[k] !== initialRef.current[k],
  );
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e: any) => {
        // Not focused: the stack is being popped from a later screen (e.g. after payment).
        if (allowLeaveRef.current || !isDirty || !navigation.isFocused()) return;
        e.preventDefault();
        Alert.alert('Discard job post?', 'You have unsaved changes. Leave without saving them?', [
          { text: 'Keep Editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation, isDirty],
  );

  const handleNext = () => {
    if (step === 1 && !category) {
      Alert.alert('Required Fields', 'Please select a category.');
      return;
    }
    if (step === 1 && !subCategory.trim()) {
      Alert.alert('Required Fields', isOtherCategory ? 'Please enter a subcategory.' : 'Please select a subcategory.');
      return;
    }
    if (step === 2 && (!title.trim() || !description.trim())) {
      Alert.alert('Required Fields', 'Please fill in the title and description.');
      return;
    }
    if (step === 3 && !skillsText.split(',').some((s: string) => s.trim())) {
      Alert.alert('Required Fields', 'Please add at least one skill.');
      return;
    }
    if (step === 4 && !budget.trim()) {
      Alert.alert('Required Fields', 'Please specify a budget.');
      return;
    }
    // The API rejects anything under ₹500 ("Minimum budget is ₹500"), and the
    // website states the same rule on its budget field. Catch it here so the
    // client is not sent all the way to checkout before being refused.
    if (step === 4 && !isNumericBudget(budget)) {
      Alert.alert('Invalid Budget', 'Please enter the budget as a number, e.g. 1500.');
      return;
    }
    if (step === 4 && Number(budget) < 500) {
      Alert.alert('Budget Too Low', 'Minimum budget is ₹500.');
      return;
    }
    setStep(prev => prev + 1);
  };

  const handlePrev = () => {
    setStep(prev => Math.max(1, prev - 1));
  };

  const getPayload = () => {
    const parsedSkills = skillsText
      .split(',')
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);

    return {
      title,
      description,
      category,
      subCategory: subCategory.trim(),
      skills: parsedSkills,
      budget: isNumericBudget(budget) ? Number(budget) : undefined,
      projectDuration: duration,
      experienceLevel: expLevel,
      paymentOption,
      ...(businessPageId ? { businessPageId } : {}),
    };
  };

  const handleSaveDraft = async () => {
    if (loading) return;
    // The server refuses a draft without one ("Title is required to save draft").
    if (!title.trim()) {
      Alert.alert('Title Required', 'Please enter a job title before saving a draft.');
      return;
    }
    setLoading(true);
    try {
      // Jobs posted from the app are INR (see handlePostJob); say so on drafts too.
      const payload = { ...getPayload(), currency: 'INR' };
      if (draftData?._id) {
        await updateDraft.mutateAsync({
          draftId: draftData._id,
          data: payload,
        });
      } else {
        await createDraft.mutateAsync(payload);
      }
      Alert.alert('Success', 'Job draft saved successfully.');
      allowLeaveRef.current = true;
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Error', apiErrorMessage(err, 'Failed to save draft.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePostJob = async () => {
    setLoading(true);
    try {
      const payload = getPayload();

      // Do NOT create a draft here. /api/jobs/payment/create already inserts the
      // job with isDraft:true (status "payment_pending") and flips it live on
      // verify — so saving our own draft as well made a posted job show up
      // twice, once as a stray draft. The website only writes a draft when the
      // user explicitly taps "Save Draft".
      navigation.navigate('ClientPayment', {
        jobPayload: {
          ...payload,
          currency: 'INR',
          payLater: paymentOption === 'pay_later',
          isFeatured: false,
        },
        budget: Number(budget),
        paymentOption,
        // Only pass an existing draft so it can be cleaned up once the real
        // job exists; posting fresh creates no draft at all.
        draftId: draftData?._id,
      });

    } catch (err: any) {
      console.log('Error starting job post:', err);
      Alert.alert('Error', apiErrorMessage(err, 'Failed to start job posting. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ClientHeader
        title={draftData?._id ? 'Edit Job Draft' : 'Post a Job'}
        showBack={true}
        showMenu={false}
        rightExtra={
          <TouchableOpacity style={styles.saveDraftHeaderBtn} onPress={handleSaveDraft} disabled={loading} accessibilityRole="button">
            <Text style={styles.saveDraftHeaderBtnText} numberOfLines={1}>Save Draft</Text>
          </TouchableOpacity>
        }
      />

      {/* Progress Indicators */}
      <View style={styles.progressRow}>
        {[1, 2, 3, 4, 5].map(s => (
          <View
            key={s}
            style={[
              styles.progressSegment,
              s <= step && styles.progressSegmentActive,
            ]}
          />
        ))}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, centeredContent]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {step === 1 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>1. Choose Category</Text>
            <Text style={styles.stepSubtitle}>Select the field that best describes your project.</Text>

            <View>
              <Text style={styles.fieldLabel}>Main Category</Text>
              <View style={styles.dropdownWrap}>
                <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                  {CATEGORY_NAMES.map(name => (
                    <TouchableOpacity
                      key={name}
                      style={[styles.dropdownItem, category === name && styles.dropdownItemActive]}
                      onPress={() => {
                        if (name !== category) setSubCategory('');
                        setCategory(name);
                      }}>
                      <Text style={[styles.itemText, category === name && styles.itemTextActive]}>{name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Subcategory</Text>
              {!category ? (
                <Text style={styles.stepSubtitle}>Select category first</Text>
              ) : isOtherCategory ? (
                <TextInput
                  style={styles.textInput}
                  value={subCategory}
                  onChangeText={setSubCategory}
                  maxLength={100}
                  placeholder="Type your subcategory"
                  placeholderTextColor={Colors.textMuted}
                />
              ) : (
                <View style={styles.dropdownWrap}>
                  <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                    {subcategories.map(sub => (
                      <TouchableOpacity
                        key={sub}
                        style={[styles.dropdownItem, subCategory === sub && styles.dropdownItemActive]}
                        onPress={() => setSubCategory(sub)}>
                        <Text style={[styles.itemText, subCategory === sub && styles.itemTextActive]}>{sub}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          </View>
        )}

        {step === 2 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>2. Job Title & Description</Text>
            <Text style={styles.stepSubtitle}>Provide a descriptive title and details of the job tasks.</Text>

            <Text style={styles.fieldLabel}>Job Title</Text>
            <TextInput
              placeholder="e.g. Build a landing page in React Native"
              placeholderTextColor={Colors.textMuted}
              value={title}
              onChangeText={setTitle}
              style={styles.textInput}
            />

            <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Describe the Scope of Work</Text>
            <TextInput
              placeholder="Detail the deliverables, responsibilities, and required outcomes..."
              placeholderTextColor={Colors.textMuted}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={6}
              style={[styles.textInput, styles.textArea]}
            />
          </View>
        )}

        {step === 3 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>3. Skills Required</Text>
            <Text style={styles.stepSubtitle}>Enter required programming languages, tools, or domain knowledge.</Text>

            <Text style={styles.fieldLabel}>Skills (separated by commas)</Text>
            <TextInput
              placeholder="e.g. React Native, TypeScript, Node.js, Redux"
              placeholderTextColor={Colors.textMuted}
              value={skillsText}
              onChangeText={setSkillsText}
              style={styles.textInput}
            />
          </View>
        )}

        {step === 4 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>4. Scope & Budget</Text>
            <Text style={styles.stepSubtitle}>Specify the project variables: rates, durations, and level.</Text>

            <Text style={styles.fieldLabel}>Project Budget (INR)</Text>
            <TextInput
              placeholder="e.g. 500"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numeric"
              value={budget}
              onChangeText={setBudget}
              style={styles.textInput}
            />

            <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Estimated Duration</Text>
            <View style={styles.optionRow}>
              {['Less than 1 month', '1-3 months', '3+ months'].map(d => (
                <TouchableOpacity
                  key={d}
                  style={[styles.optionChip, duration === d && styles.optionChipActive]}
                  onPress={() => setDuration(d)}>
                  <Text style={[styles.optionText, duration === d && styles.optionTextActive]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Required Experience Level</Text>
            <View style={styles.optionRow}>
              {['Entry', 'Intermediate', 'Expert'].map(el => (
                <TouchableOpacity
                  key={el}
                  style={[styles.optionChip, expLevel === el && styles.optionChipActive]}
                  onPress={() => setExpLevel(el)}>
                  <Text style={[styles.optionText, expLevel === el && styles.optionTextActive]}>{el}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {step === 5 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>5. Review & Payment Method</Text>
            <Text style={styles.stepSubtitle}>Choose how you want to fund this job contract.</Text>

            <View style={styles.reviewSummary}>
              <Text style={styles.summaryTitle}>{title || 'Untitled Job Post'}</Text>
              <Text style={styles.summarySub}>{category}{subCategory ? ` · ${subCategory}` : ''}</Text>
              <Text style={styles.summaryBudget}>Budget: ₹{Number(budget || 0).toLocaleString('en-IN')}</Text>
            </View>

            <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Payment Terms</Text>

            <TouchableOpacity
              style={[styles.payOptionCard, paymentOption === 'pay_now' && styles.payOptionCardActive]}
              onPress={() => setPaymentOption('pay_now')}>
              <View style={styles.payOptionHeader}>
                <View style={[styles.radioCircle, paymentOption === 'pay_now' && styles.radioCircleSelected]}>
                  {paymentOption === 'pay_now' && <View style={styles.radioDot} />}
                </View>
                <Text style={styles.payOptionName}>Pay Now</Text>
              </View>
              <Text style={styles.payOptionDesc}>Fund the entire milestone budget immediately using card or UPI.</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.payOptionCard, paymentOption === 'pay_later' && styles.payOptionCardActive]}
              onPress={() => setPaymentOption('pay_later')}>
              <View style={styles.payOptionHeader}>
                <View style={[styles.radioCircle, paymentOption === 'pay_later' && styles.radioCircleSelected]}>
                  {paymentOption === 'pay_later' && <View style={styles.radioDot} />}
                </View>
                <Text style={styles.payOptionName}>Pay Later</Text>
              </View>
              <Text style={styles.payOptionDesc}>Publish the job listing now. You must fund the milestones before assigning the contract.</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.payOptionCard, paymentOption === 'pay_wallet' && styles.payOptionCardActive]}
              onPress={() => setPaymentOption('pay_wallet')}>
              <View style={styles.payOptionHeader}>
                <View style={[styles.radioCircle, paymentOption === 'pay_wallet' && styles.radioCircleSelected]}>
                  {paymentOption === 'pay_wallet' && <View style={styles.radioDot} />}
                </View>
                <Text style={styles.payOptionName}>Pay Using Wallet</Text>
              </View>
              <Text style={styles.payOptionDesc}>Deduct the milestone budget plus the 2% platform fee from your wallet balance instantly.</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Footer Navigation */}
      <View style={[styles.footer, { paddingHorizontal: footerPadX }]}>
        {step > 1 ? (
          <TouchableOpacity style={styles.backBtn} onPress={handlePrev} disabled={loading}>
            <Text style={styles.backBtnText}>Back</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ flex: 1 }} />
        )}

        {step < 5 ? (
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext} disabled={loading}>
            <Text style={styles.nextBtnText} numberOfLines={1}>Continue</Text>
            <Icon name="arrow-right" size={14} color={Colors.white} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.postBtn} onPress={handlePostJob} disabled={loading}>
            {loading ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <>
                <Text style={styles.postBtnText} numberOfLines={2}>Proceed to Payment</Text>
                <Icon name="check-circle" size={14} color={Colors.white} />
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  flex: {
    flex: 1,
  },
  saveDraftHeaderBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
  },
  saveDraftHeaderBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accent,
    fontWeight: Typography.semibold,
  },
  progressRow: {
    flexDirection: 'row',
    height: 4,
    backgroundColor: Colors.gray100,
  },
  progressSegment: {
    flex: 1,
    height: '100%',
    backgroundColor: Colors.gray200,
  },
  progressSegmentActive: {
    backgroundColor: Colors.accent,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  stepContainer: {
    flex: 1,
  },
  stepTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  stepSubtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  fieldLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  dropdownWrap: {
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primaryLight,
    maxHeight: 180,
  },
  dropdownScroll: {
    padding: Spacing.xs,
  },
  dropdownItem: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  dropdownItemActive: {
    backgroundColor: Colors.accentGlow,
  },
  itemText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  itemTextActive: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.semibold,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    height: 48,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    backgroundColor: Colors.primaryLight,
  },
  textArea: {
    height: 120,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
    textAlignVertical: 'top',
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  optionChip: {
    minHeight: 40,
    justifyContent: 'center',
    maxWidth: '100%',
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    backgroundColor: Colors.white,
  },
  optionChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentGlow,
  },
  optionText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  optionTextActive: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.semibold,
  },
  reviewSummary: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  summaryTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  summarySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  summaryBudget: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.accent,
    marginTop: 6,
  },
  payOptionCard: {
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.white,
  },
  payOptionCardActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentGlow,
  },
  payOptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  payOptionName: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  payOptionDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    paddingLeft: 26,
    lineHeight: 16,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioCircleSelected: {
    borderColor: Colors.accent,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  backBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  nextBtn: {
    flex: 2,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accentNavy,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  nextBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  postBtn: {
    flex: 2,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  postBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
});
