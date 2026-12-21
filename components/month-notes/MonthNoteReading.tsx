import { COSTUME_FRAME_RADIUS_CLASS, COSTUME_GENERATED_FILL_CLASS } from '@/lib/constants/themeCostume';
import { AI_GENERATED_EYEBROW_CLASS, AI_GENERATED_SURFACE_CLASS } from '@/lib/constants/aiAccent';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import type { MonthNoteView } from '@/lib/utils/monthNoteView';

interface MonthNoteReadingProps {
  view: MonthNoteView;
  className?: string;
}

/**
 * A month's note as it is read, with no control: the code's lines, then the body, then its source.
 * The accent marks a model's untouched text and nothing else (DESIGN.md → The AI-Accent Rule).
 */
export function MonthNoteReading({ view, className }: MonthNoteReadingProps) {
  return (
    <div
      data-month-note={view.periodKey}
      className={cn(
        'flex flex-col gap-2 border p-3 break-words',
        COSTUME_FRAME_RADIUS_CLASS,
        view.accented ? cn(COSTUME_GENERATED_FILL_CLASS, AI_GENERATED_SURFACE_CLASS) : 'border-border',
        className,
      )}
    >
      <p className={cn(TILE_SUB_EYEBROW_CLASS, view.accented && AI_GENERATED_EYEBROW_CLASS)}>{view.eyebrow}</p>
      <p className="text-[14px] font-semibold leading-[1.45] text-card-foreground">{view.headline}</p>
      {view.detail && <p className="text-[13px] leading-[1.5] text-muted-foreground">{view.detail}</p>}
      {view.also && <p className="text-[13px] leading-[1.5] text-muted-foreground">{view.also}</p>}
      {view.body && <p className="whitespace-pre-line text-[13px] leading-[1.6] text-card-foreground">{view.body}</p>}
      {view.source && (
        // The pseudo-element grows the 11px line's hit box for a finger; the line keeps its place.
        <a
          href={view.source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="relative self-start text-[11px] text-muted-foreground underline underline-offset-2 after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-foreground"
        >
          {view.source.label}
        </a>
      )}
    </div>
  );
}
