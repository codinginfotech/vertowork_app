/**
 * Small shared pieces of the agency screens (website: agency-dashboard/components/TeamUi.tsx).
 */
import React from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { resolveFileUrl } from '../../utils/chatMessages';
import type { AgencyRole } from '../../api/agencyApi';

export function Dialog({
  visible,
  title,
  onClose,
  busy,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? undefined : onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.dialog}>
          <Text style={styles.dialogTitle}>{title}</Text>
          <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Btn({
  label,
  onPress,
  kind = 'accent',
  disabled,
  loading,
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'accent' | 'secondary' | 'danger' | 'plain';
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg: Record<string, ViewStyle> = {
    accent: { backgroundColor: Colors.accent },
    secondary: { backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray300 },
    danger: { backgroundColor: Colors.error },
    plain: { backgroundColor: Colors.gray100 },
  };
  const fg: Record<string, TextStyle> = {
    accent: { color: Colors.white },
    secondary: { color: Colors.text },
    danger: { color: Colors.white },
    plain: { color: Colors.text },
  };
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[styles.btn, small && styles.btnSmall, bg[kind], (disabled || loading) && { opacity: 0.55 }, style]}>
      {loading ? (
        <ActivityIndicator size="small" color={kind === 'accent' || kind === 'danger' ? Colors.white : Colors.accent} />
      ) : (
        <Text style={[styles.btnText, small && { fontSize: Typography.xs }, fg[kind]]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

export function MemberAvatar({ name, photo, size = 36 }: { name: string; photo?: string | null; size?: number }) {
  const uri = photo ? (/^data:/.test(photo) ? photo : resolveFileUrl(photo)) : '';
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  const parts = (name || 'U').trim().split(/\s+/);
  const ini = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={styles.avatarText}>{ini}</Text>
    </View>
  );
}

export function RoleBadge({ role }: { role: AgencyRole | string }) {
  const style =
    role === 'owner'
      ? { backgroundColor: Colors.accentNavy, color: Colors.white }
      : role === 'admin'
        ? { backgroundColor: Colors.accentGlow, color: Colors.accentDark }
        : { backgroundColor: Colors.gray100, color: Colors.gray500 };
  return (
    <View style={[styles.badge, { backgroundColor: style.backgroundColor }]}>
      <Text style={[styles.badgeText, { color: style.color }]}>{role}</Text>
    </View>
  );
}

export function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ marginBottom: Spacing.md }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
    </View>
  );
}

export function NoPermission({ what }: { what: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>No access</Text>
      <Text style={styles.sectionSub}>You don't have permission to see {what}. Ask the agency owner or an admin.</Text>
    </View>
  );
}

export const agencyStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.base,
    marginBottom: Spacing.md,
  },
  label: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 6, marginTop: Spacing.md },
  input: {
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.inputBg,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 11 : 7,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  hint: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500, marginTop: 4 },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    backgroundColor: '#FEF2F2',
    padding: Spacing.sm,
    borderRadius: 8,
    marginTop: Spacing.sm,
  },
  body: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20 },
  strong: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text },
  muted: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});

const styles = StyleSheet.create({
  ...agencyStyles,
  backdrop: { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'center', padding: Spacing.lg },
  dialog: { backgroundColor: Colors.white, borderRadius: 18, padding: Spacing.lg },
  dialogTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text, marginBottom: Spacing.md },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: Spacing.lg, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minWidth: 80 },
  btnSmall: { paddingHorizontal: 10, paddingVertical: 6, minWidth: 0, borderRadius: 8 },
  btnText: { fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm },
  avatar: { backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.xs },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, textTransform: 'capitalize' },
  sectionTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text },
  sectionSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.gray500, marginTop: 2 },
});
