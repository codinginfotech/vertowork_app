/**
 * VertoWork Mobile — Skillz API Layer
 * Mirrors the website's Skillz (gig-style service listings): src/lib/services.ts,
 * hooks/queries/useServices.ts and hooks/mutations/useServiceMutations.ts.
 */
import axiosInstance, { isTokenExpired } from './axiosInstance';
import { useAuthStore } from '../store/authStore';
import { API_BASE_URL } from '../config/env';
import { apiErrorMessage } from '../utils/errors';

// ─── Types ────────────────────────────────────────────────────────────────────

export type PriceUnit = 'hour' | 'day' | 'week' | 'month' | 'project' | 'custom';
export type ServiceCurrency = 'INR' | 'USD' | 'GBP' | 'EUR';
export type ServiceStatus = 'active' | 'paused';

export interface ServiceSeller {
  _id: string;
  name: string;
  image?: string | null;
  role?: string | null;
  title?: string | null;
  location?: string | null;
  rating?: number | null;
}

export interface Service {
  _id: string;
  userId: string;
  title: string;
  category: string;
  subCategory?: string | null;
  description: string;
  price: number;
  currency: ServiceCurrency;
  priceUnit: PriceUnit;
  customUnit?: string | null;
  deliveryTime?: string | null;
  skills: string[];
  images: string[];
  status: ServiceStatus;
  views: number;
  seller?: ServiceSeller;
  createdAt: string;
  updatedAt?: string;
}

export interface ServiceInput {
  title: string;
  category: string;
  subCategory: string;
  description: string;
  price: number | string;
  currency: ServiceCurrency;
  priceUnit: PriceUnit;
  customUnit: string;
  deliveryTime: string;
  skills: string[];
  images: string[];
}

export interface ServiceFilters {
  q?: string;
  category?: string;
  subCategory?: string;
  priceUnit?: PriceUnit | '';
  minPrice?: string;
  maxPrice?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'popular';
  page?: number;
  limit?: number;
}

export interface ServicePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

// ─── Constants & formatters ───────────────────────────────────────────────────

export const SKILLZ_PAGE_SIZE = 18;
export const MAX_SKILLZ_IMAGES = 5;
export const MAX_SKILLZ_TAGS = 15;
const UPLOAD_TIMEOUT_MS = 60000;

export const PRICE_UNIT_OPTIONS: { value: PriceUnit; label: string; suffix: string }[] = [
  { value: 'project', label: 'Per project (fixed)', suffix: 'project' },
  { value: 'hour', label: 'Per hour', suffix: 'hour' },
  { value: 'day', label: 'Per day', suffix: 'day' },
  { value: 'week', label: 'Per week', suffix: 'week' },
  { value: 'month', label: 'Per month', suffix: 'month' },
  { value: 'custom', label: 'Custom (e.g. per page, per video)', suffix: '' },
];

export const SORT_OPTIONS: { value: NonNullable<ServiceFilters['sort']>; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most viewed' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

export const CURRENCY_SYMBOLS: Record<ServiceCurrency, string> = {
  INR: '₹',
  USD: '$',
  GBP: '£',
  EUR: '€',
};

export const CURRENCIES = Object.keys(CURRENCY_SYMBOLS) as ServiceCurrency[];

export const formatServiceAmount = (price: number, currency: ServiceCurrency = 'INR') =>
  `${CURRENCY_SYMBOLS[currency] ?? ''}${Number(price).toLocaleString('en-IN')}`;

/** "hour", "project", or the seller's custom unit ("per page"). */
export const formatServiceUnit = (service: Pick<Service, 'priceUnit' | 'customUnit'>) => {
  if (service.priceUnit === 'custom') return service.customUnit || '';
  return PRICE_UNIT_OPTIONS.find(o => o.value === service.priceUnit)?.suffix || service.priceUnit;
};

/** "₹500 / hour", "₹15,000 / project", "$40 / per page" */
export const formatServicePrice = (
  service: Pick<Service, 'price' | 'currency' | 'priceUnit' | 'customUnit'>,
) => `${formatServiceAmount(service.price, service.currency)} / ${formatServiceUnit(service)}`;

/** Uploads come back as "/uploads/skillz/..." — prefix the API origin for <Image>. */
export const resolveMediaUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  if (/^(https?:|data:|file:)/i.test(url)) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

/** axiosInstance rejects with {status, message, data}; pull the API's message out. */
export const skillzErrorMessage = (error: any, fallback = 'Something went wrong') =>
  apiErrorMessage(error, fallback);

// ─── Browse / detail / mine ───────────────────────────────────────────────────

export const getSkillz = async (
  filters: ServiceFilters,
): Promise<{ services: Service[]; pagination: ServicePagination }> => {
  // Drop empty filters so the API's "default view" cache can kick in.
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== '' && v != null),
  );
  const res = await axiosInstance.get('/api/skillz', { params });
  return { services: res.data.skillz || [], pagination: res.data.pagination };
};

/** `countView: false` for the owner's edit form so it doesn't inflate views. */
export const getSkillzById = async (id: string, countView = true): Promise<Service> => {
  const res = await axiosInstance.get(`/api/skillz/${id}`, {
    params: countView ? {} : { view: 0 },
  });
  return res.data.skillz;
};

export const getMySkillz = async (): Promise<Service[]> => {
  const res = await axiosInstance.get('/api/skillz/my');
  return res.data.skillz || [];
};

// ─── Mutations ────────────────────────────────────────────────────────────────

export const createSkillz = async (input: ServiceInput): Promise<Service> => {
  const res = await axiosInstance.post('/api/skillz', input);
  return res.data.skillz;
};

export const updateSkillz = async (
  id: string,
  input: Partial<ServiceInput> & { status?: ServiceStatus },
): Promise<Service> => {
  const res = await axiosInstance.patch(`/api/skillz/${id}`, input);
  return res.data.skillz;
};

export const deleteSkillz = async (id: string): Promise<void> => {
  await axiosInstance.delete(`/api/skillz/${id}`);
};

/** Upload one image; resolves to its "/uploads/skillz/..." URL for `images`. */
export const uploadSkillzImage = async (file: {
  uri: string;
  name?: string;
  type?: string;
}): Promise<string> => {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name || `skillz_${Date.now()}.jpg`,
    type: file.type || 'image/jpeg',
  } as any);

  const token = useAuthStore.getState().token;
  // fetch has no timeout of its own; without one a stalled server leaves the
  // form stuck on "Uploading…". Same budget as axiosInstance.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/skillz/upload`, {
      method: 'POST',
      body: form as any,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    const timedOut = controller.signal.aborted;
    throw {
      status: undefined,
      message: timedOut
        ? 'Upload timed out. Check your connection and try again.'
        : err?.message || 'Upload failed. Check your connection and try again.',
    };
  }

  // Mirror axiosInstance's 401 rule: sign out only when the token really expired.
  if (res.status === 401 && isTokenExpired(token)) {
    useAuthStore.getState().clearAuth().catch(() => {});
  }

  const data = await res.json().catch(() => ({}));
  clearTimeout(timer);
  if (!res.ok || !data.fileUrl) {
    throw { status: res.status, message: data.message || `Upload failed (${res.status})`, data };
  }
  return data.fileUrl as string;
};
