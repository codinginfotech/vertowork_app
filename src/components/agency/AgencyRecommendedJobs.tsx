/**
 * "Jobs recommended for your agency" (website: AgencyRecommendedJobs): the
 * freelancer feed and cards; the agency applies with its bids.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import axiosInstance from '../../api/axiosInstance';
import { Colors } from '../../theme';
import { formatBudget } from '../../utils/currency';
import RecommendedJobCard, { type RecommendedJob } from '../common/RecommendedJobCard';
import JobDetailsDrawer, { type OverviewJob } from '../common/JobDetailsDrawer';
import ApplyNowModal, { type ApplyJob } from '../common/ApplyNowModal';
import { agencyStyles as s, Btn } from './TeamUi';

export default function AgencyRecommendedJobs() {
  const navigation = useNavigation<any>();
  const [jobs, setJobs] = useState<RecommendedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [detailJob, setDetailJob] = useState<OverviewJob | null>(null);
  const [applyJob, setApplyJob] = useState<ApplyJob | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [jobsRes, proposalsRes] = await Promise.all([
        axiosInstance.get('/api/jobs/browse?limit=4&page=1'),
        axiosInstance.get('/api/proposals?myProposals=true&limit=1000').catch(() => ({ data: { proposals: [] } })),
      ]);
      const applied = new Set<string>((proposalsRes.data?.proposals || []).map((p: any) => String(p.jobId)));
      setJobs(
        (jobsRes.data?.jobs || []).slice(0, 4).map((j: any) => ({
          id: j._id,
          title: j.title,
          budget: j.budget == null ? 'Not specified' : formatBudget(j.budget, j.currency),
          currency: j.currency,
          category: j.experienceLevel || j.subCategory || 'Intermediate',
          description: j.description || 'No description provided.',
          skills: j.skills || j.skillsRequired || [],
          hasApplied: applied.has(String(j._id)),
        })),
      );
    } catch {
      setFailed(true);
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={{ marginTop: 8 }}>
      <View style={[s.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
        <Text style={s.strong}>Jobs recommended for your agency</Text>
        <Btn small kind="plain" label="View all jobs" onPress={() => navigation.navigate('FreelancerSearch')} />
      </View>
      {loading && <ActivityIndicator color={Colors.accent} />}
      {!loading && failed && <Text style={s.error}>Failed to load jobs</Text>}
      {!loading && !failed && jobs.length === 0 && (
        <Text style={s.muted}>No recommended jobs right now. Try “View all jobs” to browse.</Text>
      )}
      {jobs.map(job => (
        <RecommendedJobCard
          key={job.id}
          job={job}
          onApply={j =>
            setDetailJob({
              id: j.id,
              title: j.title,
              budget: j.budget,
              currency: (j as any).currency,
              category: j.category,
              description: j.description || '',
              skills: j.skills || [],
              hasApplied: !!j.hasApplied,
            })
          }
          isApplying={false}
        />
      ))}
      <JobDetailsDrawer
        visible={!!detailJob}
        job={detailJob}
        onClose={() => setDetailJob(null)}
        onApply={() => {
          if (!detailJob) return;
          if (detailJob.hasApplied) {
            Alert.alert('Already Applied', 'You have already submitted a proposal for this job.');
            return;
          }
          setApplyJob({ id: detailJob.id, title: detailJob.title, budget: detailJob.budget, currency: detailJob.currency });
          setDetailJob(null);
        }}
      />
      <ApplyNowModal
        visible={!!applyJob}
        job={applyJob}
        onClose={() => setApplyJob(null)}
        onSuccess={jobId => {
          setApplyJob(null);
          setJobs(prev => prev.map(j => (j.id === jobId ? { ...j, hasApplied: true } : j)));
        }}
      />
    </View>
  );
}
