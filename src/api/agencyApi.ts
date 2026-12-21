/**
 * Agencies: the same endpoints, rules and wording as the website
 * (vertowork_frontend/src/services/api/agencies.ts). Every permission is
 * checked on the server; the app only mirrors it.
 */
import axiosInstance from './axiosInstance';
import { withoutSalesPrompt } from '../utils/errors';

export const AGENCY_PERMISSIONS = [
  'message_clients',
  'view_jobs',
  'send_proposals',
  'manage_milestones',
  'view_payments',
  'manage_payments',
  'edit_profile',
  'manage_team',
  'manage_documents',
] as const;
export type AgencyPermission = (typeof AGENCY_PERMISSIONS)[number];
export type AgencyRole = 'owner' | 'admin' | 'member';
export type AgencyPermissions = Record<AgencyPermission, boolean>;

export const TEAM_SIZES = ['2-9', '10-49', '50-99', '100+'] as const;

/** What each permission lets a member do (Team & Permissions). */
export const PERMISSION_INFO: Record<AgencyPermission, { label: string; description: string }> = {
  message_clients: { label: 'Message clients', description: 'Reply to clients and post updates in agency conversations.' },
  view_jobs: { label: 'See jobs & contracts', description: "View the agency's current and completed jobs." },
  send_proposals: { label: 'Send proposals', description: "Apply to jobs as the agency, using the agency's bids." },
  manage_milestones: { label: 'Manage milestones', description: 'Propose milestones and request payment releases.' },
  view_payments: { label: 'View payments page', description: "See the agency's earnings and transactions." },
  manage_payments: { label: 'Manage payments', description: 'Manage the agency wallet and future payouts.' },
  edit_profile: { label: 'Edit agency profile', description: 'Change the public profile, logo and portfolio.' },
  manage_team: { label: 'Manage team', description: 'Invite and remove members and change their permissions.' },
  manage_documents: { label: 'Manage verification', description: "Upload and manage the agency's verification documents." },
};

/** Role defaults, mirrored from the backend (src/lib/agencies.ts). */
export const ROLE_DEFAULTS: Record<'admin' | 'member', AgencyPermission[]> = {
  admin: ['message_clients', 'view_jobs', 'send_proposals', 'manage_milestones', 'view_payments', 'edit_profile', 'manage_team'],
  member: ['message_clients', 'view_jobs'],
};

export interface PortfolioItem {
  title: string;
  description: string;
  url?: string;
}

export interface AgencyWorkItem {
  title: string;
  budget: number | null;
  currency: string;
  date: string | null;
  rating: number | null;
  feedback: string;
}

/** An agency as anyone may see it (public profile, Find Talent). */
export interface Agency {
  _id: string;
  accountType: 'agency';
  name: string;
  slug: string;
  tagline: string;
  about: string;
  logo: string | null;
  coverPhoto: string | null;
  services: string[];
  skills: string[];
  location: string;
  website: string;
  hourlyRateMin: number | null;
  hourlyRateMax: number | null;
  teamSize: string;
  foundedYear: number | null;
  portfolio: PortfolioItem[];
  languages: string[];
  verified: boolean;
  createdAt: string;
  memberCount?: number;
  completedJobs?: number;
  activeJobs?: number;
  rating?: number;
  reviewCount?: number;
  completedJobsList?: AgencyWorkItem[];
  activeJobsList?: AgencyWorkItem[];
  /** Rounded band ("₹25K+"); null when the agency hides it (Agency Plus). */
  earnings?: string | null;
  budgetsHidden?: boolean;
}

export interface AgencyPlanInfo {
  planKey: 'agency_basic' | 'agency_plus';
  isPlus: boolean;
  billingCycle: string | null;
  planExpiry: string | null;
  memberLimit: number | null;
}

/** An agency I belong to, with my role and permissions in it. */
export interface MyAgency extends Agency {
  myRole: AgencyRole;
  myTitle: string | null;
  myPermissions: AgencyPermissions;
  hideBudgets: boolean;
  hideEarnings: boolean;
  plan: AgencyPlanInfo;
}

