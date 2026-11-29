import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AI_HISTORY_TURN_MAX_LENGTH, AI_HISTORY_MAX_TURNS, type AiChatTurn } from '@tandem/shared';
import { aiKeys } from '@/features/ai-insights/application/ai-insights-keys';
import type { ChatMessage } from '@/features/ai-insights/domain/types';
import { askQuestion } from '@/features/ai-insights/infrastructure/ai-insights-api';
import type { YearMonth } from '@/lib/month';

/** The last turns sent as context (PO #49: ≤ 6, content ≤ 2000 chars). */
export function toHistory(messages: ChatMessage[]): AiChatTurn[] {
  return messages.slice(-AI_HISTORY_MAX_TURNS).map(({ role, content }) => ({
    role,
    content: content.slice(0, AI_HISTORY_TURN_MAX_LENGTH),
  }));
}

interface SendVariables {
  question: string;
  month: YearMonth;
  history: AiChatTurn[];
}

/**
 * Co-pilot conversation. The server is stateless, so the transcript lives in this component's
 * memory only (PO #49): gone on reload, navigation away or sign-out; never written to storage.
 */
export function useCopilotChat() {
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const nextId = useRef(0);
  const newId = () => `m${++nextId.current}`;

  const mutation = useMutation({
    mutationFn: ({ question, month, history }: SendVariables) =>
      askQuestion({ question, year: month.year, month: month.month, ...(history.length ? { history } : {}) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.status() }),
  });

  /** Resolves true when an answer arrived; false on error (the question is removed so it can be retried). */
  async function send(question: string, month: YearMonth): Promise<boolean> {
    const userMessage: ChatMessage = { id: newId(), role: 'user', content: question };
    const history = toHistory(messages);
    setMessages((prev) => [...prev, userMessage]);
    try {
      const { answer, refused } = await mutation.mutateAsync({ question, month, history });
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', content: answer, refused }]);
      return true;
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
      return false;
    }
  }

  function clear() {
    setMessages([]);
    mutation.reset();
  }

  return { messages, send, clear, isPending: mutation.isPending, error: mutation.error };
}
