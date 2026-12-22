import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AnimatedPressable from '~/components/AnimatedPressable';
import { brand, FONT, hud, RADIUS } from '~/components/hud';

export const goBack = () =>
  router.canGoBack() ? router.back() : router.replace('/(screens)/Home');

/** The dark violet is 3.9:1 on a panel, too faint for small text. This is over 4.5:1. */
export const accentText = (isDark: boolean) => (isDark ? brand.violetLight : hud(false).violet);

/** Shared frame for the session check, the question review and the weekly review. */
export const ReviewScreen = ({
  title,
  isDark,
  children,
}: {
  title: string;
  isDark: boolean;
  children: React.ReactNode;
}) => {
  const c = hud(isDark);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
        <AnimatedPressable
          onPress={goBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{
            width: 40,
            height: 40,
            borderRadius: RADIUS.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.panel,
          }}>
          <Ionicons name="chevron-back" size={20} color={c.text} />
        </AnimatedPressable>
        <Text style={{ flex: 1, fontSize: 18, fontFamily: FONT.bold, color: c.text }}>{title}</Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export const Panel = ({ isDark, children }: { isDark: boolean; children: React.ReactNode }) => {
  const c = hud(isDark);
  return (
    <View
      style={{
        backgroundColor: c.panel,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: c.panelBorder,
        padding: 16,
        marginBottom: 14,
      }}>
      {children}
    </View>
  );
};

export const Body = ({
  isDark,
  dim,
  children,
}: {
  isDark: boolean;
  dim?: boolean;
  children: React.ReactNode;
}) => {
  const c = hud(isDark);
  return (
    <Text
      style={{
        fontSize: 15,
        lineHeight: 22,
        fontFamily: FONT.regular,
        color: dim ? c.textDim : c.text,
      }}>
      {children}
    </Text>
  );
};

/** Says who wrote it, next to what they wrote. */
export const AiNote = ({ isDark }: { isDark: boolean }) => (
  <Text
    style={{ marginTop: 10, fontSize: 12, fontFamily: FONT.regular, color: hud(isDark).textDim }}>
    Written by AI. It can be wrong.
  </Text>
);

export const NoteInput = ({
  isDark,
  minHeight = 130,
  ...props
}: React.ComponentProps<typeof TextInput> & { isDark: boolean; minHeight?: number }) => {
  const c = hud(isDark);
  return (
    <TextInput
      multiline
      textAlignVertical="top"
      placeholderTextColor={c.textDim}
      {...props}
      style={{
        minHeight,
        borderRadius: RADIUS.sm,
        borderWidth: 1,
        borderColor: c.panelBorderStrong,
        backgroundColor: c.panel,
        color: c.text,
        padding: 14,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: FONT.regular,
      }}
    />
  );
};
