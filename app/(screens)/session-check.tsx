import React, { useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import { useApolloClient, useMutation } from '@apollo/client';
import { useLocalSearchParams } from 'expo-router';
import Toast from 'react-native-toast-message';
import { START_SESSION_CHECK } from '~/Graphql/Mutations';
import { useColorScheme } from '~/hooks/useColorScheme';
import { useUserStore } from '~/store/user.store';
import { openPaywall } from '~/helpers/paywall';
import { FONT, hud, HudButton, HudLabel, Num } from '~/components/hud';
import QuestionRunner, { type CheckQuestion } from '~/components/review/QuestionRunner';
import {
  accentText,
  AiNote,
  Body,
  goBack,
  NoteInput,
  Panel,
  ReviewScreen,
} from '~/components/review/ReviewScreen';

interface Check {
  id: string;
  kind: 'quiz' | 'reflect';
  feedback: string;
  nextStep?: string | null;
  questions: CheckQuestion[];
}

/** Half-written notes, kept until sent, so going back by accident loses nothing. */
const drafts = new Map<string, string>();

/** After a finished task: say what you did, get a short quiz or a useful reply. */
export default function SessionCheckScreen() {
  const isDark = useColorScheme() === 'dark';
  const c = hud(isDark);
  const client = useApolloClient();
  const isPro = useUserStore((st) => st.user?.subscriptionTier === 'pro' || !!st.user?.isInTrial);
  const params = useLocalSearchParams<{
    shardId: string;
    miniGoalId: string;
    taskIndex: string;
    title?: string;
  }>();

  const draftKey = `${params.miniGoalId}-${params.taskIndex}`;
  const [note, setNote] = useState(drafts.get(draftKey) ?? '');
  const write = (text: string) => {
    setNote(text);
    drafts.set(draftKey, text);
  };
  const [check, setCheck] = useState<Check | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [start, { loading }] = useMutation(START_SESSION_CHECK);

  const submit = async () => {
    Keyboard.dismiss();
    try {
      const { data } = await start({
        variables: {
          shardId: params.shardId,
          miniGoalId: params.miniGoalId,
          taskIndex: Number(params.taskIndex),
          note: note.trim(),
        },
      });
      const res = data?.startSessionCheck;
      if (res?.success) {
        drafts.delete(draftKey);
        setCheck(res.check);
      } else if (res?.needsUpgrade) openPaywall('ai_credits');
      else Toast.show({ type: 'error', text1: res?.message || 'That didn’t work. Try again.' });
    } catch {
      Toast.show({ type: 'error', text1: 'That didn’t work. Check your connection.' });
    }
  };

  const finishQuiz = (right: number) => {
    setScore(right);
    client.refetchQueries({ include: ['GetDueQuestions'] });
  };

  const total = check?.questions.length ?? 0;

  return (
    <ReviewScreen title="Look back" isDark={isDark}>
      {!check ? (
        <View>
          {!!params.title && <HudLabel color={c.textDim}>{params.title}</HudLabel>}
          <Text
            style={{
              marginTop: 6,
              marginBottom: 14,
              fontSize: 21,
              fontFamily: FONT.bold,
              color: c.text,
            }}>
            How did it go?
          </Text>
          <NoteInput
            isDark={isDark}
            autoFocus
            value={note}
            onChangeText={write}
            maxLength={1000}
            accessibilityLabel="How did it go?"
            placeholder="What you learned, what you did, or what was hard. A sentence or two is enough."
          />
          <Text
            style={{
              marginTop: 8,
              marginBottom: 18,
              fontSize: 13,
              lineHeight: 19,
              fontFamily: FONT.regular,
              color: c.textDim,
            }}>
            AI reads this, then asks a few questions if you were learning, or suggests one thing to
            try next time. Your partner doesn’t see it.{isPro ? '' : ' Uses 1 AI credit.'}
          </Text>
          <HudButton
            label="Continue"
            onPress={submit}
            loading={loading}
            disabled={note.trim().length < 10}
            isDark={isDark}
            size="lg"
            fullWidth
          />
          {loading && (
            <Text
              accessibilityLiveRegion="polite"
              style={{
                marginTop: 12,
                textAlign: 'center',
                fontSize: 13,
                fontFamily: FONT.regular,
                color: c.textDim,
              }}>
              Reading your note. This takes a few seconds.
            </Text>
          )}
        </View>
      ) : check.kind === 'quiz' && score === null ? (
        <QuestionRunner questions={check.questions} isDark={isDark} onDone={finishQuiz} />
      ) : (
        <View>
          {score !== null && (
            <View style={{ marginBottom: 16 }}>
              <Num color={c.violet} size={32}>
                {score} / {total}
              </Num>
              <Body isDark={isDark} dim>
                {score === total
                  ? 'These come back in a week, to make sure they stuck.'
                  : 'The ones you missed come back tomorrow.'}
              </Body>
            </View>
          )}
          {!!check.feedback && (
            <Panel isDark={isDark}>
              <Body isDark={isDark}>{check.feedback}</Body>
              <AiNote isDark={isDark} />
            </Panel>
          )}
          {!!check.nextStep && (
            <Panel isDark={isDark}>
              <HudLabel color={accentText(isDark)} style={{ marginBottom: 6 }}>
                Next time
              </HudLabel>
              <Body isDark={isDark}>{check.nextStep}</Body>
            </Panel>
          )}
          <HudButton label="Done" onPress={goBack} isDark={isDark} size="lg" fullWidth />
        </View>
      )}
    </ReviewScreen>
  );
}
