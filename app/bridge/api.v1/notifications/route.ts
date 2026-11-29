import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getAccountNotifications, NOTIFICATIONS_PAGE_SIZE } from '@/services/notifications/notifications-service';

// Return account-scoped notifications in the standard API envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Load a page of notifications for the authenticated account.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  const url = new URL(request.url);
  const offset = Math.max(0, Math.floor(Number(url.searchParams.get('offset')) || 0));
  const requestedLimit = Math.floor(Number(url.searchParams.get('limit')) || NOTIFICATIONS_PAGE_SIZE);
  const limit = Math.min(Math.max(1, requestedLimit), 50);

  try {
    const notifications = await getAccountNotifications(account.accountId, offset, limit);
    return apiResponse({ notifications, hasMore: notifications.length === limit });
  } catch (cause) {
    return apiResponse({ code: 'notificationsunavailable', description: cause instanceof Error ? cause.message : 'Unable to load notifications.' }, 500);
  }
}
