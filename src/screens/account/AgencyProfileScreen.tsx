/**
 * An agency's public profile (website: /agency/:slug): about, work history,
 * portfolio, team, services, skills, stats. Clients (not its members) get
 * "Hire for a Job": pick an open job → a chat with the agency for it.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useMyAgencies } from '../../hooks/useAccount';
import { useCurrentJobsClients } from '../../hooks/useProfile';
import { apiErrorText, getPublicAgency, getPublicAgencyTeam, type Agency } from '../../api/agencyApi';
import { findOrCreateChat } from '../../api/chatApi';
import { getCurrencySymbol } from '../../utils/currency';
import AgencyLogo, { AgencyTag, agencyLogoUri } from '../../components/account/AgencyLogo';
import { agencyStyles as s, Btn, Dialog, MemberAvatar, RoleBadge } from '../../components/agency/TeamUi';

const monthYear = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';

export default function AgencyProfileScreen() {
  const navigation = useNavigation<any>();
  const { slug } = (useRoute().params as { slug: string }) || { slug: '' };
  const role = useAuthStore(st => st.user?.role);
  const { data: agency, isLoading, isError } = useQuery({
    queryKey: ['agency-public', slug],
    queryFn: () => getPublicAgency(slug),
    enabled: !!slug,
  });
  const { data: team = [] } = useQuery({
    queryKey: ['agency-public', slug, 'team'],
    queryFn: () => getPublicAgencyTeam(slug),
    enabled: !!slug,
  });
  const { data: mine } = useMyAgencies();
  const isMember = !!agency && !!mine?.agencies.some(a => a._id === agency._id);

  const top = (
    <View style={styles.topBar}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Icon name="arrow-left" size={22} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.topTitle} numberOfLines={1}>{agency?.name || 'Agency'}</Text>
      <View style={{ width: 22 }} />
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {top}
        <ActivityIndicator color={Colors.accent} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }
  if (isError || !agency) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {top}
        <View style={{ padding: Spacing.xl, alignItems: 'center' }}>
          <Text style={s.strong}>Agency not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const rate =
    agency.hourlyRateMin != null && agency.hourlyRateMax != null
      ? `$${agency.hourlyRateMin}–${agency.hourlyRateMax}`
      : agency.hourlyRateMin != null
        ? `From $${agency.hourlyRateMin}`
        : agency.hourlyRateMax != null
          ? `Up to $${agency.hourlyRateMax}`
          : null;
  const teamLabel = agency.teamSize ? `${agency.teamSize} people` : `${agency.memberCount ?? 1} member${(agency.memberCount ?? 1) > 1 ? 's' : ''}`;
  const cover = agencyLogoUri(agency.coverPhoto);
  const work = [...(agency.activeJobsList ?? []).map(j => ({ ...j, active: true })), ...(agency.completedJobsList ?? []).map(j => ({ ...j, active: false }))];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {top}
      <ScrollView contentContainerStyle={{ paddingBottom: Spacing['4xl'] }}>
        <View style={styles.hero}>
          {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} /> : null}
          <View style={styles.heroShade} />
          <AgencyLogo name={agency.name} logo={agency.logo} size={72} style={{ borderWidth: 3, borderColor: Colors.white }} />
          <Text style={styles.heroName}>{agency.name}</Text>
          <AgencyTag verified={agency.verified} />
          <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }]}>
            {agency.tagline ? <Text style={styles.heroMeta}>{agency.tagline}</Text> : null}
            {agency.location ? <Text style={styles.heroMeta}>📍 {agency.location}</Text> : null}
            <Text style={styles.heroMeta}>👥 {teamLabel}</Text>
            {agency.foundedYear ? <Text style={styles.heroMeta}>Since {agency.foundedYear}</Text> : null}
            {rate ? <Text style={styles.heroMeta}>{rate}/hr</Text> : null}
          </View>
          {agency.website ? (
            <Text style={[styles.heroMeta, { textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(agency.website).catch(() => {})}>
              {agency.website.replace(/^https?:\/\//, '')}
            </Text>
          ) : null}
          {!isMember && role === 'client' && <HireActions agency={agency} />}
        </View>

        <View style={{ padding: Spacing.base }}>
          <View style={[s.row, { marginBottom: Spacing.md }]}>
            {[
              { label: 'Jobs Done', value: agency.completedJobs ?? 0 },
              { label: 'Active Projects', value: agency.activeJobs ?? 0 },
              { label: 'Team Size', value: agency.teamSize || agency.memberCount || 1 },
              ...(agency.earnings ? [{ label: 'Earned', value: agency.earnings }] : []),
            ].map(st => (
              <View key={st.label} style={styles.stat}>
                <Text style={s.strong}>{String(st.value)}</Text>
                <Text style={s.muted}>{st.label}</Text>
              </View>
            ))}
          </View>

          <View style={s.card}>
            <Text style={styles.h}>About {agency.name}</Text>
            <Text style={s.body}>{agency.about || 'No description yet.'}</Text>
          </View>

          <View style={s.card}>
            <Text style={styles.h}>Platform Work History</Text>
            {work.length === 0 ? (
              <Text style={s.muted}>No work history yet.</Text>
            ) : (
              work.map((j, i) => (
                <View key={i} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: Colors.gray100 }}>
                  <Text style={s.strong}>{j.title}</Text>
                  <Text style={s.muted}>
                    {j.active ? 'In progress' : 'Completed'}
                    {j.budget != null && !agency.budgetsHidden ? ` · ${getCurrencySymbol(j.currency)}${Number(j.budget).toLocaleString()}` : ''}
                    {j.rating ? ` · ★ ${j.rating}` : ''}
                  </Text>
                  {j.feedback ? <Text style={s.body}>“{j.feedback}”</Text> : null}
                </View>
              ))
            )}
          </View>

          <View style={s.card}>
            <Text style={styles.h}>Portfolio</Text>
            {agency.portfolio.length === 0 ? (
              <Text style={s.muted}>No projects yet.</Text>
            ) : (
              agency.portfolio.map((p, i) => (
                <View key={i} style={{ paddingVertical: 6 }}>
                  <Text style={s.strong}>{p.title}</Text>
                  {p.description ? <Text style={s.body}>{p.description}</Text> : null}
                  {p.url ? (
                    <Text style={[s.muted, { color: Colors.accent }]} onPress={() => Linking.openURL(p.url!).catch(() => {})}>
                      {p.url}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>

          <View style={s.card}>
            <Text style={styles.h}>Team · {team.length || agency.memberCount || 1}</Text>
            {team.map(m => (
              <View key={m._id} style={[s.row, { paddingVertical: 6 }]}>
                <MemberAvatar name={m.name} photo={m.photo} />
                <View style={{ flex: 1 }}>
                  <Text style={s.strong}>{m.name}</Text>
                  {m.title ? <Text style={s.muted}>{m.title}</Text> : null}
                </View>
                <RoleBadge role={m.role} />
              </View>
            ))}
          </View>

          {[
            { title: 'Services', list: agency.services },
            { title: 'Skills', list: agency.skills },
            { title: 'Languages', list: agency.languages },
          ].map(g =>
            g.list.length ? (
              <View key={g.title} style={s.card}>
                <Text style={styles.h}>{g.title}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {g.list.map(t => (
                    <View key={t} style={styles.tag}>
                      <Text style={s.muted}>{t}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null,
          )}
          <Text style={[s.muted, { textAlign: 'center' }]}>On VertoWork since {monthYear(agency.createdAt) || '—'}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Same flow as hiring a freelancer: pick an open job → chat with the agency for it. */
