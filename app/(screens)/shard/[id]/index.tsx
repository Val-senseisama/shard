import React, { useState, useMemo, useCallback, useRef, memo } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { useColorScheme } from '~/hooks/useColorScheme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '~/store/user.store';
import BriefEditor from '~/components/new-shard/BriefEditor';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery, useMutation } from '@apollo/client';
import { GET_SHARD, GET_SHARD_SCHEDULE, GET_SHARD_ANALYTICS } from '~/Graphql/Queries';
import {
  COMPLETE_TASK,
  UNCOMPLETE_TASK,
  COMPLETE_SHARD,
  CREATE_SHARD_CHAT,
  CATCH_UP_TO_TASK,
  UNDO_CATCH_UP,
} from '~/Graphql/Mutations';
import Toast from 'react-native-toast-message';
import CatchUpSheet, { type CatchUpTarget } from '~/components/shard/CatchUpSheet';
import CelebrationOverlay from '~/components/CelebrationOverlay';
import { useAppStore } from '~/store/app.store';
import AnimatedPressable from '~/components/AnimatedPressable';
import { FONT, HudButton, RADIUS } from '~/components/hud';

import {
  ACCENT,
  ACCENT_COLORS,
  t,
  getCardShadow,
  useSkeletonOpacity,
} from '~/components/shard/constants';
import { Skeleton } from '~/components/shard/Skeleton';
import { PageSkeleton } from '~/components/shard/PageSkeleton';
import { DonutChart } from '~/components/shard/DonutChart';
import { MiniBarChart } from '~/components/shard/MiniBarChart';
import { GoalCard } from '~/components/shard/GoalCard';
import { ScheduleTaskCard } from '~/components/shard/ScheduleTaskCard';
import { haptic } from '~/helpers/motion';
import { ParticipantAvatar } from '~/components/shard/ParticipantAvatar';

// ─── Static constants ──────────────────────────────────────────────
const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&auto=format&fit=crop&q=80';
const GRADIENT_COLORS: [string, string] = ['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.55)'];
const TABS = ['overview', 'progress', 'schedule'] as const;
type TabName = (typeof TABS)[number];
const SCROLL_STYLE = { flex: 1 };
const SCROLL_CONTENT = { paddingBottom: 100 };

// ─── Styles ────────────────────────────────────────────────────────
const S = StyleSheet.create({
  heroContainer: { height: 280 },
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  heroTitle: {
    fontSize: 28,
    fontFamily: FONT.extrabold,
    color: '#fff',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroTitleArea: { flex: 1, justifyContent: 'center', marginTop: 44, marginBottom: 40 },
  safeHeader: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnGroup: { flexDirection: 'row', gap: 8 },
  participantsRow: { marginTop: -34, paddingBottom: 12 },
  participantsInner: {
    flexDirection: 'row',
    gap: 16,
    // flexGrow so a handful stays centred; paddingHorizontal so the first and
    // last avatar aren't flush against the screen edge once it does scroll.
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  sectionLabel: {
    fontSize: 10,
    fontFamily: FONT.extrabold,
    letterSpacing: 0.2,
  },
  statRow: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, borderRadius: RADIUS.md, padding: 16 },
  statLabelTxt: {
    fontSize: 10,
    fontFamily: FONT.extrabold,
    letterSpacing: 0.2,
    color: 'rgba(255,255,255,0.7)',
  },
  statValueTxt: { fontSize: 28, fontFamily: FONT.extrabold, color: '#fff', marginTop: 4 },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', paddingVertical: 80 },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
});

// ─── ShardLoadError ───────────────────────────────────────────────
/**
 * Shown when the shard query fails with nothing cached to fall back on.
 *
 * Previously an error left `shard` undefined, which fell through to the page
 * skeleton — so a dropped connection looked identical to loading and sat there
 * shimmering forever with no way back and no way to retry.
 */
const ShardLoadError = memo(
  ({ isDark, message, onRetry }: { isDark: boolean; message?: string; onRetry: () => void }) => {
    const theme = t(isDark);
    return (
      <View style={[{ flex: 1, backgroundColor: theme.bg }, S.emptyCenter]}>
        <View style={[S.emptyIconBg, { backgroundColor: theme.trackBg }]}>
          <Ionicons name="cloud-offline-outline" size={34} color={theme.textSecondary} />
        </View>
        <Text style={{ fontSize: 16, fontFamily: FONT.bold, color: theme.text, marginBottom: 6 }}>
          Couldn&apos;t load this quest
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: theme.textSecondary,
            textAlign: 'center',
            paddingHorizontal: 40,
            marginBottom: 20,
          }}>
          {message || 'Check your connection and try again.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <HudButton label="Retry" size="md" isDark={isDark} onPress={onRetry} />
          <HudButton
            label="Go back"
            size="md"
            variant="ghost"
            isDark={isDark}
            onPress={() => router.back()}
          />
        </View>
      </View>
    );
  }
);
ShardLoadError.displayName = 'ShardLoadError';

