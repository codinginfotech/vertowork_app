/**
 * Settings → Account & Privacy → Delete my account.
 *
 * Same rules and wording as the website (AccountPrivacySection) and its public
 * /delete-account page: the server first says what must be settled, then the
 * person types DELETE.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import ScreenHeader from '../../components/common/ScreenHeader';
import { deleteAccount, getDeleteAccountCheck } from '../../api/safetyApi';
import { WEB_BASE_URL } from '../../config/env';
import { useAuthStore } from '../../store/authStore';
import { BorderRadius, Colors, Fonts, Spacing, Typography } from '../../theme';
import { apiErrorMessage } from '../../utils/errors';

const CONFIRM_WORD = 'DELETE';
const SUPPORT_EMAIL = 'support@vertowork.com';

const WHAT_HAPPENS = [
  'Delete your profile, portfolio, resume videos, Skillz listings and uploaded documents',
  'Close your unassigned job posts and withdraw pending proposals',
  "Sign you out everywhere. You won't be able to sign in again",
];

const LEAVING_REASONS = [
  'I found work or talent elsewhere',
  "I don't use VertoWork any more",
  'I have privacy concerns',
  'I had a bad experience',
  'Other',
];

const openLink = (url: string) =>
  Linking.openURL(url).catch(() => Alert.alert('Could not open', url));

export default function DeleteAccountScreen() {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { user, clearAuth } = useAuthStore();

  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  // Never from cache: jobs or a wallet balance may have changed since last time.
  const check = useQuery({
    queryKey: ['delete-account-check', user?.id],
    queryFn: getDeleteAccountCheck,
    staleTime: 0,
    gcTime: 0,
  });

  const confirmed = confirmation.trim() === CONFIRM_WORD;

  const handleDelete = async () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await deleteAccount(confirmation.trim(), reason);
    } catch (err: any) {
      setDeleting(false);
      setError(apiErrorMessage(err, "We couldn't delete your account. Please try again."));
      // 409: something to settle turned up after the first check. Show it.
      if (err?.status === 409) check.refetch();
      return;
    }
    await clearAuth();
    Alert.alert('Account deleted', 'Your VertoWork account has been deleted and you have been signed out.');
  };

  const renderBody = () => {
    if (check.isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={Colors.accent} />
          <Text style={styles.body}>Checking your account…</Text>
        </View>
      );
    }

    if (check.isError || !check.data) {
      return (
        <View style={styles.card}>
          <Text style={styles.body}>
            {apiErrorMessage(check.error, "We couldn't check your account. Please try again.")}
          </Text>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => check.refetch()} accessibilityRole="button">
            <Text style={styles.secondaryText}>{check.isFetching ? 'Checking…' : 'Try again'}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (!check.data.canDelete) {
      return (
        <View style={styles.card}>
          <Text style={styles.heading}>Before you can delete your account:</Text>
          {check.data.blockers.map(b => (
            <View key={b.code} style={styles.blocker}>
              <Icon name="alert-triangle" size={16} color={Colors.accentDark} style={styles.rowIcon} />
              <Text style={styles.blockerText}>{b.message}</Text>
            </View>
          ))}
          <Text style={[styles.body, styles.gapTop]}>
            Need help? Email{' '}
            <Text style={styles.link} onPress={() => openLink(`mailto:${SUPPORT_EMAIL}`)}>
              {SUPPORT_EMAIL}
            </Text>
          </Text>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => check.refetch()} accessibilityRole="button">
            <Text style={styles.secondaryText}>{check.isFetching ? 'Checking…' : 'Check again'}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <>
        <View style={styles.card}>
          <Text style={styles.heading}>This will permanently:</Text>
          {WHAT_HAPPENS.map(line => (
            <View key={line} style={styles.row}>
              <Icon name="x" size={16} color={Colors.error} style={styles.rowIcon} />
              <Text style={styles.rowText}>{line}</Text>
            </View>
          ))}
          <Text style={[styles.body, styles.gapTop]}>
            Payment, invoice and dispute records are kept as required by law, without your profile. Messages you sent
            stay visible to the people you sent them to, shown as “Deleted user”.
          </Text>
          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => openLink(`${WEB_BASE_URL}/delete-account`)}
            accessibilityRole="link">
            <Text style={styles.link}>What gets deleted</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>Why are you leaving? (optional)</Text>
          {LEAVING_REASONS.map(r => {
            const selected = reason === r;
            return (
              <TouchableOpacity
                key={r}
                style={styles.reason}
                onPress={() => setReason(selected ? '' : r)}
                disabled={deleting}
                accessibilityRole="radio"
                accessibilityState={{ selected }}>
                <Icon
                  name={selected ? 'check-circle' : 'circle'}
                  size={18}
                  color={selected ? Colors.accent : Colors.textMuted}
                />
                <Text style={styles.reasonText}>{r}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>
            Type <Text style={styles.confirmWord}>{CONFIRM_WORD}</Text> to confirm
          </Text>
          <TextInput
            style={styles.input}
            value={confirmation}
            onChangeText={setConfirmation}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            editable={!deleting}
            accessibilityLabel={`Type ${CONFIRM_WORD} to confirm`}
          />
          {!!error && <Text style={styles.error}>{error}</Text>}
          <TouchableOpacity
            style={[styles.deleteBtn, (!confirmed || deleting) && styles.disabled]}
            onPress={handleDelete}
            disabled={!confirmed || deleting}
            accessibilityRole="button"
            accessibilityState={{ disabled: !confirmed || deleting }}>
            {deleting ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Text style={styles.deleteText}>Delete account</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.goBack()}
            disabled={deleting}
            accessibilityRole="button">
            <Text style={styles.secondaryText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="Delete my account" applyTopInset={false} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, width >= 600 && styles.wide]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.intro}>
            Permanently delete your VertoWork account{user?.email ? ` (${user.email})` : ''} and personal data. This
            can't be undone.
          </Text>
          {renderBody()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const text = { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20 };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.primaryLight },
  flex: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  wide: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  centered: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  intro: { ...text, color: Colors.text },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.lg,
  },
  heading: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  body: text,
  gapTop: { marginTop: Spacing.sm },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  rowIcon: { marginTop: 2 },
  rowText: { ...text, flex: 1, color: Colors.text },
  blocker: {
    flexDirection: 'row',
    gap: 10,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#fff7ed',
  },
  blockerText: { ...text, flex: 1, color: Colors.text },
  linkBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { ...text, color: Colors.accentDark, textDecorationLine: 'underline' },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  reasonText: { ...text, flex: 1, color: Colors.text },
  confirmWord: { color: Colors.error, fontWeight: Typography.bold },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
  },
  error: { ...text, color: Colors.error, marginTop: Spacing.sm },
  deleteBtn: {
    minHeight: 48,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
  deleteText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  secondaryBtn: { minHeight: 44, marginTop: Spacing.sm, alignItems: 'center', justifyContent: 'center' },
  secondaryText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
});
