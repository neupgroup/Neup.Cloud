const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type AccountNotification = {
  id: string;
  title: string | null;
  message: string | null;
  type: string;
  action: string | null;
  read: boolean;
  createdAt: string;
  detail: unknown;
};

type NotificationsResponse = { result?: { notifications: AccountNotification[]; hasMore: boolean }; error?: { description?: string } };

// Load a page of notifications for the authenticated account.
export async function getAccountNotifications(token: string, offset = 0, limit = 20) {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/notifications?${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as NotificationsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load account notifications.');
  return payload.result;
}
