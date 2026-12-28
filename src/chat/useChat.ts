import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { useAi } from '@/ai/AiProvider';
import { askChat } from '@/ai/client';
import { useAiRequest } from '@/ai/useAiRequest';

import { chatPrompt } from './chatPrompt';
import { clearChat, loadChat, saveExchange, type ChatMessage } from './chatStore';

export type ChatProblem = 'read' | 'unsaved' | 'clear' | { message: string };

/** The chat on this phone, and one question at a time to the AI. */
export function useChat() {
  const db = useSQLiteContext();
  const { chatAgreed } = useAi();
  const { ask, stop, running } = useAiRequest({ allowed: chatAgreed, stopOnLeave: false });
  /** Null while loading. */
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [problem, setProblem] = useState<ChatProblem | null>(null);
  /** New messages get their own ids until the chat is loaded again, below the saved ones. */
  const newId = useRef(0);

  useEffect(() => {
    let current = true;
    loadChat(db).then(
      (saved) => current && setMessages(saved),
      () => {
        if (!current) return;
        setMessages([]);
        setProblem('read');
      },
    );
    return () => {
      current = false;
    };
  }, [db]);

  /** `details` is null while sharing is off. */
  const send = async (details: string | null) => {
    const question = text.trim();
    if (!question || !messages) return;
    const prompt = chatPrompt({ question, details, recent: messages });
    const request = ask((access) => askChat({ ...access, prompt }));
    setProblem(null);
    setWaitingFor(question);
    const answer = await request;
    // Cancelled, cleared, or the second half of a double tap.
    if (!answer) return;
    setWaitingFor(null);
    if (answer.error !== undefined) return setProblem({ message: answer.error });

    // Something typed while waiting is the next question.
    setText((now) => (now.trim() === question ? '' : now));
    // Also with nothing new to share, since older answers with details went along.
    const usedDetails = details !== null;
    const next = (from: ChatMessage['from'], said: string): ChatMessage => ({
      id: --newId.current,
      from,
      text: said,
      usedDetails,
    });
    setMessages((old) => [...(old ?? []), next('person', question), next('ai', answer.value)]);
    await saveExchange(db, question, answer.value, usedDetails).catch(() => setProblem('unsaved'));
  };

  const cancel = () => {
    stop();
    setWaitingFor(null);
  };

  const clear = async () => {
    cancel();
    setProblem(null);
    try {
      await clearChat(db);
      setMessages([]);
    } catch {
      setProblem('clear');
    }
  };

  return {
    messages,
    text,
    setText,
    send,
    cancel,
    clear,
    // Something else in the app may have stopped the request.
    waitingFor: running ? waitingFor : null,
    running,
    problem,
  };
}
