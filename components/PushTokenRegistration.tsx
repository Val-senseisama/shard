import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useMutation } from '@apollo/client';
import { REGISTER_PUSH_TOKEN } from '~/Graphql/PushNotifications';
import notificationService from '~/services/notificationService';
import { useUserStore } from '~/store/user.store';

/**
 * Component to register push token with backend
 * Must be rendered inside ApolloProvider
 */
export default function PushTokenRegistration() {
  const user = useUserStore((state) => state.user);
  // Whose notifications this phone receives. A yes/no flag stayed "yes" after a
  // logout, so the next person to log in was never registered.
  const [registeredFor, setRegisteredFor] = useState<string | null>(null);

  const [registerPushToken] = useMutation(REGISTER_PUSH_TOKEN, {
    onCompleted: (data) => {
      if (data?.registerPushToken?.success) {
        console.log('✅ Push token registered with backend');
      } else {
        console.error('❌ Failed to register push token:', data?.registerPushToken?.message);
      }
    },
    onError: (error) => {
      console.error('❌ Error sending push token to backend:', error);
    },
  });

  useEffect(() => {
    // Logging out unregisters the phone, so signing back in must register again.
    if (!user) {
      setRegisteredFor(null);
      return;
    }
    if (registeredFor === user.id) return;
    let current = true;

    const registerToken = async () => {
      try {
        // Wait for the token directly instead of polling
        let token = notificationService.getPushToken();
        if (!token) {
          token = await notificationService.registerForPushNotifications();
        }

        if (!current) return;
        if (token) {
          const { data } = await registerPushToken({
            variables: {
              token,
              platform: Platform.OS,
            },
          });
          if (current && data?.registerPushToken?.success) setRegisteredFor(user.id);
        } else {
          console.warn('⚠️ Push token not available');
        }
      } catch (error) {
        console.error('❌ Error getting push token:', error);
      }
    };

    registerToken();
    return () => {
      current = false;
    };
  }, [user, registeredFor]);

  return null; // This component has no UI
}
