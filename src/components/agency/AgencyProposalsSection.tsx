/**
 * Proposals the agency sent, and which member sent each one
 * (website: agency-dashboard/components/AgencyProposals.tsx). In agency mode
 * GET /api/proposals?myProposals=true returns the agency's proposals.
 */
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import axiosInstance from '../../api/axiosInstance';
import { Colors } from '../../theme';
import { formatBudget, getCurrencySymbol } from '../../utils/currency';
import type { MyAgency } from '../../api/agencyApi';
import JobDetailsDrawer, { type OverviewJob } from '../common/JobDetailsDrawer';
import { agencyStyles as s, Btn, SectionTitle } from './TeamUi';

const FILTERS = ['all', 'pending', 'shortlisted', 'accepted', 'rejected', 'withdrawn'] as const;
const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  pending: { bg: Colors.accentNavyGlow, fg: Colors.accentNavy },
  shortlisted: { bg: '#FFF4EF', fg: Colors.accentDark },
  accepted: { bg: Colors.accentNavy, fg: Colors.white },
  rejected: { bg: Colors.gray100, fg: Colors.gray500 },
  withdrawn: { bg: Colors.gray100, fg: Colors.gray500 },
};

export default function AgencyProposalsSection({ agency }: { agency: MyAgency }) {
  const navigation = useNavigation<any>();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [openJob, setOpenJob] = useState<OverviewJob | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['agency', agency._id, 'proposals', filter],
    queryFn: async () =>
      (
        await axiosInstance.get('/api/proposals', {
          params: { myProposals: 'true', limit: 50, ...(filter === 'all' ? {} : { status: filter }) },
        })
      ).data,
  });
  const proposals: any[] = data?.proposals ?? [];
  const canSend = agency.myPermissions.send_proposals;

  return (
    <View>
      <SectionTitle title="Proposals" sub={`Proposals sent as ${agency.name}, using the agency's bids.`} />
      {canSend && <Btn label="Find jobs" kind="secondary" onPress={() => navigation.navigate('FreelancerSearch')} style={{ marginBottom: 12 }} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {FILTERS.map(f => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              marginRight: 6,
              backgroundColor: filter === f ? Colors.accentNavy : Colors.gray100,
            }}>
            <Text style={[s.muted, { color: filter === f ? Colors.white : Colors.text, textTransform: 'capitalize' }]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {isLoading && <ActivityIndicator color={Colors.accent} />}
      {isError && <Text style={s.error}>Couldn't load proposals.</Text>}
      {!isLoading && !isError && proposals.length === 0 && (
        <View style={[s.card, { alignItems: 'center' }]}>
          <Text style={s.strong}>No proposals {filter === 'all' ? 'yet' : `with status “${filter}”`}</Text>
          <Text style={s.muted}>Apply to jobs from Find Jobs while you're in agency mode.</Text>
        </View>
      )}
      {proposals.map(p => {
        const job = p.job;
        const sender = p.freelancerProfile?.submittedBy?.name;
        const status = String(p.status || 'pending');
        const st = STATUS_STYLE[status] ?? STATUS_STYLE.pending;
        const jobId = job?._id ?? job?.id;
        // The job the proposal is for (website: the "Job" link), read-only.
        const showJob = () =>
          setOpenJob({
            id: String(jobId),
            title: job.title ?? '',
            budget: job.budget == null ? 'Not specified' : formatBudget(job.budget, job.currency),
            currency: job.currency,
            category: job.experienceLevel || job.subCategory || job.category || '',
            description: job.description || 'No description provided.',
            skills: Array.isArray(job.skills) ? job.skills : Array.isArray(job.skillsRequired) ? job.skillsRequired : [],
            hasApplied: true,
          });
        return (
          <TouchableOpacity
            key={String(p._id ?? p.id)}
            style={s.card}
            disabled={!jobId}
            activeOpacity={0.8}
            onPress={showJob}>
            <Text style={s.strong} numberOfLines={2}>{job?.title ?? 'Job no longer available'}</Text>
            <Text style={s.muted}>
              {getCurrencySymbol(p.currency || job?.currency || 'INR')}
              {Number(p.bidAmount || 0).toLocaleString()}
              {job?.jobType === 'hourly' ? '/hr' : ''} · Sent{' '}
              {new Date(p.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              {sender ? ` · by ${sender}` : ''}
            </Text>
            <View style={[s.row, { marginTop: 8 }]}>
              <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={[s.muted, { color: st.fg, textTransform: 'capitalize' }]}>{status}</Text>
              </View>
              {p.editedAt && status !== 'withdrawn' ? <Text style={s.muted}>Edited</Text> : null}
            </View>
          </TouchableOpacity>
        );
      })}
      <JobDetailsDrawer visible={!!openJob} job={openJob} onClose={() => setOpenJob(null)} showApply={false} />
    </View>
  );
}
