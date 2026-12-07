/**
 * Create a client account (website: /create-business-page). Same rules:
 * only accounts signed up as freelancers, only from freelancer mode, a unique
 * name of at least 2 characters that can't be changed later, and the plan
 * limit (Basic: the default Client account only; Plus: more). Opening the new
 * account switches to client mode in it.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useAccountSwitch, useBusinessPages } from '../../hooks/useAccount';
import { checkBusinessPageName, createBusinessPage } from '../../api/accountApi';
import { apiErrorText } from '../../api/agencyApi';

const WHY = [
  { icon: 'briefcase', title: 'Post Jobs & Hire Top Talent', desc: 'Access a wide pool of skilled professionals.' },
  { icon: 'award', title: 'Build Your Brand', desc: 'Establish your business identity and reputation.' },
  { icon: 'trending-up', title: 'Manage Projects Efficiently', desc: 'Organize jobs, proposals, and team communication.' },
  { icon: 'shield', title: 'All From One Account', desc: 'Switch between your freelancer account and client accounts anytime.' },
];

export default function CreateBusinessPageScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const { switchAccount, switching } = useAccountSwitch();
  // Set once the account exists, so a failed switch is retried without creating it again.
  const [created, setCreated] = useState<{ _id: string; name: string } | null>(null);
  const isFreelancerSignup = user?.accountRole === 'freelancer';
  const inFreelancerMode = user?.role === 'freelancer';

  const { data: pagesData } = useBusinessPages(isFreelancerSignup);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [isUnique, setIsUnique] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const count = pagesData?.businessPages.length ?? 0;
  const limit = pagesData?.limit ?? 0;
  const atLimit = !!pagesData && count >= limit;

  // Real-time name check, as on the website.
  useEffect(() => {
    const n = name.trim();
    if (n.length < 2) {
      setIsUnique(null);
      setChecking(false);
      return;
    }
    // A reply for an older name must not overwrite the result for this one.
    let stale = false;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const unique = await checkBusinessPageName(n);
        if (!stale) setIsUnique(unique);
      } catch {
        if (!stale) setIsUnique(null);
      } finally {
        if (!stale) setChecking(false);
      }
    }, 500);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [name]);

  const submit = async () => {
    setError('');
    if (submitting) return;
    if (!created) {
      if (name.trim().length < 2) return setError('Name must be at least 2 characters.');
      if (isUnique === false) return setError('This name is already taken.');
    }
    setSubmitting(true);
    try {
      let page = created;
      if (!page) {
        const res = await createBusinessPage(name.trim());
        page = { _id: res._id, name: res.name };
        setCreated(page);
        queryClient.invalidateQueries({ queryKey: ['business-pages'] });
      }
      // The website opens the new account's dashboard, in client mode.
      const ok = await switchAccount({ kind: 'client', businessPage: page }, page._id);
      if (!ok) {
        setError(`Your client account "${page.name}" was created, but we couldn't open it. Tap "Open Client Account" to try again.`);
      }
    } catch (err) {
      setError(apiErrorText(err, 'Something went wrong.'));
    } finally {
      setSubmitting(false);
    }
  };

  const blocked = !isFreelancerSignup
    ? 'Client accounts are created from a freelancer account.'
    : !inFreelancerMode
      ? 'Switch to your freelancer account to create a client account.'
      : '';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-left" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>New Client Account</Text>
        <View style={{ width: 22 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.h1}>Create Your</Text>
          <Text style={[styles.h1, { color: Colors.accent }]}>Client Account</Text>
          <Text style={styles.lead}>Set up a separate client account and start posting jobs, hiring talent, and growing your team.</Text>

          {blocked ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{blocked}</Text>
              {isFreelancerSignup && (
                <TouchableOpacity
                  style={[styles.submit, { marginTop: Spacing.md }]}
                  disabled={!!switching}
                  onPress={() => switchAccount({ kind: 'freelancer' })}>
                  {switching ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.submitText}>Switch to Freelancer</Text>}
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <>
              {pagesData && (
                <View style={styles.usage}>
                  <Text style={styles.usageText}>
                    Client accounts: <Text style={styles.usageCount}>{count + 1} / {limit + 1}</Text>
                    {atLimit && <Text style={{ color: Colors.accentDark }}> — Limit reached. Upgrade to Plus for more.</Text>}
                  </Text>
                </View>
              )}

              <Text style={styles.label}>Client Account Name</Text>
              <TextInput
                value={name}
                onChangeText={t => {
                  setName(t);
                  setError('');
                }}
                placeholder="Enter unique client account name"
                placeholderTextColor={Colors.textMuted}
                editable={!submitting && !atLimit && !created}
                maxLength={200}
                style={[styles.input, atLimit && { opacity: 0.5 }]}
              />
              <View style={styles.hintRow}>
                <Text style={styles.hint}>This name must be unique and cannot be changed later.</Text>
                {checking ? (
                  <Text style={styles.hint}>Checking...</Text>
                ) : isUnique === true ? (
                  <Text style={[styles.hint, { color: Colors.success }]}>✓ Name is available</Text>
                ) : isUnique === false ? (
                  <Text style={[styles.hint, { color: Colors.error }]}>✗ Name already taken</Text>
                ) : null}
              </View>

              {!!error && <Text style={styles.error}>{error}</Text>}

              <TouchableOpacity
                style={[styles.submit, (submitting || (!created && (!name.trim() || atLimit))) && styles.submitDisabled]}
                disabled={submitting || (!created && (!name.trim() || atLimit)) || !!switching}
                onPress={submit}>
                {submitting || switching ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.submitText}>{created ? 'Open Client Account' : 'Create New Client Account'}</Text>
                )}
              </TouchableOpacity>
            </>
          )}

          <Text style={styles.h2}>Why create a client account?</Text>
          {WHY.map(w => (
            <View key={w.title} style={styles.why}>
              <View style={styles.whyIcon}>
                <Icon name={w.icon} size={18} color={Colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.whyTitle}>{w.title}</Text>
                <Text style={styles.whyDesc}>{w.desc}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const formStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  topTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text },
  content: { padding: Spacing.lg, paddingBottom: Spacing['4xl'] },
  h1: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.extrabold, color: Colors.accentNavy },
  h2: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text, marginTop: Spacing['2xl'], marginBottom: Spacing.md },
  lead: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: Spacing.sm, marginBottom: Spacing.lg, lineHeight: 20 },
  label: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 6, marginTop: Spacing.md },
  input: {
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
  },
  hintRow: { marginTop: 6, gap: 2 },
  hint: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500 },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    backgroundColor: '#FEF2F2',
    padding: Spacing.sm,
    borderRadius: 8,
    marginTop: Spacing.md,
  },
  submit: { backgroundColor: Colors.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.lg },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  notice: { backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.gray200, borderRadius: 12, padding: Spacing.md },
  noticeText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  usage: { backgroundColor: Colors.primaryLight, borderRadius: 10, padding: Spacing.sm, marginBottom: Spacing.sm },
  usageText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  usageCount: { fontWeight: Typography.bold, color: Colors.text },
  why: { flexDirection: 'row', gap: 12, marginBottom: Spacing.md },
  whyIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.accentGlow, alignItems: 'center', justifyContent: 'center' },
  whyTitle: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.text },
  whyDesc: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500, marginTop: 2 },
});

const styles = formStyles;
