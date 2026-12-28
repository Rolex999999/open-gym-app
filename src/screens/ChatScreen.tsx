import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAi } from '@/ai/AiProvider';
import { PROVIDERS } from '@/ai/providers';
import { needsAllergyReminder } from '@/chat/chatPrompt';
import type { ChatMessage } from '@/chat/chatStore';
import { describeDetails } from '@/chat/details';
import { useChat, type ChatProblem } from '@/chat/useChat';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText, FieldLabel, HelpText } from '@/components/FieldText';
import { Segments } from '@/components/Segments';
import { TextField } from '@/components/TextField';
import { useDay } from '@/diary/DiaryProvider';
import { addUpKnown } from '@/diary/week';
import { SAVE_FAILED } from '@/hooks/useSave';
import { useToday } from '@/hooks/useToday';
import { getLanguage, t } from '@/i18n';
import { useProfile } from '@/profile/ProfileProvider';
import { useSteps } from '@/steps/StepsProvider';
import { FONT, RADIUS, useColors } from '@/theme/theme';

import { BodyText, Screen } from './Screen';

const MAX_QUESTION = 1000;
const STARTERS = [
  'What could I eat for dinner?',
  'How can I get more protein?',
  'Give me an easy walking plan for this week.',
];
const ON_OFF = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

const PROBLEMS = {
  read: 'Your earlier chat could not be read.',
  unsaved: 'This answer could not be saved. It goes away when you close the app.',
  clear: 'The chat could not be deleted. Try again.',
};
const describeProblem = (problem: ChatProblem) =>
  typeof problem === 'string' ? t(PROBLEMS[problem]) : problem.message;

/** Writes the details as they are now. Null while today is still loading. */
function useDetails(): (() => string) | null {
  const day = useDay(useToday());
  const { profile, targets } = useProfile();
  const { today: steps } = useSteps();
  if (!day) return null;
  const totals = addUpKnown(day);
  const entries = day.entries.length + day.unreadable;
  return () => describeDetails({ profile, targets, totals, entries, steps, time: new Date() });
}

export function ChatScreen() {
  const router = useRouter();
  const { loading, hasKey, chatAgreed, sharesDetails } = useAi();
  const { profile } = useProfile();
  const details = useDetails();
  const chat = useChat();
  /** The details on the page, while they are open. */
  const shownRef = useRef<string | null>(null);
  const { messages, text, waitingFor, running, problem } = chat;

  if (loading || !messages || !details) return <Screen title={t('Chat')}>{null}</Screen>;
  if (!hasKey) {
    return (
      <Screen title={t('Chat')}>
        <BodyText>{t('Chat needs your own AI key. Tips on Today work without one.')}</BodyText>
        <Button title={t('Set up AI')} primary onPress={() => router.push('/ai-settings')} />
      </Screen>
    );
  }
  if (!chatAgreed) {
    return (
      <Screen title={t('Chat')}>
        <Agreement details={details} />
      </Screen>
    );
  }

  const allergies = profile?.allergies ?? [];
  const reminder = ({ from, text: answer }: ChatMessage, i: number) =>
    from === 'ai' && needsAllergyReminder(allergies, messages[i - 1]?.text ?? '', answer);

  return (
    <Screen title={t('Chat')} endKey={`${messages.at(-1)?.id} ${waitingFor}`}>
      <HelpText>{t('AI answers can be wrong and are not medical advice.')}</HelpText>
      <Sharing details={details} shownRef={shownRef} />
      {(messages.length > 0 || waitingFor !== null) && (
        <DeleteButton
          title={t('Clear chat')}
          question={t('Delete this chat from the phone? The AI company may still have its own copy.')}
          confirmTitle={t('Delete chat')}
          disabled={false}
          onDelete={() => void chat.clear()}
        />
      )}
      {messages.map((message, i) => (
        <Bubble key={message.id} from={message.from} text={message.text}>
          {reminder(message, i) && <HelpText>{t('Always check the label for allergens.')}</HelpText>}
        </Bubble>
      ))}
      {messages.length === 0 &&
        waitingFor === null &&
        STARTERS.map((starter) => (
          <Button key={starter} title={t(starter)} onPress={() => chat.setText(t(starter))} />
        ))}
      {waitingFor !== null && (
        <>
          <Bubble from="person" text={waitingFor} />
          <HelpText live>{t('Thinking…')}</HelpText>
          <Button title={t('Cancel')} onPress={chat.cancel} />
        </>
      )}
      {problem && <ErrorText>{describeProblem(problem)}</ErrorText>}
      <TextField
        label={t('Your question')}
        value={text}
        onChangeText={chat.setText}
        maxLength={MAX_QUESTION}
        multiline
      />
      <Button
        title={t('Send')}
        icon="send"
        primary
        disabled={running || text.trim() === ''}
        onPress={() => void chat.send(sharesDetails ? (shownRef.current ?? details()) : null)}
      />
    </Screen>
  );
}

