'use client';

/**
 * A path this page did not start (a reload, another tab), read from its document (2026-12-08): the stages with
 * the one it is on, reread by the report while it goes. A reload does not know when the stage began — no elapsed,
 * the aside keeps «avviato il …» —, but it knows when the stage was last heard of: a request cannot outlive its
 * function, so a stage silent for longer was CUT. Its row then says so — never a spinner left turning — and
 * «Riprendi da qui» asks the path again from what the document holds (`resumeStageOf`): the halves already
 * written are not paid twice. A stage whose result is IN, with no request after it, is a path stopped BETWEEN
 * two stages (`storedRunView`): said as soon as the hand-over is overdue, with nothing marked failed.
 * Presentational: the clock and the gestures are the report's.
 */

import type { AllocationAdviceDocument, AllocationAdviceHeadStage } from '@/types/allocationAdvice';
import { betweenStageRows, runStageStates, storedRunView } from '@/lib/utils/allocationAdviceDocument';
import { describeRunHeadline, RUN_RESUME_COPY } from '@/lib/utils/allocationAdviceNarrative';
import { formatDate } from '@/lib/utils/formatters';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { PageVerdict } from '@/components/ui/page-verdict';
import { Tile } from '@/components/ui/tile';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { StageRows } from './ConsulenteRun';

interface ConsulenteStoredRunProps {
  document: AllocationAdviceDocument;
  /** The report's clock: it moves while the path goes, so a cut is said without a reload. */
  now: number;
  onResume: (from: AllocationAdviceHeadStage) => void;
  onRedo: () => void;
}

export function ConsulenteStoredRun({ document, now, onResume, onRedo }: ConsulenteStoredRunProps) {
  const view = storedRunView(document, now);
  const resumeFrom = view.kind === 'going' ? null : view.resumeFrom;
  return (
    <div className="flex flex-col gap-3" data-run-view={view.kind}>
      <PageVerdict
        verdict={
          view.kind === 'going'
            ? { headline: describeRunHeadline(document.stage), tone: 'neutral', sentence: [{ text: RUN_RESUME_COPY.going }] }
            : { headline: RUN_RESUME_COPY.cutHeadline, tone: 'warning', sentence: [{ text: view.kind === 'between' ? RUN_RESUME_COPY.between(view.after) : RUN_RESUME_COPY.cut(view.stage) }] }
        }
        ariaLabel="Stato del percorso"
      />
      <Tile eyebrow="Le fasi" generated aside={`avviato il ${document.startedAt ? formatDate(document.startedAt) : '—'}`}>
        <div className="mt-3">
          <StageRows rows={view.kind === 'between' ? betweenStageRows(view.resumeFrom) : runStageStates({ status: view.kind === 'cut' ? 'failed' : 'running', stage: document.stage })} />
        </div>
      </Tile>
      <div className="flex flex-col gap-2 tablet:flex-row">
        {resumeFrom && (
          // It asks the models again (The AI-Accent Rule).
          <Button type="button" className={cn('h-11 border border-transparent desktop:h-9', AI_CONTROL_ACCENT_CLASS)} onClick={() => onResume(resumeFrom)}>
            {RUN_RESUME_COPY.resume}
          </Button>
        )}
        <Button type="button" variant="outline" className="h-11 w-fit desktop:h-9" onClick={onRedo}>
          {RUN_RESUME_COPY.restart}
        </Button>
      </div>
    </div>
  );
}
