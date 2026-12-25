import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useApolloClient, useMutation } from '@apollo/client';
import Toast from 'react-native-toast-message';
import { RESTART_FROM_TODAY } from '~/Graphql/Mutations';
import { hud, FONT, HudButton, Num, Sheet } from '~/components/hud';

/**
 * One tap to put every late task back on the calendar.
 *
 * It shows what will move before anything does, using the server's own plan, so
 * the numbers here can't disagree with the result.
 */
interface Plan {
  lateMoved: number;
  pushedBack: number;
  lastDate: string | null;
  pastDeadline: number;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  isDark: boolean;
}

/** The server runs in UTC, so the phone has to say when its day starts. */
const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return { todayStart: String(d.getTime()), weekday: d.getDay() };
};

const plural = (n: number, word: string) => `${word}${n === 1 ? '' : 's'}`;

export default function RestartSheet({ visible, onClose, isDark }: Props) {
  const c = hud(isDark);
  const client = useApolloClient();
  const [restart] = useMutation(RESTART_FROM_TODAY);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let current = true;
    setPlan(null);
    setError(null);
    restart({ variables: { ...today(), dryRun: true } })
      .then(({ data }) => {
        if (!current) return;
        const res = data?.restartFromToday;
        if (res?.success) setPlan(res);
        else setError(res?.message ?? 'Could not load your tasks.');
      })
      .catch(() => current && setError('Could not load your tasks. Check your connection.'));
    return () => {
      current = false;
    };
  }, [visible, restart]);

  const confirm = useCallback(async () => {
    setBusy(true);
    try {
      const { data } = await restart({ variables: { ...today(), dryRun: false } });
      const res = data?.restartFromToday;
      Toast.show({
        type: res?.success ? 'success' : 'error',
        text1: res?.message ?? 'Could not move your tasks.',
      });
      if (res?.success) onClose();
      // Also after a failure: some of the tasks may have moved.
      client.refetchQueries({ include: ['GetMySchedule'] });
    } catch {
      Toast.show({ type: 'error', text1: 'Could not move your tasks. Check your connection.' });
    } finally {
      setBusy(false);
    }
  }, [restart, client, onClose]);

  const body = { fontFamily: FONT.regular, fontSize: 14, lineHeight: 21, color: c.textDim } as const;
  const n = (value: number) => (
    <Num color={c.text} size={14}>
      {value}
    </Num>
  );

  return (
    <Sheet visible={visible} onClose={onClose} isDark={isDark}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 28, gap: 10 }}>
        <Text style={{ fontFamily: FONT.bold, fontSize: 17, color: c.text }}>Restart from today</Text>

        {error ? (
          <Text style={body}>{error}</Text>
        ) : !plan ? (
          <ActivityIndicator color={c.violet} style={{ marginVertical: 24 }} />
        ) : plan.lateMoved === 0 ? (
          <Text style={body}>None of your own goals have late tasks.</Text>
        ) : (
          <>
            <Text style={body}>
              {n(plan.lateMoved)} late {plural(plan.lateMoved, 'task')} will be spread over your working days
              {plan.lastDate
                ? `, finishing by ${new Date(Number(plan.lastDate)).toLocaleDateString(undefined, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}`
                : ''}
              . Finished work stays as it is.
            </Text>
            {plan.pushedBack > 0 && (
              <Text style={body}>
                {n(plan.pushedBack)} later {plural(plan.pushedBack, 'task')} will move back to make room.
              </Text>
            )}
            {plan.pastDeadline > 0 && (
              <Text style={[body, { color: c.ember }]}>
                {plan.pastDeadline} {plural(plan.pastDeadline, 'task')} will land after the goal’s deadline.
              </Text>
            )}
          </>
        )}

        <View style={{ marginTop: 10, gap: 8 }}>
          {!!plan && plan.lateMoved > 0 && (
            <HudButton label="Restart from today" onPress={confirm} loading={busy} isDark={isDark} fullWidth />
          )}
          <HudButton
            label={plan && plan.lateMoved > 0 ? 'Not now' : 'Close'}
            variant="ghost"
            onPress={onClose}
            disabled={busy}
            isDark={isDark}
            fullWidth
          />
        </View>
      </View>
    </Sheet>
  );
}
