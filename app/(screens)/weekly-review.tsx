import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Text, View } from 'react-native';
import { useMutation, useQuery } from '@apollo/client';
import Toast from 'react-native-toast-message';
import { READ_MY_WEEK, SET_WEEKLY_CHANGE } from '~/Graphql/Mutations';
import { GET_WEEKLY_REVIEW } from '~/Graphql/Queries';
import { useColorScheme } from '~/hooks/useColorScheme';
import { openPaywall } from '~/helpers/paywall';
import { FONT, hud, HudButton, HudLabel, Num } from '~/components/hud';
import { router } from 'expo-router';
import {
  accentText,
  AiNote,
  Body,
  NoteInput,
  Panel,
  ReviewScreen,
} from '~/components/review/ReviewScreen';

interface WeekGoal {
  title: string;
  done: number;
  missed: number;
}

/** `YYYY-MM-DD` → "14 Dec". Read as UTC, because the key is already the local day. */
const day = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/**
 * "When X, I'll Y". Naming the moment as well as the action is what makes a plan
 * stick (Gollwitzer & Sheeran 2006, 94 tests, d = .65). Stored as one sentence.
 */
const join = (when: string, then: string) => `When ${when.trim()}, I’ll ${then.trim()}`;
const split = (saved?: string | null) => {
  const m = saved?.match(/^When ([\s\S]*?), I’ll ([\s\S]*)$/);
  return m ? { when: m[1], then: m[2] } : { when: '', then: saved ?? '' };
};

