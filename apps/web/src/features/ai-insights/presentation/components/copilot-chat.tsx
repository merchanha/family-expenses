import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Eraser, MessageCircleQuestion, Sparkles } from 'lucide-react';
import { AI_QUESTION_MAX_LENGTH } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { aiErrorMessage, starterQuestions } from '@/features/ai-insights/domain/ai-display';
import type { ChatMessage } from '@/features/ai-insights/domain/types';
import { AiDisclaimer } from '@/features/ai-insights/presentation/components/ai-disclaimer';
import { AiPanel, CopilotMark } from '@/features/ai-insights/presentation/components/ai-panel';
import { AiText } from '@/features/ai-insights/presentation/components/ai-text';
import { cn } from '@/lib/utils';

interface CopilotChatProps {
  monthLabel: string;
  messages: ChatMessage[];
  /** Resolves true when an answer arrived (the input is then cleared). */
  onSend: (question: string) => Promise<boolean>;
  onClear: () => void;
  isPending: boolean;
  error: unknown;
  /** Why asking is disabled (unavailable, cap reached), or null. */
  blockedReason: string | null;
  /** "{n} questions left today", or null when unknown. */
  allowance: string | null;
  /** Household timezone, for the cap's reset time. */
  timeZone: string;
}

/** Tandem Co-pilot Q&A (PO #49, #53c). Answers are plain text; nothing here can change data. */
export function CopilotChat({ monthLabel, messages, onSend, onClear, isPending, error, blockedReason, allowance, timeZone }: CopilotChatProps) {
  const [question, setQuestion] = useState('');
  const { t } = useTranslation('ai');
  const inputId = useId();
  const counterId = useId();
  const logRef = useRef<HTMLDivElement>(null);
  const trimmed = question.trim();
  const tooLong = trimmed.length > AI_QUESTION_MAX_LENGTH;
  const blocked = blockedReason !== null;
  const canSend = !blocked && !isPending && trimmed.length > 0 && !tooLong;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, isPending]);

  async function ask(text: string) {
    if (blocked || isPending) return;
    if (await onSend(text)) setQuestion('');
    else setQuestion(text);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (canSend) void ask(trimmed);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) void ask(trimmed);
    }
  }

  return (
    <AiPanel
      title={t('chat.title')}
      description={t('chat.description', { month: monthLabel })}
      icon={
        <CopilotMark>
          <Sparkles className="size-4" />
        </CopilotMark>
      }
      aside={
        messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear} disabled={isPending}>
            <Eraser aria-hidden="true" />
            {t('chat.clear')}
          </Button>
        )
      }
    >
      <div
        ref={logRef}
        role="log"
        aria-label={t('chat.log')}
        aria-live="polite"
        className="flex max-h-[28rem] min-h-40 flex-col gap-space-md overflow-y-auto rounded-base bg-surface-container-low p-space-md"
      >
        {messages.length === 0 && !isPending && (
          <p className="flex items-center gap-space-sm text-body-md text-on-surface-variant">
            <MessageCircleQuestion className="size-5 shrink-0" aria-hidden="true" />
            {t('chat.empty')}
          </p>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ml-auto max-w-[85%] rounded-lg bg-secondary-fixed px-space-md py-space-sm text-body-md text-on-secondary-fixed">
              <span className="sr-only">{t('chat.you')}</span>
              <p className="whitespace-pre-line break-words">{m.content}</p>
            </div>
          ) : (
            <div
              key={m.id}
              className={cn(
                'mr-auto max-w-[90%] rounded-lg border px-space-md py-space-sm',
                m.refused ? 'border-outline-variant bg-surface-container text-on-surface-variant' : 'border-hairline bg-surface-container-lowest',
              )}
            >
              <p className="mb-1 text-label-sm text-on-surface-variant">{m.refused ? t('chat.refused') : t('chat.copilot')}</p>
              <AiText text={m.content} className={cn('break-words', m.refused && 'text-on-surface-variant')} />
            </div>
          ),
        )}
        {isPending && (
          <p role="status" className="mr-auto animate-pulse text-body-md text-on-surface-variant">
            {t('chat.thinking')}
          </p>
        )}
      </div>

      {messages.length === 0 && (
        <div className="flex flex-wrap gap-space-sm" role="group" aria-label={t('chat.suggested')}>
          {starterQuestions().map((q) => (
            <Button key={q} variant="secondary" size="sm" className="h-auto min-h-8 pointer-coarse:min-h-11 max-w-full whitespace-normal text-left" disabled={blocked || isPending} onClick={() => void ask(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}

      {/* When blocked (cap reached, unavailable) the reason below already explains it. */}
      <FormAlert message={error && !blocked ? aiErrorMessage(error, timeZone) : null} />
      {blockedReason && <p className="text-body-sm text-on-surface-variant">{blockedReason}</p>}

      <form onSubmit={submit} className="flex flex-col gap-1">
        <label htmlFor={inputId} className="sr-only">
          {t('chat.inputLabel')}
        </label>
        <div className="flex items-end gap-space-sm">
          <textarea
            enterKeyHint="send"
            id={inputId}
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={blocked}
            placeholder={t('chat.placeholder')}
            aria-describedby={counterId}
            aria-invalid={tooLong || undefined}
            className="min-h-11 w-full resize-none rounded-base border border-transparent bg-surface-container-low px-3 py-2 text-base text-on-surface outline-none placeholder:text-on-surface-variant/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-negative-border md:text-sm"
          />
          <Button type="submit" size="icon" aria-label={t('chat.send')} disabled={!canSend} className="shrink-0">
            <ArrowUp aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap justify-between gap-x-space-md text-body-sm text-on-surface-variant">
          <span id={counterId} className={cn('tabular', tooLong && 'text-negative')}>
            {trimmed.length}/{AI_QUESTION_MAX_LENGTH}
            {tooLong && t('chat.tooLong')}
          </span>
          {allowance && <span>{allowance}</span>}
        </div>
      </form>

      <AiDisclaimer />
    </AiPanel>
  );
}
