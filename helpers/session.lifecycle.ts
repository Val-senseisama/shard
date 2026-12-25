import type { ApolloClient } from '@apollo/client';
import { jwtDecode } from 'jwt-decode';
import Session from '@/helpers/Session';
import WebSocketService from '~/helpers/WebSocketService';
import { advanceSessionEpoch } from '~/helpers/sessionEpoch';
import { endEntitlementGrace } from '~/helpers/entitlementGrace';
import { resetWidget } from '~/helpers/widget';
import { UNREGISTER_PUSH_TOKEN } from '~/Graphql/PushNotifications';
import notificationService from '~/services/notificationService';
import { clearAccountData } from '~/services/db';
import { useUserStore } from '~/store/user.store';
import { useShardStore } from '~/store/shard.store';
import { useScheduleStore } from '~/store/schedule.store';
import { useFriendsStore } from '~/store/friends.store';

// Logging out must not hang on a bad connection.
const UNREGISTER_TIMEOUT_MS = 3000;

/** Drops the tokens and everything held in memory for one account. */
async function forgetAccount(client: ApolloClient<object>) {
  // Advanced on both sides of the clear: a request that starts in between still
  // reads the old tokens, and its reply must not be allowed to save them again.
  advanceSessionEpoch();
  await Session.clearAllCookies();
  advanceSessionEpoch();

  WebSocketService.disconnect();
  endEntitlementGrace();
  useUserStore.getState().logout();
  useShardStore.setState({ shards: [], currentShard: null });
  useScheduleStore.setState({ tasks: [], todaysTasks: [], tasksByDate: {} });
  useFriendsStore.setState({ friends: [], searchQuery: '' });
  await client.clearStore().catch((e) => console.error('Cache clear error:', e?.message));
}

/** Drops what is saved on the phone: offline copies, unsent changes, the widget. */
async function forgetSavedData() {
  resetWidget();
  await clearAccountData().catch((e) => console.error('Local data clear error:', e?.message));
}

/** Stops this phone receiving the account's notifications. Needs its tokens. */
async function unregisterPush(client: ApolloClient<object>) {
  const token = notificationService.getPushToken();
  if (!token) return;
  await Promise.race([
    client.mutate({ mutation: UNREGISTER_PUSH_TOKEN, variables: { token } }).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, UNREGISTER_TIMEOUT_MS)),
  ]);
}

/** Every logout goes through here. */
export async function endSession(client: ApolloClient<object>) {
  await unregisterPush(client);
  await forgetAccount(client);
  await forgetSavedData();
}

/** Every login goes through here. An expired session never reached `endSession`. */
export async function beginSession(
  client: ApolloClient<object>,
  { accessToken, refreshToken }: { accessToken: string; refreshToken: string }
) {
  // Someone signing back in after their session expired keeps the work they did
  // offline. Anyone else starts clean.
  const previousId = useUserStore.getState().user?.id;
  const sameUser = !!previousId && previousId === jwtDecode<{ id?: string }>(accessToken).id;

  await forgetAccount(client);
  if (!sameUser) await forgetSavedData();
  await Session.setCookie('x-access-token', accessToken);
  await Session.setCookie('x-refresh-token', refreshToken);
}