/** The week across every goal, and the one thing to do differently. */
export default function WeeklyReviewScreen() {
  const isDark = useColorScheme() === 'dark';
  const c = hud(isDark);
  const { data, error, refetch } = useQuery(GET_WEEKLY_REVIEW, {
    fetchPolicy: 'cache-and-network',
  });
  const week = data?.getWeeklyReview;

  const [plan, setPlan] = useState<{ when: string; then: string } | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [save, { loading: saving }] = useMutation(SET_WEEKLY_CHANGE);
  const [readWeek, { loading: loadingReading }] = useMutation(READ_MY_WEEK);

  // Fill the box once from what was saved, and never over what's being typed.
  useEffect(() => {
    if (week) setPlan((v) => v ?? split(week.change));
  }, [week]);

  const onSave = async () => {
    Keyboard.dismiss();
    try {
      const { data: d } = await save({
        variables: { change: join(plan?.when ?? '', plan?.then ?? '') },
      });
      const res = d?.setWeeklyChange;
      Toast.show({
        type: res?.success ? 'success' : 'error',
        text1: res?.success ? 'Saved. You’ll see it again next week.' : res?.message,
      });
      if (res?.success) refetch().catch(() => {});
    } catch {
      Toast.show({ type: 'error', text1: 'Could not save that. Try again.' });
    }
  };

  const onRead = async () => {
    try {
      const { data: d } = await readWeek();
      const res = d?.readMyWeek;
      if (res?.success) setReading(res.reading);
      else if (res?.needsUpgrade) openPaywall('weekly_review');
      else Toast.show({ type: 'error', text1: res?.message || 'That didn’t work. Try again.' });
    } catch {
      Toast.show({ type: 'error', text1: 'That didn’t work. Check your connection.' });
    }
  };

  if (!week) {
    return (
      <ReviewScreen title="Your week" isDark={isDark}>
        {error ? (
          <View style={{ gap: 16 }}>
            <Body isDark={isDark} dim>
              Your week didn’t load.
            </Body>
            <HudButton
              label="Try again"
              onPress={() => refetch().catch(() => {})}
              isDark={isDark}
              size="lg"
              fullWidth
            />
          </View>
        ) : (
          <ActivityIndicator color={c.violet} style={{ marginTop: 40 }} />
        )}
      </ReviewScreen>
    );
  }

  const shownReading = reading ?? week.reading;
  const empty = week.done + week.missed === 0;

  return (
    <ReviewScreen title="Your week" isDark={isDark}>
      <HudLabel color={c.textDim} size={13} style={{ marginBottom: 14 }}>
        {`${day(week.weekStart)} to ${day(week.weekEnd)}`}
      </HudLabel>

      {!!week.lastChange && (
        <Panel isDark={isDark}>
          <HudLabel color={accentText(isDark)} style={{ marginBottom: 6 }}>
            Your plan from last week
          </HudLabel>
          <Body isDark={isDark}>{week.lastChange}</Body>
        </Panel>
      )}

      <Panel isDark={isDark}>
        {empty ? (
          <Body isDark={isDark} dim>
            Nothing was scheduled or finished this week.
          </Body>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 28, marginBottom: 14 }}>
              {[
                { label: 'Done', value: week.done, color: c.violet },
                { label: 'Still to do', value: week.missed, color: c.textDim },
              ].map((s) => (
                <View key={s.label}>
                  <Num color={s.color} size={28}>
                    {s.value}
                  </Num>
                  <HudLabel color={c.textDim}>{s.label}</HudLabel>
                </View>
              ))}
            </View>
            {week.goals.map((g: WeekGoal, i: number) => (
              <View
                key={i}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 10,
                  borderTopWidth: 1,
                  borderTopColor: c.panelBorder,
                }}>
                <Text
                  numberOfLines={2}
                  style={{ flex: 1, fontSize: 14, fontFamily: FONT.semibold, color: c.text }}>
                  {g.title}
                </Text>
                <Num color={c.textDim} size={13}>
                  {g.done} / {g.done + g.missed}
                </Num>
              </View>
            ))}
            {week.missed > 0 && (
              // Offer the way back in, not a tally of failures: of 54 programmes
              // in Milkman et al. 2021, rewarding a return after a miss did best.
              <HudButton
                label="Pick one back up"
                onPress={() => router.push('/(screens)/backlog')}
                isDark={isDark}
                variant="secondary"
                fullWidth
                style={{ marginTop: 12 }}
              />
            )}
          </>
        )}
      </Panel>

      {shownReading ? (
        <Panel isDark={isDark}>
          <Body isDark={isDark}>{shownReading}</Body>
          <AiNote isDark={isDark} />
        </Panel>
      ) : (
        !empty && (
          <HudButton
            label="What does this week say?"
            icon="sparkles-outline"
            onPress={onRead}
            loading={loadingReading}
            isDark={isDark}
            variant="secondary"
            fullWidth
            style={{ marginBottom: 14 }}
          />
        )
      )}

      <Text
        style={{
          marginTop: 10,
          marginBottom: 10,
          fontSize: 17,
          fontFamily: FONT.bold,
          color: c.text,
        }}>
        One change to try
      </Text>
      {(
        [
          ['when', 'When…', 'I finish dinner'],
          ['then', 'I’ll…', 'do one lesson before the TV goes on'],
        ] as const
      ).map(([key, label, example]) => (
        <View key={key} style={{ marginBottom: 12 }}>
          <HudLabel color={c.textDim} size={13} style={{ marginBottom: 6 }}>
            {label}
          </HudLabel>
          <NoteInput
            isDark={isDark}
            minHeight={52}
            value={plan?.[key] ?? ''}
            onChangeText={(text) => setPlan((p) => ({ when: '', then: '', ...p, [key]: text }))}
            maxLength={90}
            accessibilityLabel={label}
            placeholder={example}
          />
        </View>
      ))}
      <HudButton
        label="Save"
        onPress={onSave}
        loading={saving}
        disabled={
          !plan?.when.trim() || !plan.then.trim() || join(plan.when, plan.then) === week.change
        }
        isDark={isDark}
        size="lg"
        fullWidth
        style={{ marginTop: 12 }}
      />
    </ReviewScreen>
  );
}
