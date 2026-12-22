import React from 'react';
import { Text } from 'react-native';
import { useQuery } from '@apollo/client';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { GET_DUE_QUESTIONS } from '~/Graphql/Queries';
import { useColorScheme } from '~/hooks/useColorScheme';
import { FONT, hud, RADIUS } from '~/components/hud';
import AnimatedPressable from '~/components/AnimatedPressable';

/**
 * Rows, not cards, and only when there's something to do: questions that are
 * due, and the weekly review from Sunday to Tuesday. It's always reachable from
 * the account tab.
 */
const LookBackRows = ({ isDark: isDarkProp }: { isDark?: boolean }) => {
  const scheme = useColorScheme();
  const isDark = isDarkProp ?? scheme === 'dark';
  const c = hud(isDark);
  const { data } = useQuery(GET_DUE_QUESTIONS, { fetchPolicy: 'cache-and-network' });
  const due = data?.getDueQuestions?.total ?? 0;
  const weekday = new Date().getDay();

  const rows = [
    due > 0 && {
      icon: 'help-circle-outline' as const,
      label: `${due} ${due === 1 ? 'question' : 'questions'} to review`,
      onPress: () => router.push('/(screens)/review'),
    },
    weekday <= 2 && {
      icon: 'calendar-outline' as const,
      label: 'Look back on your week',
      onPress: () => router.push('/(screens)/weekly-review'),
    },
  ].filter((r) => !!r);

  return (
    <>
      {rows.map((r) => (
        <AnimatedPressable
          key={r.icon}
          onPress={r.onPress}
          accessibilityRole="button"
          accessibilityLabel={r.label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 48,
            paddingVertical: 12,
            marginTop: 12,
            paddingHorizontal: 14,
            borderRadius: RADIUS.md,
            backgroundColor: c.panel,
            borderWidth: 1,
            borderColor: c.panelBorder,
          }}>
          <Ionicons name={r.icon} size={18} color={c.violet} />
          <Text style={{ flex: 1, fontSize: 14, fontFamily: FONT.semibold, color: c.text }}>
            {r.label}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
        </AnimatedPressable>
      ))}
    </>
  );
};

export default React.memo(LookBackRows);
