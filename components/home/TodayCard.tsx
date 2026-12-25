import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { useColorScheme } from '~/hooks/useColorScheme';
import { useQuery, useMutation, useApolloClient } from '@apollo/client';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Toast from 'react-native-toast-message';
import { GET_MY_SCHEDULE, MY_SIDE_QUESTS } from '~/Graphql/Queries';
import { COMPLETE_TASK, UNCOMPLETE_TASK } from '~/Graphql/Mutations';
import { useOfflineMutation } from '~/hooks/useOfflineMutation';
import { useScheduleStore, ScheduleTask } from '~/store/schedule.store';
import { useUserStore } from '~/store/user.store';
import { buildTodayPlan, daysFromToday, selectOverdue } from '~/helpers/todayPlan';
import { canUndo } from '~/helpers/undo';
import Animated, { LinearTransition } from 'react-native-reanimated';
import AnimatedPressable from '~/components/AnimatedPressable';
import RestartSheet from '~/components/RestartSheet';
import CelebrationOverlay from '~/components/CelebrationOverlay';
import TaskCheck, { TaskTitle } from '~/components/TaskCheck';
import { accentText } from '~/components/review/ReviewScreen';
import { haptic } from '~/helpers/motion';
import { hud, FONT, HudLabel, Num, ShardBar, HudSkeleton, RADIUS } from '~/components/hud';

/** Shared so every row settles on the same curve. */
const rowLayout = LinearTransition.duration(200);

const MAX_ROWS = 4;
/** Fewer than this is quicker to sort out one by one in the backlog. */
const RESTART_AT = 3;

const lookBack = (task: ScheduleTask) => {
  const [miniGoalId, taskIndex] = task.id.split('-');
  router.push({
    pathname: '/(screens)/session-check',
    params: { shardId: task.shardId, miniGoalId, taskIndex, title: task.title },
  });
};

const TaskRow = ({
  task,
  isDark,
  onToggle,
}: {
  task: ScheduleTask;
  isDark: boolean;
  onToggle: (task: ScheduleTask) => void;
}) => {
  const c = hud(isDark);
  const done = task.completed;
  const undoable = canUndo(task);
  return (
    <AnimatedPressable
      scaleDown={0.98}
      onPress={() => (!done || undoable) && onToggle(task)}
      disabled={done && !undoable}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: done && !undoable }}
      accessibilityLabel={task.title}
      accessibilityHint={
        done
          ? undoable
            ? 'Double tap to undo'
            : undefined
          : 'Double tap to mark complete'
      }
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
      <View style={{ marginRight: 12 }}>
        <TaskCheck done={done} isDark={isDark} disabled={done && !undoable} />
      </View>

      <View style={{ flex: 1 }}>
        <TaskTitle done={done} isDark={isDark} size={14} style={{ fontFamily: FONT.semibold }}>
          {task.title}
        </TaskTitle>
        {!!task.shardTitle && (
          <Text numberOfLines={1} style={{ fontSize: 12, fontFamily: FONT.regular, color: c.textFaint, marginTop: 2 }}>
            {task.shardTitle}
          </Text>
        )}
      </View>

      {undoable ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: RADIUS.pill,
            borderWidth: 1,
            borderColor: c.panelBorderStrong,
          }}>
          <Ionicons name="arrow-undo-outline" size={12} color={c.textDim} />
          <Text style={{ fontSize: 12, fontFamily: FONT.semibold, color: c.textDim }}>Undo</Text>
        </View>
      ) : (
        <Num color={done ? c.textFaint : c.ember} size={12}>
          +{task.xpReward} XP
        </Num>
      )}
    </AnimatedPressable>
  );
};

/**
 * "What do I do today" — the only module on Home that gives a reason to open
 * the app *daily*. Everything else is browsing. Completing inline closes the
 * loop (tap → XP → streak safe) without navigating anywhere.
 */