// ─── ProgressGoalRow ──────────────────────────────────────────────
interface GoalStat {
  title: string;
  pct: number;
  color: string;
  total: number;
  done: number;
}
const ProgressGoalRow = memo(({ g, isDark }: { g: GoalStat; isDark: boolean }) => {
  const theme = t(isDark);
  const shadow = getCardShadow(isDark);
  return (
    <View
      style={{
        backgroundColor: theme.card,
        borderRadius: RADIUS.md,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        ...(shadow as any),
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: `${g.color}15`,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontSize: 14, fontFamily: FONT.extrabold, color: g.color }}>{g.pct}%</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, fontFamily: FONT.semibold, color: theme.text }} numberOfLines={1}>
          {g.title}
        </Text>
        <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 2 }}>
          {g.done}/{g.total} tasks
        </Text>
      </View>
      <View
        style={{
          width: 60,
          height: 4,
          borderRadius: 2,
          backgroundColor: theme.trackBg,
          overflow: 'hidden',
        }}>
        <View
          style={{ height: 4, borderRadius: 2, backgroundColor: g.color, width: `${g.pct}%` }}
        />
      </View>
    </View>
  );
});

// ─── OverviewTab ──────────────────────────────────────────────────
interface OverviewTabProps {
  visible: boolean;
  shard: any;
  isDark: boolean;
  expandedSummary: boolean;
  setExpandedSummary: (v: boolean) => void;
  onComplete: (miniGoalId: string, taskIndex: number, completed: boolean) => void;
  /** Owner-only. Absent for participants, which is what hides the control. */
  onEditBrief?: () => void;
  /** Long-press a task to complete it and everything before it. */
  onCatchUp?: (miniGoalId: string, taskIndex: number) => void;
  /** Set only when enough work is overdue to be worth offering a bulk fix. */
  behind?: { count: number; miniGoalId: string; taskIndex: number } | null;
}
const OverviewTab = memo(
  ({
    visible,
    shard,
    isDark,
    expandedSummary,
    setExpandedSummary,
    onComplete,
    onEditBrief,
    onCatchUp,
    behind,
  }: OverviewTabProps) => {
    const theme = t(isDark);
    const shadow = getCardShadow(isDark);
    return (
      <View
        style={{
          display: visible ? 'flex' : 'none',
          gap: 16,
          paddingHorizontal: 20,
          paddingTop: 16,
        }}>
        {/* Summary card */}
        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: RADIUS.md,
            padding: 16,
            borderLeftWidth: 4,
            borderLeftColor: ACCENT,
            ...(shadow as any),
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Text style={[S.sectionLabel, { color: theme.textSecondary, flex: 1 }]}>
              SHARD SUMMARY
            </Text>
            {/* The brief drives the coach, reflections and nudge copy, so a
                wrong one quietly skews all of them — it has to be correctable. */}
            {!!onEditBrief && (
              <AnimatedPressable
                onPress={onEditBrief}
                hitSlop={8}
                accessibilityLabel="Edit what this quest is about"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="create-outline" size={14} color={ACCENT} />
                <Text style={{ color: ACCENT, fontSize: 12, fontFamily: FONT.semibold }}>
                  About
                </Text>
              </AnimatedPressable>
            )}
          </View>
          <Text
            style={{ fontSize: 14, lineHeight: 22, color: theme.text }}
            numberOfLines={expandedSummary ? undefined : 3}>
            {shard.description || 'No description provided.'}
          </Text>
          {shard.description && shard.description.length > 120 && (
            <AnimatedPressable
              onPress={() => setExpandedSummary(!expandedSummary)}
              scaleDown={0.95}
              style={{
                alignSelf: 'center',
                marginTop: 12,
                backgroundColor: ACCENT,
                paddingHorizontal: 20,
                paddingVertical: 8,
                borderRadius: RADIUS.md,
              }}>
              <Text style={{ color: '#fff', fontSize: 13, fontFamily: FONT.semibold }}>
                {expandedSummary ? 'Show Less' : 'Read More'}
              </Text>
            </AnimatedPressable>
          )}
        </View>

        <Text style={[S.sectionLabel, { color: theme.textSecondary }]}>SHARD GOALS</Text>

        {/* The discoverable half of catch-up. Falling behind is the moment a
            quest gets abandoned, and the only thing on offer until now was
            ticking twelve boxes one at a time. This also teaches that the
            long-press on any task exists. */}
        {behind && onCatchUp && (
          <AnimatedPressable
            onPress={() => onCatchUp(behind.miniGoalId, behind.taskIndex)}
            accessibilityLabel={`You are ${behind.count} tasks behind. Catch up.`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderRadius: RADIUS.md,
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.border,
            }}>
            <Ionicons name="time-outline" size={18} color={theme.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontFamily: FONT.semibold, color: theme.text }}>
                You&apos;re {behind.count} tasks behind
              </Text>
              <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 1 }}>
                Catch up in one go, or long-press any task
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </AnimatedPressable>
        )}

        {shard.minigoals?.map((goal: any, idx: number) => (
          <GoalCard
            key={goal.id}
            goal={goal}
            idx={idx}
            isDark={isDark}
            onComplete={onComplete}
            onCatchUp={onCatchUp}
          />
        ))}
      </View>
    );
  }
);