type BubbleProps = { from: ChatMessage['from']; text: string; children?: React.ReactNode };

function Bubble({ from, text, children }: BubbleProps) {
  const colors = useColors();
  const mine = from === 'person';
  return (
    <View
      accessible
      accessibilityLiveRegion={mine ? 'none' : 'polite'}
      style={[
        styles.bubble,
        mine
          ? [styles.mine, { backgroundColor: colors.coralSoft, borderColor: colors.coralSoft }]
          : { backgroundColor: colors.card, borderColor: colors.hairline },
      ]}>
      <HelpText>{mine ? t('You') : 'AI'}</HelpText>
      <Text selectable style={[styles.text, { color: mine ? colors.onCoralSoft : colors.ink }]}>
        {text}
      </Text>
      {children}
    </View>
  );
}

const NO_DETAILS = 'There is nothing to share yet.';

type Shown = RefObject<string | null>;

function Details({ write, shownRef }: { write: () => string; shownRef?: Shown }) {
  const colors = useColors();
  const text = write();
  useEffect(() => {
    if (!shownRef) return;
    shownRef.current = text;
    return () => {
      shownRef.current = null;
    };
  }, [shownRef, text]);
  return (
    <Card kind="tinted">
      <Text testID="details" style={[styles.details, { color: colors.ink }]}>
        {text || t(NO_DETAILS)}
      </Text>
      {text !== '' && getLanguage() !== 'en' && (
        <HelpText>{t('The AI gets these details in English, exactly as shown.')}</HelpText>
      )}
    </Card>
  );
}

function Sharing({ details, shownRef }: { details: () => string; shownRef: Shown }) {
  const { sharesDetails, setSharesDetails } = useAi();
  const [showing, setShowing] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = (value: 'on' | 'off') => {
    setFailed(false);
    setSharesDetails(value === 'on').catch(() => setFailed(true));
  };
  return (
    <>
      <FieldLabel>{t('Share my details')}</FieldLabel>
      <Segments
        label={t('Share my details')}
        options={ON_OFF}
        selected={sharesDetails ? 'on' : 'off'}
        onChange={change}
      />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      {sharesDetails ? (
        <Button
          title={showing ? t('Hide what is shared') : t('See what is shared')}
          onPress={() => setShowing(!showing)}
        />
      ) : (
        <HelpText>{t('Older answers that used your details are not sent again.')}</HelpText>
      )}
      {sharesDetails && showing && <Details write={details} shownRef={shownRef} />}
    </>
  );
}

/** Nothing is sent before the person agrees, also not when they agreed to photos. */
function Agreement({ details }: { details: () => string }) {
  const { provider, agreeToChat } = useAi();
  const [showing, setShowing] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!provider) return null;
  const agree = (share: boolean) => {
    setFailed(false);
    agreeToChat(share).catch(() => setFailed(true));
  };
  return (
    <>
      <BodyText>
        {t(
          'Your questions and the recent chat go to {company}. The company may keep them for a while under its own rules.',
          { company: t(PROVIDERS[provider].sentTo) },
        )}
      </BodyText>
      <BodyText>
        {t('For better answers, you can also share your goal, diet, allergies, targets, and today’s food and step totals. The app never adds your age, height, weight or past days.')}
      </BodyText>
      {provider === 'gemini' && (
        <BodyText>
          {t('On Gemini’s free tier, Google may use what you send to improve its products.')}
        </BodyText>
      )}
      <Button
        title={showing ? t('Hide my details') : t('See my details')}
        onPress={() => setShowing(!showing)}
      />
      {showing && <Details write={details} />}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={t('Agree and share my details')} primary onPress={() => agree(true)} />
      <Button title={t('Agree without my details')} onPress={() => agree(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  bubble: { gap: 4, padding: 14, marginRight: 24, borderWidth: 1, borderRadius: RADIUS.lg },
  mine: { marginRight: 0, marginLeft: 24 },
  text: { fontFamily: FONT.body, fontSize: 16 },
  details: { fontFamily: FONT.body, fontSize: 14 },
});
