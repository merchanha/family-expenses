import { cn } from '@/lib/utils';

type Block = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] };

const BULLET = /^\s*[-*•]\s+/;

/** Splits model text into paragraphs and bullet lists. Pure; never interprets HTML or markdown links. */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').filter((l) => l.trim() !== '');
    if (lines.length === 0) continue;
    if (lines.every((l) => BULLET.test(l))) {
      blocks.push({ kind: 'ul', items: lines.map((l) => l.replace(BULLET, '').trim()) });
    } else {
      blocks.push({ kind: 'p', text: lines.join('\n') });
    }
  }
  return blocks;
}

interface AiTextProps {
  text: string;
  className?: string;
}

/**
 * Renders AI output as React text nodes only (no dangerouslySetInnerHTML, no markdown library):
 * any HTML the model returns is shown literally, never parsed.
 */
export function AiText({ text, className }: AiTextProps) {
  return (
    <div className={cn('flex flex-col gap-space-sm text-body-md text-on-surface', className)}>
      {toBlocks(text).map((block, i) =>
        block.kind === 'p' ? (
          <p key={i} className="whitespace-pre-line">
            {block.text}
          </p>
        ) : (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {block.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
