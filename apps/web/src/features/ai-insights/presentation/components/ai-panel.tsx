import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface AiPanelProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Titled card region used by the AI Insights page sections. */
export function AiPanel({ title, description, icon, aside, children, className }: AiPanelProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-space-md rounded-lg border border-hairline bg-surface-container-lowest p-space-md shadow-level-1 md:p-space-lg',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-space-sm">
        <div className="flex min-w-0 items-start gap-space-sm">
          {icon}
          <div className="min-w-0">
            <h3 id={id} className="font-headline text-headline-sm text-on-surface">
              {title}
            </h3>
            {description && <p className="text-body-sm text-on-surface-variant">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The design's dark rounded sparkle mark for Co-pilot. */
export function CopilotMark({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-base bg-primary text-on-primary" aria-hidden="true">
      {children}
    </span>
  );
}