// ─── ProgressTab ──────────────────────────────────────────────────
interface ProgressTabProps {
  visible: boolean;
  isDark: boolean;
  analyticsLoading: boolean;
  analyticsData: any;
  goalStats: GoalStat[];
  completion: number;
  totalTasks: number;
  completedTasks: number;
  skeletonAnim: any;
}
const ProgressTab = memo(
  ({
    visible,
    isDark,
    analyticsLoading,
    analyticsData,
    goalStats,
    completion,
    totalTasks,
    completedTasks,
    skeletonAnim,
  }: ProgressTabProps) => {
    const theme = t(isDark);
    const shadow = getCardShadow(isDark);
    return (
      <View
        style={{
          display: visible ? 'flex' : 'none',
          gap: 16,
          paddingHorizontal: 20,
          paddingTop: 16,
        }}>
        {analyticsLoading || !analyticsData ? (
          <>
            <View style={S.statRow}>
              {[ACCENT, '#6366f1'].map((bg) => (
                <View key={bg} style={[S.statCard, { backgroundColor: bg, gap: 8 }]}>
                  <Skeleton
                    width={60}
                    height={10}
                    style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                    animStyle={skeletonAnim}
                  />
                  <Skeleton
                    width={40}
                    height={24}
                    style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                    animStyle={skeletonAnim}
                  />
                </View>
              ))}
            </View>
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: RADIUS.md,
                padding: 20,
                alignItems: 'center',
                ...(shadow as any),
              }}>
              <Skeleton
                width={120}
                height={120}
                style={{ borderRadius: 60 }}
                animStyle={skeletonAnim}
              />
            </View>
          </>
        ) : (
          <>
            {/* Stat cards */}
            <View style={S.statRow}>
              <View style={[S.statCard, { backgroundColor: ACCENT }]}>
                <Text style={S.statLabelTxt}>Completed</Text>
                <Text style={S.statValueTxt}>{completedTasks}</Text>
              </View>
              <View style={[S.statCard, { backgroundColor: '#6366f1' }]}>
                <Text style={S.statLabelTxt}>Remaining</Text>
                <Text style={S.statValueTxt}>{totalTasks - completedTasks}</Text>
              </View>
            </View>

            {/* Donut chart */}
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: RADIUS.md,
                padding: 20,
                alignItems: 'center',
                ...(shadow as any),
              }}>
              <Text style={[S.sectionLabel, { color: theme.textSecondary, marginBottom: 16 }]}>
                OVERALL COMPLETION
              </Text>
              <DonutChart percentage={completion} isDark={isDark} />
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 12 }}>
                {completedTasks} of {totalTasks} tasks done
              </Text>
            </View>

            {/* Bar chart */}
            {goalStats.length > 0 && (
              <View
                style={{
                  backgroundColor: theme.card,
                  borderRadius: RADIUS.md,
                  padding: 16,
                  ...(shadow as any),
                }}>
                <Text style={[S.sectionLabel, { color: theme.textSecondary, marginBottom: 8 }]}>
                  GOAL BREAKDOWN
                </Text>
                <MiniBarChart goals={goalStats} isDark={isDark} />
              </View>
            )}

            {/* Per-goal rows */}
            {goalStats.map((g, i) => (
              <ProgressGoalRow key={i} g={g} isDark={isDark} />
            ))}
          </>
        )}
      </View>
    );
  }
);

