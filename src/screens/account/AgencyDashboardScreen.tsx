/**
 * The agency's dashboard (website: /agency-dashboard). Agency mode opens here
 * instead of the freelancer Overview. Same sections, permissions and wording.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { WEB_BASE_URL } from '../../config/env';
import { useAccountSwitch, useActiveAgency } from '../../hooks/useAccount';
import { useGetFreelancerMembershipStatus } from '../../hooks/useProfile';
import type { MyAgency } from '../../api/agencyApi';
import AgencyLogo, { AgencyTag } from '../../components/account/AgencyLogo';
import FreelancerDrawer from '../../components/common/FreelancerDrawer';
import ScreenHeader, { HeaderIconButton } from '../../components/common/ScreenHeader';
import { agencyStyles as s, Btn, NoPermission, SectionTitle } from '../../components/agency/TeamUi';
import AgencyTeamSection from '../../components/agency/AgencyTeamSection';
import AgencyPermissionsSection from '../../components/agency/AgencyPermissionsSection';
import AgencyProfileEditor from '../../components/agency/AgencyProfileEditor';
import AgencyDocumentsSection from '../../components/agency/AgencyDocumentsSection';
import AgencyProposalsSection from '../../components/agency/AgencyProposalsSection';
import AgencyRecommendedJobs from '../../components/agency/AgencyRecommendedJobs';

const SECTIONS = [
  { label: 'Overview', value: 'overview' },
  { label: 'Agency Profile', value: 'profile' },
  { label: 'Current Jobs', value: 'current' },
  { label: 'Completed Jobs', value: 'completed' },
  { label: 'Proposals', value: 'proposals' },
  { label: 'Team', value: 'team' },
  { label: 'Payments', value: 'settings-payments' },
  { label: 'Team & Permissions', value: 'settings-permissions' },
  { label: 'Verification', value: 'settings-verification' },
];

export default function AgencyDashboardScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const { agency, memberCount, isLoading, gone, refetch, isRefetching, active } = useActiveAgency();
  const { switchAccount, switching, error: switchError } = useAccountSwitch();
  const [section, setSection] = useState('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const openPublic = () => agency && navigation.navigate('AgencyProfile', { slug: agency.slug });

  // Tab home in agency mode: the menu sits where pushed screens show the back arrow.
  const header = (
    <ScreenHeader
      title={agency?.name || active?.name || 'Agency'}
      left={
        <TouchableOpacity
          testID="open-menu"
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          onPress={() => setDrawerOpen(true)}
          style={styles.menuBtn}>
          <Icon name="menu" size={22} color={Colors.accentNavy} />
        </TouchableOpacity>
      }
      right={<HeaderIconButton icon="bell" label="Notifications" onPress={() => navigation.navigate('Notifications')} />}
    />
  );

  if (isLoading) {
    return (
      <View style={styles.container}>
        {header}
        <ActivityIndicator color={Colors.accent} style={{ marginTop: 40 }} />
      </View>
    );
  }

  // Removed from the agency since the switch, or it was closed (useActiveAgency
  // switches back on its own; the button is there if that switch failed).
  // Any other failure (offline, timeout, 5xx) can be retried.
  if (gone || !agency) {
    return (
      <View style={styles.container}>
        {header}
        <ScrollView contentContainerStyle={[styles.content, { padding: Spacing.xl, alignItems: 'center', gap: Spacing.md }]}>
          <Icon name={gone ? 'briefcase' : 'wifi-off'} size={34} color={Colors.accentNavy} />
          <Text style={s.strong}>{gone ? "This agency isn't available" : "Couldn't load the agency"}</Text>
          <Text style={[s.body, { textAlign: 'center' }]}>
            {gone
              ? 'You may have been removed from it. Switch back to your freelancer account.'
              : 'Check your connection and try again.'}
          </Text>
          {!gone && <Btn label="Try again" loading={isRefetching} onPress={() => refetch()} />}
          <Btn
            label="Switch to Freelancer"
            kind={gone ? undefined : 'secondary'}
            loading={!!switching}
            onPress={() => switchAccount({ kind: 'freelancer' })}
          />
          {!!switchError && (
            <Text style={[s.body, styles.switchError]}>{switchError}</Text>
          )}
        </ScrollView>
        <FreelancerDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
      </View>
    );
  }

  const perms = agency.myPermissions;
  const content = (() => {
    switch (section) {
      case 'profile':
        return <AgencyProfileEditor agency={agency} onOpenPublic={openPublic} />;
      case 'team':
        return <AgencyTeamSection agency={agency} />;
      case 'current':
      case 'completed':
        // The freelancer job lists: in agency mode the server returns the agency's jobs.
        return perms.view_jobs ? (
          <View style={s.card}>
            <SectionTitle title={section === 'current' ? 'Current Jobs' : 'Completed Jobs'} sub="The agency's jobs and contracts." />
            <Btn label="Open" onPress={() => navigation.navigate('FreelancerHome', { screen: section === 'current' ? 'Current' : 'Completed' })} />
          </View>
        ) : (
          <NoPermission what="the agency's jobs" />
        );
      case 'proposals':
        return perms.view_jobs ? <AgencyProposalsSection agency={agency} /> : <NoPermission what="the agency's proposals" />;
      case 'settings-permissions':
        return <AgencyPermissionsSection agency={agency} />;
      case 'settings-verification':
        return perms.manage_documents ? <AgencyDocumentsSection agencyId={agency._id} /> : <NoPermission what="the agency's verification documents" />;
      case 'settings-payments':
        return perms.view_payments ? (
          <View style={s.card}>
            <SectionTitle
              title="Agency payments"
              sub="Earnings from the agency's jobs, payments in progress, transactions and the agency wallet are in the Payment Center."
            />
            <Btn label="Open Payment Center" onPress={() => navigation.navigate('PaymentCenter')} />
          </View>
        ) : (
          <NoPermission what="the agency's payments" />
        );
      default:
        return <AgencyOverview agency={agency} memberCount={memberCount} onOpen={setSection} />;
    }
  })();

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { padding: Spacing.base, paddingBottom: Spacing['4xl'] }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={Colors.accent}
            onRefresh={async () => {
              setRefreshing(true);
              // The agency and whatever the open section shows (team, invites,
              // proposals, documents, recommended jobs).
              await queryClient.refetchQueries({ type: 'active' });
              setRefreshing(false);
            }}
          />
        }>
        <AgencySummary agency={agency} memberCount={memberCount} onOpenPublic={openPublic} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
          {SECTIONS.map(it => (
            <TouchableOpacity
              key={it.value}
              onPress={() => setSection(it.value)}
              style={[styles.chip, section === it.value && styles.chipActive]}>
              <Text style={[styles.chipText, section === it.value && styles.chipTextActive]}>{it.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {content}
      </ScrollView>
      <FreelancerDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}

/** Sidebar of the website's dashboard: identity, team, role, bids, plan. */
function AgencySummary({ agency, memberCount, onOpenPublic }: { agency: MyAgency; memberCount: number; onOpenPublic: () => void }) {
  // Same source as the website's AgencyBids: this endpoint also creates the
  // agency's starting bids on its first visit (the plans endpoint showed 0).
  const { data: membership } = useGetFreelancerMembershipStatus();
  const bids = membership?.bidsRemaining ?? membership?.subscription?.bidsRemaining;
  const plan = agency.plan;
  return (
    <View style={s.card}>
      <View style={s.row}>
        <AgencyLogo name={agency.name} logo={agency.logo} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{agency.name}</Text>
          <AgencyTag verified={agency.verified} />
          {agency.tagline ? <Text style={[s.muted, { marginTop: 4 }]} numberOfLines={2}>{agency.tagline}</Text> : null}
          {agency.location ? (
            <View style={[s.row, { gap: 4, marginTop: 2 }]}>
              <Icon name="map-pin" size={12} color={Colors.gray500} />
              <Text style={[s.muted, { flexShrink: 1 }]} numberOfLines={1}>{agency.location}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={[s.row, { marginTop: 12 }]}>
        <Stat value={String(memberCount)} label="Team members" />
        <Stat value={agency.myRole} label="Your role" />
        <Stat value={bids == null ? '…' : String(bids)} label="Agency bids" />
      </View>
      <View style={styles.planBox}>
        <View style={styles.planText}>
          <Text style={s.muted}>Plan</Text>
          <Text style={s.strong}>{plan?.isPlus ? '👑 Agency Plus' : 'Agency Basic'}</Text>
          <Text style={s.muted}>
            {plan?.isPlus
              ? `Unlimited team members${plan.planExpiry ? ` · renews by ${new Date(plan.planExpiry).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`
              : `Up to ${plan?.memberLimit ?? 3} team members and basic bids.`}
          </Text>
        </View>
        {/* Agency plans and bids are bought on the website. */}
        <Btn
          small
          kind={plan?.isPlus ? 'secondary' : 'accent'}
          label={plan?.isPlus ? 'Manage on website' : 'Upgrade on website'}
          onPress={() => Linking.openURL(`${WEB_BASE_URL}/freelancer-plans`).catch(() => {})}
        />
      </View>
      <Btn kind="secondary" label="View public profile" onPress={onOpenPublic} style={{ marginTop: 10 }} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[s.strong, { textTransform: 'capitalize' }]} numberOfLines={1}>{value}</Text>
      <Text style={[s.muted, { textAlign: 'center' }]} numberOfLines={2}>{label}</Text>
    </View>
  );
}

function AgencyOverview({ agency, memberCount, onOpen }: { agency: MyAgency; memberCount: number; onOpen: (s: string) => void }) {
  const steps = [
    { done: !!agency.logo, label: 'Add your agency logo', section: 'profile' },
    { done: agency.about.trim().length >= 50, label: 'Write an “About” of at least 50 characters', section: 'profile' },
    { done: agency.services.length > 0, label: 'List the services you offer', section: 'profile' },
    { done: agency.portfolio.length > 0, label: 'Add a portfolio project', section: 'profile' },
    { done: memberCount > 1, label: 'Invite your first team member', section: 'team' },
    { done: agency.verified, label: 'Verify your agency', section: 'settings-verification' },
  ];
  const done = steps.filter(x => x.done).length;
  return (
    <View>
      <SectionTitle
        title={`Welcome to ${agency.name}`}
        sub="You're working as your agency. Switch back to Freelancer anytime from the menu."
      />
      <View style={s.card}>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
          <Text style={[s.strong, { flexShrink: 1 }]}>Set up your agency</Text>
          <Text style={s.muted}>{done} of {steps.length} done</Text>
        </View>
        {steps.map(st => (
          <TouchableOpacity key={st.label} style={[s.row, { paddingVertical: 7, minHeight: 44 }]} onPress={() => onOpen(st.section)}>
            <View style={[styles.check, st.done && styles.checkDone]}>
              {st.done ? <Icon name="check" size={12} color={Colors.white} /> : null}
            </View>
            <Text style={[s.body, { flex: 1 }, st.done && { color: Colors.gray400 }]}>{st.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <AgencyRecommendedJobs />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.primaryLight },
  switchError: { textAlign: 'center', color: Colors.error },
  menuBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  // Centred and capped on tablets so cards stay readable.
  content: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  name: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text, marginBottom: 4 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: Colors.primaryLight, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 4 },
  planBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.gray200 },
  planText: { flex: 1, minWidth: 160 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray200, marginRight: 6 },
  chipActive: { backgroundColor: Colors.accentNavy, borderColor: Colors.accentNavy },
  chipText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text },
  chipTextActive: { color: Colors.white, fontWeight: Typography.semibold },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.gray300, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: Colors.accentNavy, borderColor: Colors.accentNavy },
});