function HireActions({ agency }: { agency: Agency }) {
  const navigation = useNavigation<any>();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data, isLoading } = useCurrentJobsClients();
  const openJobs = (data?.jobs ?? []).filter(
    (j: any) => !j.hiredFreelancer && !j.freelancerId && j.status !== 'closed',
  );

  const proceed = async () => {
    if (!selected) return;
    setError('');
    setBusy(true);
    try {
      const r = await findOrCreateChat(agency._id, selected);
      setOpen(false);
      navigation.navigate('ChatDetail', {
        chatId: r.chatId,
        otherUserId: agency._id,
        otherUserName: agency.name,
        jobId: selected,
        conversation: r.chat,
      });
    } catch (err: any) {
      const chatId = err?.data?.chatId;
      if (chatId) {
        setOpen(false);
        navigation.navigate('ChatDetail', { chatId, otherUserId: agency._id, otherUserName: agency.name, jobId: selected });
      } else {
        // Offline, blocked, job closed…: say so and keep the dialog open.
        setError(apiErrorText(err, "Couldn't open the chat. Please try again."));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Btn label="Hire for a Job" onPress={() => setOpen(true)} style={{ marginTop: 14, alignSelf: 'stretch' }} />
      <Dialog
        visible={open}
        title={`Hire ${agency.name}`}
        onClose={() => {
          setOpen(false);
          setError('');
        }}
        busy={busy}
        footer={
          <>
            <Btn label="Cancel" kind="secondary" onPress={() => { setOpen(false); setError(''); }} disabled={busy} />
            <Btn label={busy ? 'Opening chat…' : 'Proceed to Chat'} onPress={proceed} disabled={!selected} loading={busy} />
          </>
        }>
        <Text style={s.body}>Select an open job to assign to this agency and start a conversation with its team.</Text>
        {isLoading ? (
          <ActivityIndicator color={Colors.accent} style={{ marginTop: 12 }} />
        ) : openJobs.length === 0 ? (
          <View style={{ marginTop: 12 }}>
            <Text style={s.strong}>No open jobs available</Text>
            <Text style={s.muted}>Post a job first, then come back to hire this agency.</Text>
          </View>
        ) : (
          openJobs.map((job: any) => (
            <TouchableOpacity
              key={job._id}
              onPress={() => setSelected(job._id)}
              style={[s.row, { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.gray100 }]}>
              <Icon name={selected === job._id ? 'check-circle' : 'circle'} size={18} color={selected === job._id ? Colors.accent : Colors.gray400} />
              <View style={{ flex: 1 }}>
                <Text style={s.strong} numberOfLines={1}>{job.title}</Text>
                <Text style={s.muted}>Budget: {job.budget}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
        {!!error && <Text style={s.error}>{error}</Text>}
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.primaryLight },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  topTitle: { flex: 1, textAlign: 'center', fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text },
  hero: { alignItems: 'center', padding: Spacing.xl, backgroundColor: Colors.accentNavy, overflow: 'hidden', gap: 6 },
  heroShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,33,63,0.65)' },
  heroName: { fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold, color: Colors.white, textAlign: 'center', marginTop: 6 },
  heroMeta: { fontFamily: Fonts.family, fontSize: Typography.xs, color: 'rgba(255,255,255,0.85)', marginHorizontal: 6 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: Colors.white, borderRadius: 12, borderWidth: 1, borderColor: Colors.gray200, paddingVertical: 10 },
  h: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 8 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: Colors.accentNavyGlow },
});