// ─── ScheduleTab ──────────────────────────────────────────────────
interface ScheduleTabProps {
  visible: boolean;
  isDark: boolean;
  scheduleLoading: boolean;
  scheduleData: any;
  scheduleTasksList: any[];
  onToggle: (task: any) => void;
  skeletonAnim: any;
}
const ScheduleTab = memo(
  ({
    visible,
    isDark,
    scheduleLoading,
    scheduleData,
    scheduleTasksList,
    onToggle,
    skeletonAnim,
  }: ScheduleTabProps) => {
    const theme = t(isDark);
    const shadow = getCardShadow(isDark);
    return (
      <View
        style={{
          display: visible ? 'flex' : 'none',
          paddingHorizontal: 20,
          paddingTop: 16,
        }}>
        {scheduleLoading || !scheduleData ? (
          <View style={{ gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  backgroundColor: theme.card,
                  borderRadius: RADIUS.md,
                  overflow: 'hidden',
                  flexDirection: 'row',
                  ...(shadow as any),
                }}>
                <View style={{ width: 4, backgroundColor: theme.border }} />
                <View style={{ flex: 1, padding: 16, gap: 10 }}>
                  <Skeleton width="40%" height={12} animStyle={skeletonAnim} />
                  <Skeleton width="70%" height={16} animStyle={skeletonAnim} />
                  <Skeleton
                    width={60}
                    height={22}
                    style={{ borderRadius: RADIUS.xs }}
                    animStyle={skeletonAnim}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : scheduleTasksList.length > 0 ? (
          <View style={{ gap: 12 }}>
            {scheduleTasksList.map((task: any, index: number) => (
              <ScheduleTaskCard
                key={task.id}
                task={task}
                color={ACCENT_COLORS[index % ACCENT_COLORS.length]}
                isDark={isDark}
                onToggle={onToggle}
              />
            ))}
          </View>
        ) : (
          <View style={S.emptyCenter}>
            <View
              style={[
                S.emptyIconBg,
                { backgroundColor: isDark ? 'rgba(124,58,237,0.1)' : 'rgba(124,58,237,0.06)' },
              ]}>
              <Ionicons name="calendar-outline" size={36} color={ACCENT} />
            </View>
            <Text style={{ fontSize: 14, color: theme.textSecondary, textAlign: 'center' }}>
              No scheduled tasks yet
            </Text>
          </View>
        )}
      </View>
    );
  }
);

// ═══════════════════════════════════════════════════════════════════
//  Main page
// ═══════════════════════════════════════════════════════════════════
const ShardDetail = () => {
  const { id } = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState<TabName>('overview');
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { addAlert } = useAppStore();
  const { width: screenWidth } = useWindowDimensions();

  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationData, setCelebrationData] = useState({
    xpEarned: 0,
    leveledUp: false,
    newLevel: 0,
  });
  const [expandedSummary, setExpandedSummary] = useState(false);
  const [editingBrief, setEditingBrief] = useState(false);
  // Only the owner set the brief, and only the owner's answers drive the AI —
  // a participant editing it would be rewriting someone else's intent.
  const currentUserId = useUserStore((st) => st.user?.id);
  const [refreshing, setRefreshing] = useState(false);

  // ─── Queries ──────────────────────────────────────────────────────
  const {
    data: shardData,
    error: shardError,
    refetch: refetchShard,
  } = useQuery(GET_SHARD, {
    variables: { id },
    skip: !id,
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const shard = shardData?.getShard?.shard;
  const isShardOwner =
    !!currentUserId &&
    (shard?.owner?.id ?? shard?.owner?._id?.toString()) === currentUserId;

  const {
    data: scheduleData,
    loading: scheduleLoading,
    refetch: refetchSchedule,
  } = useQuery(GET_SHARD_SCHEDULE, { variables: { shardId: id }, skip: !id });
  const {
    data: analyticsData,
    loading: analyticsLoading,
    refetch: refetchAnalytics,
  } = useQuery(GET_SHARD_ANALYTICS, { variables: { shardId: id }, skip: !id });

  const [catchUpToTask, { loading: catchingUp }] = useMutation(CATCH_UP_TO_TASK);
  const [undoCatchUp] = useMutation(UNDO_CATCH_UP);
  const [catchUpTarget, setCatchUpTarget] = useState<CatchUpTarget | null>(null);

  const [completeTask] = useMutation(COMPLETE_TASK);
  const [uncompleteTask] = useMutation(UNCOMPLETE_TASK);
  const [completeShard, { loading: completing }] = useMutation(COMPLETE_SHARD);
  const [createShardChat, { loading: creatingChat }] = useMutation(CREATE_SHARD_CHAT);

  // ─── Derived data ─────────────────────────────────────────────────
  const scheduleTasksList = useMemo(
    () => scheduleData?.getShardSchedule?.tasks || [],
    [scheduleData]
  );

  const allParticipants = useMemo(() => {
    if (!shard) return [];

    const participantMap: Record<string, any> = {};

    // 1. Add participants from the array
    (shard.participants || []).forEach((p: any) => {
      if (p.user) {
        participantMap[p.user] = {
          user: p.user,
          username: p.username,
          profilePic: p.profilePic,
          role: p.role,
        };
      }
    });

    // 2. Add/Override with owner data (to ensure they are always present and correctly labeled)
    const ownerId = shard.owner?.id || shard.owner?._id?.toString();
    if (ownerId && shard.owner) {
      participantMap[ownerId] = {
        user: ownerId,
        username: shard.owner.username,
        profilePic: shard.owner.profilePic || null,
        role: 'owner',
      };
    }

    return Object.values(participantMap);
  }, [shard]);

  const goalStats = useMemo<GoalStat[]>(() => {
    if (!shard?.minigoals) return [];
    return shard.minigoals.map((g: any, i: number) => {
      const total = g.tasks?.length || 0;
      const done = g.tasks?.filter((task: any) => task.completed).length || 0;
      return {
        title: g.title,
        pct: total > 0 ? Math.round((done / total) * 100) : 0,
        color: ACCENT_COLORS[i % ACCENT_COLORS.length],
        total,
        done,
      };
    });
  }, [shard]);

  const analytics = analyticsData?.getShardAnalytics;
  const completion = analytics?.weeklyCompletion ?? 0;
  const totalTasks = analytics?.totalTasks ?? 0;
  const completedTasks = analytics?.completedTasks ?? 0;

  // Stable image source — prevents Image from re-fetching on every render
  const heroImageSource = useMemo(() => ({ uri: shard?.image || FALLBACK_IMAGE }), [shard?.image]);

  // ─── Handlers ─────────────────────────────────────────────────────
  const refetchAll = useCallback(() => {
    refetchShard();
    refetchSchedule();
    refetchAnalytics();
  }, [refetchShard, refetchSchedule, refetchAnalytics]);

  // Pull-to-refresh. The three queries are independent, so wait on all of them
  // before dropping the spinner — otherwise it snaps away while two are still in
  // flight and the page keeps changing under the user afterwards.
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetchShard(), refetchSchedule(), refetchAnalytics()]);
    } catch {
      addAlert({ str: 'Could not refresh', type: 'error' });
    } finally {
      setRefreshing(false);
    }
  }, [refetchShard, refetchSchedule, refetchAnalytics, addAlert]);

  // The task behind the celebration, for its "How did it go?" button.
  const lastDone = useRef<{ miniGoalId: string; taskIndex: number } | null>(null);

  const handleCompleteTask = useCallback(
    async (miniGoalId: string, taskIndex: number, currentStatus: boolean) => {
      // Fires here, on the tap, not after the round-trip — feedback has to land
      // with the finger or it reads as a glitch. Ticking a task on Home already
      // buzzed; ticking the identical row here didn't, so the same action felt
      // different depending on which screen you were standing on.
      if (currentStatus) haptic.undo();
      else haptic.complete();

      // Tapping a done task used to be a silent no-op, so a mis-tap looked like
      // a broken checkbox. The server has always supported taking it back within
      // UNDO_WINDOW_MINUTES — including clawing the exact XP back — so route the
      // tap there and let its message explain when the window has closed.
      if (currentStatus) {
        try {
          const { data } = await uncompleteTask({
            variables: { shardId: id, miniGoalId, taskIndex },
          });
          if (data?.uncompleteTask?.success) {
            refetchAll();
          } else {
            addAlert({
              str: data?.uncompleteTask?.message || 'Could not undo that task',
              type: 'error',
            });
          }
        } catch {
          addAlert({ str: 'Could not undo that task', type: 'error' });
        }
        return;
      }
      try {
        const { data } = await completeTask({ variables: { shardId: id, miniGoalId, taskIndex } });
        if (data?.completeTask?.success) {
          setCelebrationData({
            xpEarned: data.completeTask.xpEarned,
            leveledUp: data.completeTask.xpResult?.leveledUp,
            newLevel: data.completeTask.xpResult?.newLevel,
          });
          lastDone.current = { miniGoalId, taskIndex };
          setShowCelebration(true);
          refetchAll();
        } else {
          addAlert({
            str: data?.completeTask?.message || 'Failed to complete task',
            type: 'error',
          });
        }
      } catch {
        addAlert({ str: 'Failed to complete task', type: 'error' });
      }
    },
    [id, completeTask, uncompleteTask, refetchAll, addAlert]
  );

  // Offer completion once everything is done, and never for a quest that's
  // already finished (the server is idempotent, but the button shouldn't lie).
  const canComplete =
    !!shard && shard.status !== 'completed' && totalTasks > 0 && completedTasks >= totalTasks;

  /**
   * The plan flattened into display order, so "everything before this task"
   * means the same thing here as it does on the server.
   *
   * The server resolves the prefix itself from `MiniGoal.order`; this list only
   * has to agree with it well enough to preview a count honestly, and it does
   * because `getShard` now returns mini-goals sorted by that same field.
   */
  const flatTasks = useMemo(() => {
    const out: {
      miniGoalId: string;
      taskIndex: number;
      title: string;
      completed: boolean;
      dueDate?: string | null;
      xpReward?: number | null;
    }[] = [];
    for (const goal of shard?.minigoals ?? []) {
      (goal.tasks ?? []).forEach((task: any, taskIndex: number) => {
        out.push({
          miniGoalId: goal.id,
          taskIndex,
          title: task.title,
          completed: !!task.completed,
          dueDate: task.dueDate,
          xpReward: task.xpReward,
        });
      });
    }
    return out;
  }, [shard?.minigoals]);

  /** Build the confirmation payload for catching up to a given task. */
  const buildCatchUpTarget = useCallback(
    (miniGoalId: string, taskIndex: number): CatchUpTarget | null => {
      const end = flatTasks.findIndex(
        (t) => t.miniGoalId === miniGoalId && t.taskIndex === taskIndex
      );
      if (end < 0) return null;

      // Already-complete tasks in the prefix are skipped by the server, so they
      // must not be counted here either — promising "12 tasks" and completing 5
      // is worse than not showing a number.
      const pending = flatTasks.slice(0, end + 1).filter((t) => !t.completed);
      if (pending.length === 0) return null;

      return {
        miniGoalId,
        taskIndex,
        taskTitle: flatTasks[end].title,
        count: pending.length,
        xp: pending.reduce((sum, t) => sum + (t.xpReward ?? 20), 0),
      };
    },
    [flatTasks]
  );

  /**
   * How far behind the user is: incomplete tasks up to and including the last
   * one that is past due.
   *
   * Null when nothing is overdue, or when catching up would complete fewer than
   * three tasks — at one or two, ticking them off individually is the honest
   * action and a bulk-complete banner is just pressure.
   */
  const behind = useMemo(() => {
    const now = Date.now();
    let lastOverdue = -1;
    flatTasks.forEach((t, i) => {
      // Epoch millis as a string, which `new Date` alone reads as invalid.
      if (!t.completed && t.dueDate && Number(t.dueDate) < now) lastOverdue = i;
    });
    if (lastOverdue < 0) return null;

    const target = buildCatchUpTarget(
      flatTasks[lastOverdue].miniGoalId,
      flatTasks[lastOverdue].taskIndex
    );
    return target && target.count >= 3 ? target : null;
  }, [flatTasks, buildCatchUpTarget]);

  const openCatchUp = useCallback(
    (miniGoalId: string, taskIndex: number) => {
      const target = buildCatchUpTarget(miniGoalId, taskIndex);
      // Nothing pending before it — the plain tap already does the right thing.
      if (!target) return;
      // No haptic: the vocabulary in helpers/motion has no light "selected"
      // buzz, and `complete` would be claiming something finished when all that
      // happened is a sheet opened. The sheet appearing is the feedback.
      setCatchUpTarget(target);
    },
    [buildCatchUpTarget]
  );

  const confirmCatchUp = useCallback(async () => {
    if (!catchUpTarget) return;
    try {
      const { data } = await catchUpToTask({
        variables: {
          shardId: id,
          miniGoalId: catchUpTarget.miniGoalId,
          taskIndex: catchUpTarget.taskIndex,
        },
      });
      const res = data?.catchUpToTask;
      setCatchUpTarget(null);

      if (!res?.success) {
        addAlert({ str: res?.message || 'Could not catch up', type: 'error' });
        return;
      }

      haptic.complete();
      refetchAll();

      // No celebration overlay here. That animation is tuned for one task
      // finished on purpose; firing it for a bulk correction would overstate
      // what just happened. The undo affordance is the more useful thing to
      // show, and it's the only one — once this toast goes, so does the undo.
      Toast.show({
        type: 'undo',
        text1: `Caught up ${res.tasksCompleted} task${res.tasksCompleted === 1 ? '' : 's'}`,
        text2: undefined,
        visibilityTime: 8000,
        props: {
          icon: 'checkmark-done',
          tint: '#8B5CF6',
          subtitle: `+${res.xpAwarded} XP · tap undo to reverse`,
          onUndo: async () => {
            try {
              const { data: undone } = await undoCatchUp({
                variables: { batchId: res.batchId },
              });
              if (undone?.undoCatchUp?.success) {
                haptic.undo();
                refetchAll();
              } else {
                addAlert({
                  str: undone?.undoCatchUp?.message || 'Could not undo that catch-up',
                  type: 'error',
                });
              }
            } catch {
              addAlert({ str: 'Could not undo that catch-up', type: 'error' });
            }
          },
        },
      });
    } catch (e: any) {
      setCatchUpTarget(null);
      addAlert({ str: e?.message || 'Could not catch up', type: 'error' });
    }
  }, [catchUpTarget, catchUpToTask, id, refetchAll, addAlert, undoCatchUp]);

  const handleCompleteShard = useCallback(async () => {
    try {
      const { data } = await completeShard({ variables: { shardId: id } });
      const res = data?.completeShard;
      if (res?.success && !res.alreadyComplete) {
        refetchAll();
        // Hand off to the completion screen rather than a transient toast: this is
        // where the shareable artifact and (on a first completion) the Pro case
        // live, and both deserve a surface the user can sit with.
        router.push({
          pathname: '/(screens)/quest-complete',
          params: {
            ...(res.shareId ? { shareId: res.shareId } : {}),
            ...(res.xpEarned != null ? { xpEarned: String(res.xpEarned) } : {}),
            ...(res.isFirstCompletion ? { firstCompletion: '1' } : {}),
          },
        });
      } else if (res?.alreadyComplete) {
        refetchAll();
      } else {
        addAlert({ str: res?.message || 'Failed to complete quest', type: 'error' });
      }
    } catch {
      addAlert({ str: 'Failed to complete quest', type: 'error' });
    }
  }, [id, completeShard, refetchAll, addAlert]);

  // Stable callback for ScheduleTaskCard — single reference for all cards
  const handleScheduleTaskToggle = useCallback(
    async (task: any) => {
      const [miniGoalId, taskIndexStr] = task.id.split('-');
      // Pass the real state through rather than a hardcoded `false`, so the
      // schedule tab gets the same undo affordance as the overview tab.
      await handleCompleteTask(miniGoalId, parseInt(taskIndexStr, 10), !!task.completed);
    },
    [handleCompleteTask]
  );

  const handleChatPress = useCallback(async () => {
    if (!id || creatingChat) return;

    if (shard?.chatId) {
      router.push(`/shard/${shard.chatId}/chat`);
      return;
    }

    try {
      const { data } = await createShardChat({ variables: { shardId: id } });
      if (data?.createOrGetShardChat?.success && data?.createOrGetShardChat?.chatId) {
        // Refetch to get the new chatId saved in the shard object
        refetchShard();
        router.push(`/shard/${data.createOrGetShardChat.chatId}/chat`);
      } else {
        addAlert({
          str: data?.createOrGetShardChat?.message || 'Failed to create chat',
          type: 'error',
        });
      }
    } catch (e) {
      addAlert({ str: 'Failed to open chat', type: 'error' });
    }
  }, [id, shard?.chatId, creatingChat, createShardChat, refetchShard, addAlert]);

  const handleCloseCelebration = useCallback(() => setShowCelebration(false), []);

  const skeletonAnim = useSkeletonOpacity();

  const theme = t(isDark);

  // ─── Loading state ────────────────────────────────────────────────
  // Keyed on the absence of data, NOT on `shardLoading`. With
  // `cache-and-network` + `notifyOnNetworkStatusChange`, every background
  // refetch — including the one after each task tick — flips `shardLoading`
  // true. Gating the whole page on it swapped the screen for a skeleton and
  // remounted the ScrollView, throwing the user back to the top with the row
  // they just ticked scrolled off. Once we have a shard, keep rendering it and
  // let the refreshing indicator carry the network state.
  if (!shard) {
    if (shardError) {
      return (
        <ShardLoadError
          isDark={isDark}
          message={shardError.message}
          onRetry={() => refetchShard()}
        />
      );
    }
    return <PageSkeleton screenWidth={screenWidth} />;
  }

  return (
    <View style={[{ flex: 1 }, { backgroundColor: theme.bg }]}>
      <CelebrationOverlay
        visible={showCelebration}
        xpEarned={celebrationData.xpEarned}
        leveledUp={celebrationData.leveledUp}
        newLevel={celebrationData.newLevel}
        onClose={handleCloseCelebration}
        onLookBack={() => {
          const done = lastDone.current;
          if (!done) return;
          const goal = shard.minigoals?.find((g: any) => g.id === done.miniGoalId);
          router.push({
            pathname: '/(screens)/session-check',
            params: { shardId: id, ...done, title: goal?.tasks?.[done.taskIndex]?.title },
          });
        }}
      />

      <CatchUpSheet
        target={catchUpTarget}
        visible={!!catchUpTarget}
        isDark={isDark}
        busy={catchingUp}
        onConfirm={confirmCatchUp}
        onClose={() => setCatchUpTarget(null)}
      />

      <ScrollView
        style={SCROLL_STYLE}
        contentContainerStyle={SCROLL_CONTENT}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
            colors={[ACCENT]}
          />
        }
        removeClippedSubviews>
        {/* ─── Hero Banner ──────────────────────────────────────── */}
        <View style={S.heroContainer}>
          <Image
            source={heroImageSource}
            style={{ width: screenWidth, height: 280 }}
            resizeMode="cover"
          />
          <LinearGradient colors={GRADIENT_COLORS} style={S.gradientOverlay}>
            {/* Kept clear of the buttons above and the avatars below. */}
            <SafeAreaView edges={['top']} style={S.heroTitleArea}>
              <Text style={S.heroTitle} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>
                {shard.title}
              </Text>
            </SafeAreaView>
          </LinearGradient>
          <SafeAreaView edges={['top']} style={S.safeHeader}>
            <View style={S.headerRow}>
              <AnimatedPressable
                onPress={() => router.back()}
                hitSlop={20}
                scaleDown={0.9}
                style={S.headerBtn} accessibilityLabel="Go back">
                <Ionicons name="arrow-back" size={20} color="#fff" />
              </AnimatedPressable>
              <View style={S.headerBtnGroup}>
                {allParticipants.length > 1 && (
                  <AnimatedPressable onPress={handleChatPress} scaleDown={0.9} style={S.headerBtn}
            accessibilityLabel="Open chat">
                    <Ionicons name="chatbubble-outline" size={18} color="#fff" />
                  </AnimatedPressable>
                )}
                <AnimatedPressable
                  onPress={() => router.push(`/(screens)/shard/${id}/notifications`)}
                  scaleDown={0.9}
                  style={S.headerBtn} accessibilityLabel="Notifications">
                  <Ionicons name="notifications-outline" size={18} color="#fff" />
                </AnimatedPressable>
                <AnimatedPressable
                  onPress={() => router.push(`/(screens)/shard/${id}/edit`)}
                  scaleDown={0.9}
                  style={S.headerBtn} accessibilityLabel="Settings">
                  <Ionicons name="settings-outline" size={18} color="#fff" />
                </AnimatedPressable>
              </View>
            </View>
          </SafeAreaView>
        </View>

        {/* ─── Participants (overlaps into hero) ────────────────── */}
        {/* Horizontally scrollable: this was a plain centred row with no wrap
            and no scroll, so at roughly six participants the ends ran past both
            screen edges and the outermost people were silently clipped — the
            avatars you could not see were the ones furthest from centre.
            `flexGrow` keeps a small group centred exactly as before. */}
        {allParticipants.length > 0 && (
          <View style={S.participantsRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={S.participantsInner}>
              {allParticipants.map((p: any, i: number) => (
                <ParticipantAvatar key={p.user || i} participant={p} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* ─── Tab Bar ──────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            marginHorizontal: 20,
            borderRadius: RADIUS.sm,
            backgroundColor: theme.tabBarBg,
            padding: 12,
            marginBottom: 4,
            gap: 6,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          {TABS.map((tab) => (
            <AnimatedPressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              containerStyle={{ flex: 1 }} style={{
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: RADIUS.sm,
                paddingVertical: 10,
                paddingHorizontal: 12,
                backgroundColor: activeTab === tab ? ACCENT : 'transparent',
              }}>
              <Text
                style={{
                  fontSize: 13,
                  fontFamily: FONT.semibold,
                  color: activeTab === tab ? '#fff' : theme.textSecondary,
                }}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </AnimatedPressable>
          ))}
        </View>

        {/* ═══════════════════════════════════════════════════════════
            Module-level memo components — inactive panels bail out
            completely when activeTab changes, no diff work done.
            ═══════════════════════════════════════════════════════════ */}
        {/* onCatchUp is passed unconditionally, like onComplete: the server
            allows owners and collaborators and refuses anyone else with a
            message this screen surfaces. A stricter client-side rule would
            hide it from collaborators who are allowed to use it. */}
        <OverviewTab
          visible={activeTab === 'overview'}
          shard={shard}
          isDark={isDark}
          expandedSummary={expandedSummary}
          setExpandedSummary={setExpandedSummary}
          onComplete={handleCompleteTask}
          onEditBrief={isShardOwner ? () => setEditingBrief(true) : undefined}
          onCatchUp={openCatchUp}
          behind={behind}
        />
        {isShardOwner && (
          <BriefEditor
            shardId={id as string}
            brief={shard?.brief}
            visible={editingBrief}
            onClose={() => setEditingBrief(false)}
            // Refetch so the summary and any later coach reply read the new
            // brief rather than the cached one.
            onSaved={() => refetchShard?.()}
            isDark={isDark}
          />
        )}
        <ProgressTab
          visible={activeTab === 'progress'}
          isDark={isDark}
          analyticsLoading={analyticsLoading}
          analyticsData={analyticsData}
          goalStats={goalStats}
          completion={completion}
          totalTasks={totalTasks}
          completedTasks={completedTasks}
          skeletonAnim={skeletonAnim}
        />
        <ScheduleTab
          visible={activeTab === 'schedule'}
          isDark={isDark}
          scheduleLoading={scheduleLoading}
          scheduleData={scheduleData}
          scheduleTasksList={scheduleTasksList}
          onToggle={handleScheduleTaskToggle}
          skeletonAnim={skeletonAnim}
        />

        {/* Finish the quest. Completion used to be reachable only by editing the
            shard's status, and it paid nothing — no XP, no rewards, no artifact.
            Now it's an explicit act with a payout behind it. */}
        {canComplete && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
            <HudButton
              label={completing ? 'Finishing…' : 'Complete quest'}
              onPress={handleCompleteShard}
              isDark={isDark}
              variant="primary"
              size="lg"
              icon="trophy"
              loading={completing}
              fullWidth
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export default ShardDetail;
