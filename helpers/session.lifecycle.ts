import type { ApolloClient } from '@apollo/client';
import Session from '@/helpers/Session';
import WebSocketService from '~/helpers/WebSocketService';
import { useUserStore } from '~/store/user.store';

/**
 * Drops everything held in memory for one account. Without it, the next person
 * to log in on the phone sees the last one's goals and notes until the network
 * answers, and keeps receiving their live messages.
 */
async function forgetAccount(client: ApolloClient<object>) {
  WebSocketService.disconnect();
  useUserStore.getState().logout();
  await client.clearStore().catch((e) => console.error('Cache clear error:', e?.message));
}

/** Every logout goes through here. Tokens go first, so nothing refetches as the old user. */
export async function endSession(client: ApolloClient<object>) {
  await Session.clearAllCookies();
  await forgetAccount(client);
}

/** Every login goes through here. An expired session never reached `endSession`. */
export async function beginSession(
  client: ApolloClient<object>,
  { accessToken, refreshToken }: { accessToken: string; refreshToken: string }
) {
  await forgetAccount(client);
  await Session.setCookie('x-access-token', accessToken);
  await Session.setCookie('x-refresh-token', refreshToken);
}
