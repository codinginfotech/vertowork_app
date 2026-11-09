/**
 * The account switch and client accounts, same rules as the website.
 *
 * - Switch: POST /api/auth/mobile/switch-account (the website's header switch).
 * - Client accounts ("business pages"): extra client workspaces of a freelancer
 *   sign-up. Created only in freelancer mode, names unique, plan limit applies.
 *   The website offers no rename or delete, so neither does the app.
 */
import axiosInstance from './axiosInstance';

export interface SwitchAccountResult {
  token: string;
  role: 'freelancer' | 'client';
  accountRole: 'freelancer' | 'client' | null;
  agencyId: string | null;
}

export const switchAccountRequest = async (
  role: 'freelancer' | 'client',
  agencyId: string | null,
): Promise<SwitchAccountResult> =>
  (await axiosInstance.post('/api/auth/mobile/switch-account', { role, ...(agencyId ? { agencyId } : {}) })).data;

export interface BusinessPageSummary {
  _id: string;
  name: string;
  slug: string | null;
}

/** My client accounts and how many extra ones my plan allows (the default Client account is not counted). */
export const getBusinessPages = async (): Promise<{ businessPages: BusinessPageSummary[]; limit: number }> => {
  const data = (await axiosInstance.get('/api/business-pages')).data;
  return { businessPages: data?.businessPages || [], limit: data?.limit ?? 1 };
};

export const getBusinessPage = async (businessId: string): Promise<{ name: string; slug: string } | null> =>
  (await axiosInstance.get(`/api/business-pages/${businessId}`)).data?.businessPage ?? null;

export const checkBusinessPageName = async (name: string): Promise<boolean | null> =>
  (await axiosInstance.get('/api/business-pages/check', { params: { name } })).data?.isUnique ?? null;

export const createBusinessPage = async (name: string): Promise<BusinessPageSummary> =>
  (await axiosInstance.post('/api/business-pages', { name })).data.businessPage;
