import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useApolloClient, useQuery } from '@apollo/client';
import { GET_DUE_QUESTIONS } from '~/Graphql/Queries';
import { useColorScheme } from '~/hooks/useColorScheme';
import { hud, HudButton, Num } from '~/components/hud';
import QuestionRunner, { type CheckQuestion } from '~/components/review/QuestionRunner';
import { Body, goBack, ReviewScreen } from '~/components/review/ReviewScreen';

/** Questions from earlier checks, when they're due. Free on every plan. */
export default function ReviewQuestionsScreen() {
  const isDark = useColorScheme() === 'dark';
  const c = hud(isDark);
  const client = useApolloClient();
  // Held in state: answering makes a question no longer due, and a refetch
  // mid-session would pull the list out from under the runner.
  const [batch, setBatch] = useState<CheckQuestion[] | null>(null);
  const [score, setScore] = useState<number | null>(null);

  const { error, refetch } = useQuery(GET_DUE_QUESTIONS, {
    fetchPolicy: 'network-only',
    onCompleted: (data) => setBatch((b) => b ?? data?.getDueQuestions?.questions ?? []),
  });

  const retry = () =>
    refetch()
      .then((r) => setBatch(r.data?.getDueQuestions?.questions ?? []))
      .catch(() => {});

  const finish = (right: number) => {
    setScore(right);
    client.refetchQueries({ include: ['GetDueQuestions'] });
  };

  return (
    <ReviewScreen title="Questions to review" isDark={isDark}>
      {batch && batch.length > 0 && score === null ? (
        <QuestionRunner questions={batch} isDark={isDark} showSource onDone={finish} />
      ) : batch ? (
        <View style={{ gap: 16 }}>
          {score !== null && (
            <Num color={c.violet} size={32}>
              {score} / {batch.length}
            </Num>
          )}
          <Body isDark={isDark} dim>
            {score === null
              ? 'Nothing is due. Questions show up here after you look back on something you learned.'
              : 'Anything you missed comes back tomorrow. The rest come back later, further apart each time.'}
          </Body>
          <HudButton label="Done" onPress={goBack} isDark={isDark} size="lg" fullWidth />
        </View>
      ) : error ? (
        <View style={{ gap: 16 }}>
          <Body isDark={isDark} dim>
            Your questions didn’t load.
          </Body>
          <HudButton label="Try again" onPress={retry} isDark={isDark} size="lg" fullWidth />
        </View>
      ) : (
        <ActivityIndicator color={c.violet} style={{ marginTop: 40 }} />
      )}
    </ReviewScreen>
  );
}