export interface AgencyMember {
  _id: string;
  userId: string;
  name: string;
  email: string;
  photo: string | null;
  role: AgencyRole;
  title: string | null;
  permissions: AgencyPermissions;
  overrides: Partial<AgencyPermissions>;
  joinedAt: string;
  canManage?: boolean;
}

export interface AgencyInvite {
  _id: string;
  email: string;
  role: 'admin' | 'member';
  title: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';
  expiresAt: string;
  createdAt: string;
}

export interface MyAgencyInvite extends AgencyInvite {
  agency: { id: string; name: string; logo: string | null };
}

export type AgencyProfileInput = Partial<
  Pick<
    Agency,
    | 'name' | 'tagline' | 'about' | 'logo' | 'coverPhoto' | 'services' | 'skills' | 'location' | 'website'
    | 'hourlyRateMin' | 'hourlyRateMax' | 'teamSize' | 'foundedYear' | 'portfolio' | 'languages'
  >
> & { hideBudgets?: boolean; hideEarnings?: boolean };

/** A GSTIN's last character is a check digit over the first 14 (the server's check). */
export function validGstinChecksum(gstin: string) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = chars.indexOf(gstin[i]);
    if (v < 0) return false;
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === gstin[14];
}

/** Business documents an agency can verify with, and the number each carries. */
export const AGENCY_DOC_TYPES: {
  value: string;
  label: string;
  number?: { label: string; required: boolean; placeholder?: string; pattern?: RegExp; check?: (v: string) => boolean };
}[] = [
  { value: 'gst', label: 'GST Certificate', number: { label: 'GSTIN', required: true, placeholder: '23ABCDE1234F1Z8', pattern: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, check: validGstinChecksum } },
  { value: 'incorporation', label: 'Certificate of Incorporation / Registration', number: { label: 'CIN / Registration number', required: false, placeholder: 'U72900MP2020PTC012345', pattern: /^[A-Z0-9/-]{4,30}$/ } },
  { value: 'udyam', label: 'Udyam / MSME Certificate', number: { label: 'Udyam registration number', required: false, placeholder: 'UDYAM-MP-00-0000000', pattern: /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/ } },
  { value: 'business_pan', label: 'Business PAN', number: { label: 'PAN', required: false, placeholder: 'ABCDE1234F', pattern: /^[A-Z]{5}\d{4}[A-Z]$/ } },
  { value: 'partnership_deed', label: 'Partnership Deed' },
  { value: 'shop_establishment', label: 'Shop & Establishment Licence' },
  { value: 'other', label: 'Other' },
];

export interface AgencyDocument {
  _id: string;
  documentType: string;
  label: string;
  documentNumber: string | null;
  verificationStatus: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
  fileName: string;
  fileType: string | null;
  uploadedAt: string | null;
  url: string;
}

export interface AgencyDocumentsResponse {
  success: boolean;
  verified: boolean;
  verificationStatus: string | null;
  data: AgencyDocument[];
}

/**
 * The server's message from a failed request (the website shows the same text).
 * axiosInstance rejects with { status, message, data }.
 */
export const apiErrorText = (err: any, fallback: string): string =>
  withoutSalesPrompt(
    err?.data?.error || err?.data?.message || err?.response?.data?.error || (err?.status ? fallback : err?.message || fallback),
  );

// ── Mine / create ─────────────────────────────────────────────────────────────

export const getMyAgencies = async (): Promise<{ agencies: MyAgency[]; canCreate: boolean }> =>
  (await axiosInstance.get('/api/agencies/mine')).data;

export const getAgency = async (id: string): Promise<{ agency: MyAgency; memberCount: number }> =>
  (await axiosInstance.get(`/api/agencies/${id}`)).data;

export const checkAgencyName = async (name: string): Promise<boolean> =>
  !!(await axiosInstance.get('/api/agencies/check-name', { params: { name } })).data?.available;

export const createAgency = async (body: AgencyProfileInput & { name: string }): Promise<MyAgency> =>
  (await axiosInstance.post('/api/agencies', body)).data.agency;