const TodayCard = ({ isDark: isDarkProp }: { isDark?: boolean }) => {
  const scheme = useColorScheme();
  const isDark = isDarkProp ?? scheme === 'dark';
  const c = hud(isDark);
  const client = useApolloClient();

  const [celebration, setCelebration] = useState<{ xpEarned: number; leveledUp: boolean; newLevel: number } | null>(
    null
  );

  // The STORE is the single source of truth for rendering, not the Apollo
  // cache. `markTaskComplete` writes to the store, so reading from Apollo here
  // would leave the row unticked after a tap — which made people tap again and
  // hit the server's "already completed" path (xpEarned: 0).
  const tasks = useScheduleStore((s) => s.tasks);
  const setSchedule = useScheduleStore((s) => s.setSchedule);
  const markLocalComplete = useScheduleStore((s) => s.markTaskComplete);
  const markLocalIncomplete = useScheduleStore((s) => s.markTaskIncomplete);
  const updateUser = useUserStore((s) => s.updateUser);

  const { data, loading, refetch } = useQuery(GET_MY_SCHEDULE, {
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });

  // Only the very first fetch (no cached data at all) should show a skeleton —
  // background refetches (pull-to-refresh, post-toggle) must not blank the card.
  const initialLoading = loading && data === undefined;

  // Sync query → store on every result. Using `onCompleted` here would miss
  // refetches (e.g. pull-to-refresh via client.refetchQueries), leaving the
  // store — which is what we render from — stale.
  useEffect(() => {
    if (data?.getMySchedule) setSchedule(data.getMySchedule);
  }, [data, setSchedule]);

  // Only consulted when today is empty, so it must never gate the card: a
  // failure here has to leave Home rendering exactly as it would have.
  const { data: questData } = useQuery(MY_SIDE_QUESTS, { fetchPolicy: 'cache-first' });

  // The one answer to "what should I do today", shared with the home-screen
  // widget so the two can never disagree. Also re-buckets by LOCAL day — the
  // server's `todaysTasks` is UTC. See helpers/todayPlan.ts.
  const plan = useMemo(
    () => buildTodayPlan(tasks, questData?.mySideQuests?.sideQuests ?? []),
    [tasks, questData]
  );
  const todaysTasks = plan.tasks;
  const lateCount = useMemo(() => selectOverdue(tasks).length, [tasks]);
  const [restarting, setRestarting] = useState(false);

  // A task already being completed must not be submitted twice; the second
  // request returns success with xpEarned: 0 and would show a "+0 XP" party.
  const inFlight = useRef<Set<string>>(new Set());
  // The task behind the celebration on screen, for its "How did it go?" button.
  const lastDone = useRef<ScheduleTask | null>(null);

  const [completeTask] = useOfflineMutation('COMPLETE_TASK', COMPLETE_TASK, {
    onCompleted: (result: any) => {
      const res = result?.completeTask;
      if (!res?.success) return;

      // Keep the header's XP/level in sync — otherwise Home still shows the old
      // XP until the next CURRENT_USER fetch.
      if (res.xpResult?.newXP != null) {
        updateUser({ xp: res.xpResult.newXP, level: res.xpResult.newLevel ?? undefined });
      }

      // Only celebrate a real award. `xpEarned: 0` means the server considered
      // it already done, and a "+0 XP" celebration is worse than none.
      const earned = res.xpEarned ?? 0;
      if (earned > 0) {
        setCelebration({
          xpEarned: earned,
          leveledUp: res.xpResult?.leveledUp ?? false,
          newLevel: res.xpResult?.newLevel ?? 1,
        });
      }

      // Pull server truth back in (streaks, sibling tasks in the same mini-goal).
      // Write the result to the store explicitly — onCompleted isn't guaranteed
      // to fire for a refetch.
      refetch()
        .then((r) => {
          if (r.data?.getMySchedule) setSchedule(r.data.getMySchedule);
        })
        .catch(() => {});

      // Earning XP changes your rank, but the leaderboard is a separate cached
      // query — without this the RankCard right below still shows the old XP.
      client.refetchQueries({ include: ['GetLeaderboard'] });
    },
  });

  const [uncompleteTask] = useMutation(UNCOMPLETE_TASK, {
    onCompleted: (result: any) => {
      const res = result?.uncompleteTask;
      if (!res?.success) {
        // Window closed, or not permitted — say so and restore the tick.
        Toast.show({ type: 'error', text1: res?.message || 'Could not undo that task.' });
        refetch()
          .then((r) => r.data?.getMySchedule && setSchedule(r.data.getMySchedule))
          .catch(() => {});
        return;
      }
      if (res.xpResult?.newXP != null) {
        updateUser({ xp: res.xpResult.newXP, level: res.xpResult.newLevel ?? undefined });
      }
      Toast.show({ type: 'success', text1: 'Task undone', text2: `${Math.abs(res.xpEarned ?? 0)} XP returned` });
      client.refetchQueries({ include: ['GetLeaderboard'] });
    },
    onError: () => Toast.show({ type: 'error', text1: 'Could not undo that task.' }),
  });

  const handleToggle = useCallback(
    async (task: ScheduleTask) => {
      if (inFlight.current.has(task.id)) return;

      const [miniGoalId, taskIndexStr] = task.id.split('-');
      const taskIndex = parseInt(taskIndexStr, 10);
      const vars = { shardId: task.shardId, miniGoalId, taskIndex };

      inFlight.current.add(task.id);
      try {
        if (task.completed) {
          if (!canUndo(task)) return; // window closed — row is inert, not tappable
          // Fire the haptic with the OPTIMISTIC state change, not after the
          // network call — the feedback has to land with the finger, otherwise
          // it reads as a delayed glitch rather than a response.
          haptic.undo();
          markLocalIncomplete(task.id);
          await uncompleteTask({ variables: vars });
        } else {
          haptic.complete();
          markLocalComplete(task.id);
          lastDone.current = task;
          await completeTask(vars);
        }
      } catch (err) {
        console.error('Task toggle error:', err);
      } finally {
        inFlight.current.delete(task.id);
      }
    },
    [completeTask, uncompleteTask, markLocalComplete, markLocalIncomplete]
  );

  const doneCount = todaysTasks.filter((t) => t.completed).length;
  const total = todaysTasks.length;

  // On a fallback day the suggestion is a real task borrowed from another day,
  // so look the original back up and render it through TaskRow. That buys the
  // tick, the XP line and the undo window for free, and — more to the point —
  // means completing it goes down the same path as any other task rather than a
  // second implementation that could drift.
  const fallbackTask = useMemo(() => {
    const s = plan.suggestion;
    if (!s || s.kind !== 'task') return null;
    return tasks.find((t) => t.id === s.id) ?? null;
  }, [plan.suggestion, tasks]);

  // One line that explains both why the card is empty and why this particular
  // thing is being offered. Says "nothing scheduled" every time, because that
  // is still true and hiding it would make a borrowed task look like a plan.
  const fallbackReason = useMemo(() => {
    if (plan.source === 'overdue') {
      const late = -daysFromToday(fallbackTask?.dueDate);
      return `Nothing scheduled — this one is ${late} day${late === 1 ? '' : 's'} late`;
    }
    if (plan.source === 'sideQuest') return 'Nothing scheduled — a side quest keeps your streak';
    if (plan.source === 'upcoming') {
      const away = daysFromToday(fallbackTask?.dueDate);
      return away <= 1
        ? 'Nothing scheduled — get a head start on tomorrow'
        : `Nothing scheduled — get a head start on something due in ${away} days`;
    }
    return null;
  }, [plan.source, fallbackTask]);
  const allDone = total > 0 && doneCount === total;
  const xpToday = todaysTasks.filter((t) => t.completed).reduce((sum, t) => sum + (t.xpReward || 0), 0);
  const visible = todaysTasks.slice(0, MAX_ROWS);
  const overflow = total - visible.length;

  // Most recently completed task that's still inside the undo window.
  const lastUndoable = todaysTasks
    .filter(canUndo)
    .sort((a, b) => Number(b.completedAt) - Number(a.completedAt))[0];

  // Stays after the celebration has gone, for anyone who wasn't ready then.
  const latestDone = todaysTasks
    .filter((t) => t.completed && t.completedAt)
    .sort((a, b) => Number(b.completedAt) - Number(a.completedAt))[0];

  return (
    <>
      <View
        style={{
          backgroundColor: c.panel,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: c.panelBorder,
          padding: 16,
          marginTop: 16,
        }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <HudLabel color={c.text} size={15}>
            Today
          </HudLabel>
          {!initialLoading && total > 0 && (
            <Num color={allDone ? c.violet : c.textDim} size={12}>
              {doneCount} / {total}
            </Num>
          )}
        </View>

        {!initialLoading && total > 0 && (
          <ShardBar progress={doneCount / total} isDark={isDark} height={5} style={{ marginTop: 10 }} />
        )}

        {initialLoading ? (
          <View style={{ marginTop: 14, gap: 4 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
                <HudSkeleton isDark={isDark} width={22} height={22} radius={11} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <HudSkeleton isDark={isDark} width={i === 1 ? '55%' : '75%'} height={14} radius={4} />
                </View>
                <HudSkeleton isDark={isDark} width={40} height={12} radius={4} style={{ marginLeft: 12 }} />
              </View>
            ))}
          </View>
        ) : total === 0 ? (
          // The planner had nothing for today. That is not the same as the user
          // having nothing to do, and it used to be reported as if it were —
          // while the streak, which counts activity and ignores the schedule,
          // quietly ran out. helpers/todayPlan.ts finds the next best thing.
          <View style={{ paddingTop: 14 }}>
            {fallbackReason && (
              <Text style={{ fontSize: 13, fontFamily: FONT.regular, color: c.textDim }}>
                {fallbackReason}
              </Text>
            )}

            {fallbackTask ? (
              <TaskRow task={fallbackTask} isDark={isDark} onToggle={handleToggle} />
            ) : plan.suggestion ? (
              <AnimatedPressable
                scaleDown={0.98}
                onPress={() => router.push('/(screens)/side-quests')}
                accessibilityLabel={`Side quest: ${plan.suggestion.title}`}
                style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ fontSize: 14, fontFamily: FONT.semibold, color: c.text }}>
                    {plan.suggestion.title}
                  </Text>
                  {plan.suggestion.xpReward > 0 && (
                    <Num color={c.ember} size={12} style={{ marginTop: 3 }}>
                      +{plan.suggestion.xpReward} XP
                    </Num>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.textFaint} />
              </AnimatedPressable>
            ) : (
              // Genuinely nothing anywhere — no tasks, no side quests. The only
              // honest version of the old copy, and now rare.
              <AnimatedPressable
                scaleDown={0.98}
                onPress={() => router.push('/(screens)/(tabs)/schedule')}
                style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: FONT.semibold, color: c.textDim }}>
                    Nothing scheduled today
                  </Text>
                  <Text style={{ fontSize: 13, fontFamily: FONT.regular, color: c.violet, marginTop: 3 }}>
                    Plan my day
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.textFaint} />
              </AnimatedPressable>
            )}
          </View>
        ) : allDone ? (
          <View style={{ paddingTop: 14 }}>
            <Text style={{ fontSize: 15, fontFamily: FONT.bold, color: c.text }}>Today cleared 🔥</Text>
            <Text style={{ fontSize: 13, fontFamily: FONT.regular, color: c.textDim, marginTop: 3 }}>
              <Num color={c.ember} size={13}>
                +{xpToday} XP
              </Num>{' '}
              earned · streak safe
            </Text>
            {/* Clearing the last task swaps the list out for this panel — without
                this the undo window would be unreachable exactly when you mis-tap. */}
            {lastUndoable && (
              <AnimatedPressable
                scaleDown={0.97}
                onPress={() => handleToggle(lastUndoable)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12 }}>
                <Ionicons name="arrow-undo-outline" size={13} color={c.textDim} />
                <Text style={{ fontSize: 13, fontFamily: FONT.semibold, color: c.textDim }}>
                  Undo "{lastUndoable.title}"
                </Text>
              </AnimatedPressable>
            )}
          </View>
        ) : (
          <View style={{ marginTop: 4 }}>
            {visible.map((task) => (
              // `layout` makes the list settle instead of jumping when a row's
              // height changes — the undo chip appearing used to snap everything
              // below it down by ~20px.
              <Animated.View key={task.id} layout={rowLayout}>
                <TaskRow task={task} isDark={isDark} onToggle={handleToggle} />
              </Animated.View>
            ))}
            {overflow > 0 && (
              <AnimatedPressable
                scaleDown={0.98}
                onPress={() => router.push('/(screens)/(tabs)/schedule')}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: 10 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.semibold, color: c.violet }}>
                  {overflow} more
                </Text>
                <Ionicons name="chevron-forward" size={15} color={c.violet} style={{ marginLeft: 2 }} />
              </AnimatedPressable>
            )}
          </View>
        )}

        {!initialLoading && lateCount >= RESTART_AT && (
          <AnimatedPressable
            scaleDown={0.98}
            onPress={() => setRestarting(true)}
            accessibilityRole="button"
            accessibilityLabel={`${lateCount} tasks late. Restart from today`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, marginTop: 6 }}>
            <Ionicons name="refresh" size={15} color={c.violet} />
            <Text style={{ flex: 1, fontSize: 13, fontFamily: FONT.semibold, color: accentText(isDark) }}>
              Restart from today
            </Text>
            <Num color={c.ember} size={12}>
              {lateCount} late
            </Num>
          </AnimatedPressable>
        )}

        {!initialLoading && latestDone && (
          <AnimatedPressable
            scaleDown={0.98}
            onPress={() => lookBack(latestDone)}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, marginTop: 6 }}>
            <Ionicons name="chatbubble-ellipses-outline" size={15} color={c.violet} />
            <Text
              numberOfLines={1}
              style={{ flex: 1, fontSize: 13, fontFamily: FONT.semibold, color: accentText(isDark) }}>
              How did “{latestDone.title}” go?
            </Text>
          </AnimatedPressable>
        )}
      </View>

      <RestartSheet visible={restarting} onClose={() => setRestarting(false)} isDark={isDark} />

      <CelebrationOverlay
        visible={!!celebration}
        xpEarned={celebration?.xpEarned ?? 0}
        leveledUp={celebration?.leveledUp ?? false}
        newLevel={celebration?.newLevel ?? 1}
        onClose={() => setCelebration(null)}
        onLookBack={() => lastDone.current && lookBack(lastDone.current)}
      />
    </>
  );
};

export default React.memo(TodayCard);
