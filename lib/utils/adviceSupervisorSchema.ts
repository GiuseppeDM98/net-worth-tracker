/**
 * The supervisor's two structured answers (2026-12-08, doc/guide/consulente-supervisore.md): the zod shapes the
 * server hands the API and the lenient parse of what comes back — a point the model wrote badly is dropped and
 * said in the log, never the whole reading. Server only, like `operatingPlanSchema.ts`: the Consulente's
 * components never import it, so zod's objects stay out of the route's bundle.
 */

import { z } from 'zod';
import type { SupervisorFinding, SupervisorSeverity } from '@/types/allocationAdvice';

/** How many points each HALF of a reading keeps (12 for the whole one until 2026-12-22); the ones past it are cut and logged. */
export const SUPERVISOR_MAX_FINDINGS = 6;
/** How many NEW points the second reading may add to the first's. */
export const SUPERVISOR_MAX_NEW_FINDINGS = 4;
const TEXT_MAX = 700;
const SEVERITIES: readonly SupervisorSeverity[] = ['lieve', 'medio', 'grave'];

const findingShape = z.object({
  what: z.string(),
  why: z.string(),
  verify: z.string(),
  severity: z.enum(['lieve', 'medio', 'grave']),
});

/** A half of the first reading: `summary` first, so the model judges the whole before it lists. */
export const supervisorAnswerSchema = z.object({ summary: z.string(), findings: z.array(findingShape) });

/** Second reading: an outcome per point the correction was asked to fix, then what the correction itself broke. */
export const supervisorRecheckSchema = z.object({
  outcomes: z.array(z.object({ id: z.string(), outcome: z.enum(['fixed', 'open']), note: z.string() })),
  newFindings: z.array(findingShape),
});

const cut = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, TEXT_MAX) : '');

function parseJsonObject(text: string): Record<string, unknown> | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  return json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
}

/** The points that read, in the order written, capped at `max`; the rest go to `refused`. */
function readFindings(raw: unknown[], max: number, refused: string[]): Omit<SupervisorFinding, 'id'>[] {
  const kept: Omit<SupervisorFinding, 'id'>[] = [];
  raw.forEach((item, index) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const what = cut(row.what);
    const severity = SEVERITIES.find((value) => value === row.severity);
    if (what === '' || !severity) {
      refused.push(`point ${index + 1} dropped: ${what === '' ? 'no text' : `unknown severity ${String(row.severity)}`}`);
      return;
    }
    kept.push({ what, why: cut(row.why), verify: cut(row.verify), severity });
  });
  if (kept.length > max) refused.push(`${kept.length - max} point(s) past the cap of ${max} dropped`);
  return kept.slice(0, max);
}

/**
 * A half of the first reading; null when the text is not the answer object. The ids «P1», «P2»… are the app's:
 * `firstCount`, how many points the half before holds, so the second's are numbered after them.
 */
export function parseSupervisorAnswer(text: string, firstCount = 0): { summary: string; findings: SupervisorFinding[]; refused: string[] } | null {
  const json = parseJsonObject(text);
  if (!json || !Array.isArray(json.findings)) return null;
  const refused: string[] = [];
  const findings = readFindings(json.findings, SUPERVISOR_MAX_FINDINGS, refused).map((finding, index) => ({ id: `P${firstCount + index + 1}`, ...finding }));
  return { summary: cut(json.summary), findings, refused };
}

/**
 * The second reading; null when the text is not the answer object. `asked`: the points the correction was
 * asked to fix — one with no answer stays open, never fixed by silence. `firstCount`: how many points the
 * first reading holds, so the new ones are numbered after them.
 */
export function parseSupervisorRecheck(
  text: string,
  asked: readonly SupervisorFinding[],
  firstCount: number
): { outcomes: Record<string, { outcome: 'fixed' | 'open'; outcomeNote: string }>; newFindings: SupervisorFinding[]; refused: string[] } | null {
  const json = parseJsonObject(text);
  if (!json || !Array.isArray(json.outcomes)) return null;
  const refused: string[] = [];
  const askedIds = new Set(asked.map((finding) => finding.id));
  const outcomes: Record<string, { outcome: 'fixed' | 'open'; outcomeNote: string }> = {};
  for (const item of json.outcomes) {
    const row = (item ?? {}) as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    if (!askedIds.has(id)) {
      refused.push(`outcome of an unknown point: ${id || '(no id)'}`);
      continue;
    }
    outcomes[id] = { outcome: row.outcome === 'fixed' ? 'fixed' : 'open', outcomeNote: cut(row.note) };
  }
  for (const finding of asked) {
    if (outcomes[finding.id]) continue;
    outcomes[finding.id] = { outcome: 'open', outcomeNote: '' };
    refused.push(`no outcome for ${finding.id}`);
  }
  const raw = Array.isArray(json.newFindings) ? json.newFindings : [];
  const newFindings = readFindings(raw, SUPERVISOR_MAX_NEW_FINDINGS, refused).map((finding, index) => ({ id: `P${firstCount + index + 1}`, ...finding, pass: 2 as const }));
  return { outcomes, newFindings, refused };
}