export const updateAgency = async ({ id, ...body }: AgencyProfileInput & { id: string }): Promise<MyAgency> =>
  (await axiosInstance.patch(`/api/agencies/${id}`, body)).data.agency;

// ── Public ────────────────────────────────────────────────────────────────────

export const getPublicAgency = async (slug: string): Promise<Agency> =>
  (await axiosInstance.get(`/api/agencies/public/${encodeURIComponent(slug)}`)).data.agency;

export const getPublicAgencyTeam = async (
  slug: string,
): Promise<Pick<AgencyMember, '_id' | 'name' | 'photo' | 'title' | 'role'>[]> =>
  (await axiosInstance.get(`/api/agencies/public/${encodeURIComponent(slug)}/team`)).data?.members ?? [];

/** Find Talent → Agencies. */
export const getAgencies = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  verified?: boolean;
}): Promise<{ agencies: Agency[]; total: number; page: number; totalPages: number }> => {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '' && v !== false) clean[k] = v;
  return (await axiosInstance.get('/api/agencies', { params: clean })).data;
};

// ── Team ──────────────────────────────────────────────────────────────────────

export const getAgencyMembers = async (
  id: string,
): Promise<{ members: AgencyMember[]; myRole: AgencyRole; seats?: { isPlus: boolean; memberLimit: number | null; used: number } }> =>
  (await axiosInstance.get(`/api/agencies/${id}/members`)).data;

export const updateAgencyMember = async ({
  agencyId,
  memberId,
  ...body
}: {
  agencyId: string;
  memberId: string;
  role?: 'admin' | 'member';
  title?: string;
  permissions?: Partial<AgencyPermissions>;
}) => (await axiosInstance.patch(`/api/agencies/${agencyId}/members/${memberId}`, body)).data;

export const removeAgencyMember = async (agencyId: string, memberId: string) =>
  (await axiosInstance.delete(`/api/agencies/${agencyId}/members/${memberId}`)).data;

export const leaveAgency = async (agencyId: string) =>
  (await axiosInstance.post(`/api/agencies/${agencyId}/leave`)).data;

// ── Invitations (agency side) ────────────────────────────────────────────────

export const getAgencyInvites = async (agencyId: string): Promise<AgencyInvite[]> =>
  (await axiosInstance.get(`/api/agencies/${agencyId}/invites`)).data?.invites ?? [];

export const inviteAgencyMember = async ({
  agencyId,
  ...body
}: {
  agencyId: string;
  email: string;
  role: 'admin' | 'member';
  title?: string;
}): Promise<AgencyInvite> => (await axiosInstance.post(`/api/agencies/${agencyId}/invites`, body)).data.invite;

export const resendAgencyInvite = async (agencyId: string, inviteId: string) =>
  (await axiosInstance.post(`/api/agencies/${agencyId}/invites/${inviteId}/resend`)).data;

export const revokeAgencyInvite = async (agencyId: string, inviteId: string) =>
  (await axiosInstance.delete(`/api/agencies/${agencyId}/invites/${inviteId}`)).data;

// ── Invitations (invitee side) ───────────────────────────────────────────────

export const getMyAgencyInvites = async (): Promise<MyAgencyInvite[]> =>
  (await axiosInstance.get('/api/agency-invites/mine')).data?.invites ?? [];

export const respondToAgencyInvite = async (
  inviteId: string,
  action: 'accept' | 'decline',
): Promise<{ ok: true; agencyId?: string; agencyName?: string }> =>
  (await axiosInstance.post(`/api/agency-invites/by-id/${inviteId}/${action}`)).data;

// ── Verification documents ───────────────────────────────────────────────────

export const getAgencyDocuments = async (agencyId: string): Promise<AgencyDocumentsResponse> =>
  (await axiosInstance.get(`/api/agencies/${agencyId}/documents`)).data;

/** multipart: files[] + documentType (+ documentNumber). */
export const uploadAgencyDocuments = async (agencyId: string, formData: FormData) =>
  (
    await axiosInstance.post(`/api/agencies/${agencyId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 5 * 60_000,
      transformRequest: d => d,
    })
  ).data;
