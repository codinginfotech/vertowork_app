/**
 * The account menu — same list and rules as the website's header
 * (vertowork_frontend/src/components/common/Header.tsx):
 *
 * - Pending agency invitations (anyone): Accept switches into that agency.
 * - Accounts signed up as freelancers: Freelancer, Client, their extra client
 *   accounts, their agencies, then "Create New Client Account" (while under
 *   the plan limit) and "Create Agency" (if they don't own one yet).
 * - Accounts signed up as clients: "Switch to Freelancer/Client" and any
 *   agencies they joined. They never create client accounts or agencies.
 */
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import {
  useAccountSwitch,
  useAgencyMode,
  useBusinessPages,
  useIsFreelancerSignup,
  useMyAgencies,
  useMyAgencyInvites,
} from '../../hooks/useAccount';
import { apiErrorText, respondToAgencyInvite } from '../../api/agencyApi';
import AgencyLogo from './AgencyLogo';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const initials = (name?: string) => {
  const parts = (name || 'U').trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
};

/** The account in use, as the website shows it under the name in the profile menu. */
export function useCurrentAccountLabel(): string {
  const user = useAuthStore(s => s.user);
  const agency = useAgencyMode();
  const businessPage = useAuthStore(s => (s.user?.role === 'client' ? s.businessPage : null));
  if (agency) return `${agency.name} · Agency`;
  if (businessPage) return `${businessPage.name} · Client`;
  return user?.role === 'client' ? 'Client' : 'Freelancer';
}

