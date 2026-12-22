import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useMutation } from '@apollo/client';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { ANSWER_QUESTION, DROP_QUESTION } from '~/Graphql/Mutations';
import AnimatedPressable from '~/components/AnimatedPressable';
import { FONT, hud, HudButton, Num, RADIUS } from '~/components/hud';
import { haptic } from '~/helpers/motion';
import { AiNote, Body, Panel } from './ReviewScreen';

export interface CheckQuestion {
  id: string;
  checkId: string;
  goalTitle: string;
  taskTitle: string;
  q: string;
  options: string[];
}

const NOT_SURE = -1;

interface Result {
  correct: boolean;
  answer: number;
  why: string;
}

/**
 * Asks questions one at a time. The server holds the answers and decides when
 * each question comes back, so this only shows what it's told.
 */
const QuestionRunner = ({
  questions,
  isDark,
  showSource,
  onDone,
}: {
  questions: CheckQuestion[];
  isDark: boolean;
  /** Name the goal above each question, for reviews that mix several. */
  showSource?: boolean;
  onDone: (right: number) => void;
}) => {
  const c = hud(isDark);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [right, setRight] = useState(0);
  const [answer] = useMutation(ANSWER_QUESTION);
  const [drop, { loading: dropping }] = useMutation(DROP_QUESTION);

  const question = questions[index];
  if (!question) return null;

  const choose = async (choice: number) => {
    if (picked !== null) return;
    setPicked(choice);
    try {
      const { data } = await answer({
        variables: { checkId: question.checkId, questionId: question.id, choice },
      });
      const res = data?.answerQuestion;
      if (!res?.success) throw new Error(res?.message);
      setResult(res);
      // Only a right answer is felt. A buzz for a miss would make it a telling-off.
      if (res.correct) {
        haptic.complete();
        setRight((n) => n + 1);
      }
    } catch {
      // Let them tap again rather than stranding the question.
      setPicked(null);
      Toast.show({ type: 'error', text1: 'Could not check that. Try again.' });
    }
  };

  const next = () => {
    if (index + 1 >= questions.length) return onDone(right);
    setIndex(index + 1);
    setPicked(null);
    setResult(null);
  };

  const report = async () => {
    try {
      const { data } = await drop({
        variables: { checkId: question.checkId, questionId: question.id },
      });
      if (!data?.dropQuestion?.success) throw new Error();
      Toast.show({ type: 'success', text1: 'Thanks. You won’t see it again.' });
      next();
    } catch {
      Toast.show({ type: 'error', text1: 'Could not remove it. Try again.' });
    }
  };

  return (
    <View>
      <Num color={c.textDim} size={12}>
        {index + 1} / {questions.length}
      </Num>
      {showSource && (
        <Text
          numberOfLines={1}
          style={{ marginTop: 6, fontSize: 13, fontFamily: FONT.regular, color: c.textDim }}>
          {question.goalTitle} · {question.taskTitle}
        </Text>
      )}
      <Text
        style={{
          marginTop: 8,
          marginBottom: 18,
          fontSize: 19,
          lineHeight: 26,
          fontFamily: FONT.bold,
          color: c.text,
        }}>
        {question.q}
      </Text>

      {question.options.map((option, i) => {
        const isAnswer = result?.answer === i;
        const isWrongPick = !!result && picked === i && !result.correct;
        const edge = isAnswer
          ? c.cyan
          : isWrongPick
            ? c.danger
            : picked === i
              ? c.violet
              : c.panelBorder;
        return (
          <AnimatedPressable
            key={i}
            scaleDown={0.98}
            disabled={picked !== null}
            onPress={() => choose(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: picked === i, disabled: picked !== null }}
            accessibilityLabel={
              isAnswer ? `${option}, right answer` : isWrongPick ? `${option}, your answer` : option
            }
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              minHeight: 52,
              padding: 14,
              marginBottom: 10,
              borderRadius: RADIUS.sm,
              borderWidth: 1.5,
              borderColor: edge,
              backgroundColor: c.panel,
            }}>
            <Text
              style={{
                flex: 1,
                fontSize: 15,
                lineHeight: 21,
                fontFamily: FONT.medium,
                color: c.text,
              }}>
              {option}
            </Text>
            {(isAnswer || isWrongPick) && (
              <Ionicons name={isAnswer ? 'checkmark' : 'close'} size={18} color={edge} />
            )}
          </AnimatedPressable>
        );
      })}

      {picked === null && (
        <HudButton
          label="I’m not sure"
          onPress={() => choose(NOT_SURE)}
          isDark={isDark}
          variant="ghost"
          fullWidth
        />
      )}

      {result && (
        // Read out when it appears, so the result isn't colour and a tick alone.
        <View style={{ marginTop: 8 }} accessibilityLiveRegion="polite">
          <Panel isDark={isDark}>
            <Text style={{ fontSize: 15, fontFamily: FONT.bold, color: c.text, marginBottom: 4 }}>
              {result.correct ? 'Right' : picked === NOT_SURE ? 'Here’s the answer' : 'Not quite'}
            </Text>
            <Body isDark={isDark} dim>
              {result.why}
            </Body>
            <AiNote isDark={isDark} />
          </Panel>
          <HudButton
            label={index + 1 >= questions.length ? 'Finish' : 'Next'}
            onPress={next}
            isDark={isDark}
            size="lg"
            fullWidth
          />
          <HudButton
            label="This question is wrong"
            onPress={report}
            loading={dropping}
            isDark={isDark}
            variant="ghost"
            fullWidth
            style={{ marginTop: 6 }}
          />
        </View>
      )}
    </View>
  );
};

export default QuestionRunner;
