/**
 * Privacy-aware name utilities
 * Per requirements: freelancers must NEVER see client full names.
 */
export function getPrivacyAwareName(
  user: { name?: string; firstName?: string; lastName?: string; role?: string } | null | undefined,
  viewerRole: 'freelancer' | 'client' | 'admin' | undefined,
): string {
  if (!user) return 'User';

  const fullName =
    (user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`.trim()
      : null) ||
    user.name ||
    user.firstName ||
    user.lastName ||
    'User';

  // Privacy rule: freelancers see only initials for clients
  if (viewerRole === 'freelancer' && user.role === 'client') {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]?.toUpperCase() ?? ''} ${parts[parts.length - 1][0]?.toUpperCase() ?? ''}`;
    }
    return parts[0][0]?.toUpperCase() ?? 'U';
  }

  return fullName;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  }
  return (name[0] ?? 'U').toUpperCase();
}

export function formatCurrency(amount: number, currency: string = 'INR'): string {
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency;
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function formatTime(timestamp: string | Date): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDate(timestamp: string | Date): string {
  const d = new Date(timestamp);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return formatTime(timestamp);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getLocalTime(timezone?: string): string {
  try {
    return new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    });
  } catch {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
}