export default function AccountSwitcherSheet({ visible, onClose }: Props) {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const businessPage = useAuthStore(s => (s.user?.role === 'client' ? s.businessPage : null));
  const agency = useAgencyMode();
  const isFreelancerSignup = useIsFreelancerSignup();
  const { switchAccount, switching, error, setError } = useAccountSwitch();

  const { data: pagesData } = useBusinessPages(visible && isFreelancerSignup);
  const { data: agenciesData } = useMyAgencies(visible);
  const { data: invites = [] } = useMyAgencyInvites(visible);
  const [answering, setAnswering] = React.useState<string | null>(null);

  const businessPages = pagesData?.businessPages ?? [];
  const canCreateBusinessPage = isFreelancerSignup && businessPages.length < (pagesData?.limit ?? 0);
  const myAgencies = agenciesData?.agencies ?? [];
  const canCreateAgency = isFreelancerSignup && !!agenciesData?.canCreate;
  const role = user?.role === 'client' ? 'client' : 'freelancer';
  const busy = !!switching || !!answering;

  const go = async (...args: Parameters<typeof switchAccount>) => {
    const ok = await switchAccount(...args);
    if (ok) onClose();
  };

  const answerInvite = async (inviteId: string, action: 'accept' | 'decline', agencyName: string) => {
    setError('');
    setAnswering(inviteId);
    try {
      const r = await respondToAgencyInvite(inviteId, action);
      queryClient.invalidateQueries({ queryKey: ['agency-invites'] });
      queryClient.invalidateQueries({ queryKey: ['agencies'] });
      if (action === 'accept' && r?.agencyId) {
        await go({ kind: 'agency', agency: { _id: r.agencyId, name: r.agencyName || agencyName, slug: '', logo: null } }, r.agencyId);
      }
    } catch (err) {
      setError(apiErrorText(err, "Couldn't answer the invitation."));
    } finally {
      setAnswering(null);
    }
  };

  const openScreen = (screen: string) => {
    onClose();
    navigation.navigate(screen);
  };

  const mark = (key: string, active: boolean) =>
    switching === key ? (
      <ActivityIndicator size="small" color={Colors.accent} />
    ) : active ? (
      <Icon name="check" size={18} color={Colors.accent} />
    ) : null;

  const personRow = (target: 'freelancer' | 'client', label: string, active: boolean) => (
    <TouchableOpacity
      key={target}
      style={styles.row}
      disabled={busy}
      onPress={() => go({ kind: target } as any, target)}
      activeOpacity={0.7}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(user?.name)}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>{user?.name || label}</Text>
        <Text style={styles.rowSub}>{label}</Text>
      </View>
      {mark(target, active)}
    </TouchableOpacity>
  );

  const agencyRows = myAgencies.map(a => (
    <TouchableOpacity
      key={a._id}
      style={styles.row}
      disabled={busy}
      onPress={() => go({ kind: 'agency', agency: { _id: a._id, name: a.name, slug: a.slug, logo: a.logo } }, a._id)}
      activeOpacity={0.7}>
      <AgencyLogo name={a.name} logo={a.logo} size={36} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>{a.name}</Text>
        <Text style={styles.rowSub}>Agency · <Text style={{ textTransform: 'capitalize' }}>{a.myRole}</Text></Text>
      </View>
      {mark(a._id, agency?._id === a._id)}
    </TouchableOpacity>
  ));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={busy ? undefined : onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>Switch account</Text>
          <TouchableOpacity
            onPress={onClose}
            disabled={busy}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close">
            <Icon name="x" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: Spacing['2xl'] }}>
          {!!error && <Text style={styles.error}>{error}</Text>}

          {invites.length > 0 && (
            <View style={styles.section}>
              {invites.map(inv => (
                <View key={inv._id} style={styles.invite}>
                  <Text style={styles.inviteLabel}>Agency invitation</Text>
                  <Text style={styles.inviteText} numberOfLines={2}>
                    Join {inv.agency.name} as <Text style={{ textTransform: 'capitalize' }}>{inv.role}</Text>
                  </Text>
                  <View style={styles.inviteActions}>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnAccent]}
                      disabled={busy}
                      onPress={() => answerInvite(inv._id, 'accept', inv.agency.name)}>
                      {answering === inv._id ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.btnAccentText}>Accept</Text>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnPlain]}
                      disabled={busy}
                      onPress={() => answerInvite(inv._id, 'decline', inv.agency.name)}>
                      <Text style={styles.btnPlainText}>Decline</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {isFreelancerSignup ? (
            <View style={styles.section}>
              {personRow('freelancer', 'Freelancer', role === 'freelancer' && !agency)}
              {personRow('client', 'Client', role === 'client' && !businessPage)}
              {businessPages.map(bp => (
                <TouchableOpacity
                  key={bp._id}
                  style={styles.row}
                  disabled={busy}
                  onPress={() => go({ kind: 'client', businessPage: { _id: bp._id, name: bp.name } }, bp._id)}
                  activeOpacity={0.7}>
                  <View style={[styles.avatar, styles.avatarNavy]}>
                    <Text style={styles.avatarText}>{bp.name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{bp.name}</Text>
                    <Text style={styles.rowSub}>Client</Text>
                  </View>
                  {mark(bp._id, businessPage?._id === bp._id)}
                </TouchableOpacity>
              ))}
              {agencyRows}
              {canCreateBusinessPage && (
                <TouchableOpacity style={styles.row} disabled={busy} onPress={() => openScreen('CreateBusinessPage')}>
                  <View style={[styles.avatar, styles.avatarSoft]}>
                    <Icon name="plus" size={16} color={Colors.gray500} />
                  </View>
                  <Text style={styles.createText}>Create New Client Account</Text>
                </TouchableOpacity>
              )}
              {canCreateAgency && (
                <TouchableOpacity style={styles.row} disabled={busy} onPress={() => openScreen('CreateAgency')}>
                  <View style={[styles.avatar, styles.avatarSoft]}>
                    <Icon name="briefcase" size={16} color={Colors.gray500} />
                  </View>
                  <Text style={styles.createText}>Create Agency</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Switch to {role === 'client' ? 'Freelancer' : 'Client'}</Text>
              {/* The other role only, as on the website. */}
              {role === 'client' ? personRow('freelancer', 'Freelancer', false) : personRow('client', 'Client', false)}
              {agencyRows}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingHorizontal: Spacing.base,
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.gray300, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: Spacing.xs },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  title: { flex: 1, fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    backgroundColor: '#FEF2F2',
    padding: Spacing.sm,
    borderRadius: 8,
    marginBottom: Spacing.sm,
  },
  section: { marginBottom: Spacing.md },
  sectionLabel: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.gray500, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 52 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text },
  rowSub: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500, marginTop: 1 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarNavy: { backgroundColor: Colors.accentNavy },
  avatarSoft: { backgroundColor: Colors.gray100 },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.sm },
  createText: { flex: 1, fontFamily: Fonts.family, fontSize: Typography.base, color: Colors.text, fontWeight: Typography.medium },
  invite: { backgroundColor: '#FFF4EF', borderWidth: 1, borderColor: '#FFE1D3', borderRadius: 12, padding: Spacing.md, marginBottom: 8 },
  inviteLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.accentDark },
  inviteText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text, marginTop: 2 },
  inviteActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  btn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  btnAccent: { backgroundColor: Colors.accent },
  btnAccentText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm },
  btnPlain: { backgroundColor: Colors.gray100 },
  btnPlainText: { color: Colors.text, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm },
});
