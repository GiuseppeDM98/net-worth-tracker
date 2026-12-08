/**
 * accumulationCalendarNarrative — the sentence the calendar's OPEN month prints (2026-12-08), only that surface's.
 *
 * Why an instalment is under or over the monthly amount: the plan buys whole units (a single bond, whole lots), so
 * a position whose share does not reach one buys nothing that month and its money waits in the carry
 * (`Installment.carryInEur`, the carry ENTERING a month, recorded per position in cents by `scheduleInstallments`),
 * to be spent in a later month; the last month spends what is left (`spendLeftovers`) and keeps `residualEur`.
 * Every figure is read from the plan document — never a recomputed schedule. Pure: no Firebase, no DOM.
 */
import type { AccumulationPlan, Installment, PlanPosition } from '@/types/accumulationPlan';
import { hasBondLot, type BondLotFields } from './bondLot';
import { buysRegularly, isRegularLine } from './accumuloMonth';
import { cachedFormatCurrencyEUR } from './formatters';
import { monthLabelLong, parseMonthKey } from './planMonths';

/**
 * Under this a part of the sentence is not said: the engine records each position's carry rounded to the cent, and a
 * month's figures are sums of DIFFERENCES of two such values (the next month's carry minus this month's), each off by
 * up to 1 cent — a sum over P positions is exact within P × 1 cent, under 1 € for any plan of fewer than 100 positions
 * (the last month's plain sum of carries within P × 0,5 cent). Below 1 € the sentence would explain a rounding, not a
 * purchase.
 */
export const CALENDAR_CARRY_MIN_EUR = 1;

/** A position's carry that moved by less than this did not move (float noise on figures recorded in cents). */
const MOVED_EUR = 0.005;

const eur = (value: number) => cachedFormatCurrencyEUR(value);

/**
 * «la quota di 2 strumenti non arriva a una quota intera e quella di un titolo non arriva a un taglio», or the plain
 * reason. A position whose instrument is not known (`CarryPositionKinds.unresolved`) gets the reason true of a unit
 * and of a lot: «non arriva a un acquisto intero».
 */
function waitReason(unitCount: number, lotCount: number, unresolvedCount = 0): string {
  const named = unitCount > 0 || lotCount > 0;
  const parts: string[] = [];
  if (unitCount > 0) parts.push(`${unitCount === 1 ? 'uno strumento' : `${unitCount} strumenti`} non arriva a una quota intera`);
  if (lotCount > 0) parts.push(`${lotCount === 1 ? 'un titolo' : `${lotCount} titoli`} non arriva a un taglio`);
  if (unresolvedCount > 0) {
    const others = named
      ? (unresolvedCount === 1 ? 'un altro strumento' : `altri ${unresolvedCount} strumenti`)
      : (unresolvedCount === 1 ? 'uno strumento' : `${unresolvedCount} strumenti`);
    parts.push(`${others} non arriva a un acquisto intero`);
  }
  if (parts.length === 0) return 'si comprano solo quote intere';
  const said = parts.map((part, at) => `${at === 0 ? 'la quota' : 'quella'} di ${part}`);
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join(', ')} e ${said[said.length - 1]}`;
}

/**
 * Whether the month's regular lines are still the ones the schedule wrote — the only lines its carry describes
 * (nothing rewrites `carryInEur` after scheduling). A line is not when it is skipped, executed at another quantity
 * than planned, or recalibrated: marked `recalibrated` (2026-12-08 on), or — a recalibration before the mark — priced
 * otherwise than at activation (`baseline.pricesEur`, the price the first schedule used; a revised segment has no such
 * record, so there only the mark tells).
 */
function stillTheSchedule(
  plan: Pick<AccumulationPlan, 'revisions' | 'baseline'>,
  installment: Installment,
): boolean {
  const firstRevisedIndex = Math.min(...(plan.revisions ?? []).map((revision) => revision.fromIndex));
  const activationPrices = installment.index < firstRevisedIndex ? plan.baseline?.pricesEur : undefined;
  return installment.lines.filter(isRegularLine).every((line) => {
    if (line.recalibrated) return false;
    if (line.status === 'skipped') return false;
    if (line.status === 'executed' && line.executedQuantity !== line.plannedQuantity) return false;
    const activationPrice = activationPrices?.[line.assetId];
    return activationPrice === undefined || Math.abs(line.priceEurAtPlan - activationPrice) < PRICE_EPSILON;
  });
}

/** The same unit price: the schedule copies the activation's price as is, never rounded. */
const PRICE_EPSILON = 1e-9;

/**
 * The open month's sentence for the instalment `installmentIndex` of the plan; null when there is nothing to say: not a
 * regular instalment (only the reserve, only a swap), a month whose lines are no longer the schedule's
 * (`stillTheSchedule`), the last month kept before a revision, or every figure under `CALENDAR_CARRY_MIN_EUR`.
 * `kinds` (`planCarryPositionKinds`): the positions a bond's lot binds wait for a lot, not a unit; the ones whose
 * instrument is not known wait for «un acquisto intero»; every other position for a whole unit.
 */
export function describeInstalmentCarry(
  plan: Pick<AccumulationPlan, 'installments' | 'residualEur' | 'revisions' | 'baseline'>,
  installmentIndex: number,
  kinds: Partial<CarryPositionKinds> = {},
): string | null {
  const lotPositionIds = kinds.lots ?? new Set<string>();
  const unresolvedPositionIds = kinds.unresolved ?? new Set<string>();
  const at = plan.installments.findIndex((installment) => installment.index === installmentIndex);
  if (at < 0) return null;
  const installment = plan.installments[at];
  if (!buysRegularly(installment)) return null;
  // The carry was written with the schedule's lines: a month skipped, bought otherwise or recalibrated has no true figure.
  if (!stillTheSchedule(plan, installment)) return null;
  const carryIn = installment.carryInEur ?? {};
  const next = plan.installments[at + 1];

  if (!next) {
    // The last month: what waited enters and is spent with the leftovers; what no order takes stays as liquidity.
    const enteredEur = Object.values(carryIn).reduce((sum, value) => sum + Math.max(0, value), 0);
    const residualEur = plan.residualEur ?? 0;
    const sentences: string[] = [];
    if (enteredEur >= CALENDAR_CARRY_MIN_EUR) sentences.push(`Ultima rata: entrano ${eur(enteredEur)} rimasti dai mesi prima.`);
    // No cause: `residualEur` also holds a swap's whole proceeds when its asset has no price, which may well buy more.
    if (residualEur >= CALENDAR_CARRY_MIN_EUR) sentences.push(`Restano ${eur(residualEur)} di liquidità.`);
    return sentences.length > 0 ? sentences.join(' ') : null;
  }

  // A revision from the next month rescheduled it with a carry of 0: what waited was folded into the revision's
  // liquidity, not spent, so the carry across this boundary compares two different schedules — nothing to say.
  if ((plan.revisions ?? []).some((revision) => revision.fromIndex === next.index)) return null;

  const carryOut = next.carryInEur ?? {};
  const bought = new Set(installment.lines.filter(isRegularLine).map((line) => line.positionId));
  let idleEur = 0;
  let remaindersEur = 0;
  let spentEur = 0;
  let idleUnits = 0;
  let idleLots = 0;
  let idleUnresolved = 0;
  for (const positionId of new Set([...Object.keys(carryIn), ...Object.keys(carryOut)])) {
    const delta = (carryOut[positionId] ?? 0) - (carryIn[positionId] ?? 0);
    if (delta > MOVED_EUR) {
      // The reason names the positions that bought nothing; a buyer only kept the part under one more unit.
      if (bought.has(positionId)) {
        remaindersEur += delta;
      } else {
        idleEur += delta;
        if (unresolvedPositionIds.has(positionId)) idleUnresolved += 1;
        else if (lotPositionIds.has(positionId)) idleLots += 1;
        else idleUnits += 1;
      }
    } else if (delta < -MOVED_EUR) {
      spentEur -= delta;
    }
  }

  const sentences: string[] = [];
  const nextYearDiffers = parseMonthKey(next.month).year !== parseMonthKey(installment.month).year;
  const nextMonth = monthLabelLong(next.month, nextYearDiffers);
  // «ad aprile», «ad agosto»: the d before the same vowel, and only there.
  const passTo = `passano ${/^a/i.test(nextMonth) ? 'ad' : 'a'} ${nextMonth}`;
  const idleSaid = idleEur >= CALENDAR_CARRY_MIN_EUR;
  if (idleSaid) sentences.push(`${eur(idleEur)} ${passTo}: ${waitReason(idleUnits, idleLots, idleUnresolved)}.`);
  if (remaindersEur >= CALENDAR_CARRY_MIN_EUR) {
    sentences.push(
      idleSaid
        ? `Altri ${eur(remaindersEur)} sono i resti degli acquisti: ${waitReason(0, 0)}.`
        : `${eur(remaindersEur)} ${passTo}: ${waitReason(0, 0)}.`,
    );
  }
  if (spentEur >= CALENDAR_CARRY_MIN_EUR) {
    sentences.push(`Entrano ${sentences.length > 0 ? 'anche ' : ''}${eur(spentEur)} rimasti dai mesi prima.`);
  }
  return sentences.length > 0 ? sentences.join(' ') : null;
}

/**
 * What kind of purchase each carried position waits for, for `describeInstalmentCarry`: `lots` are the positions whose
 * buying instrument a bond's lot binds (`hasBondLot`), `unresolved` the ones whose instrument is not known; every other
 * position waits for a whole unit.
 */
export interface CarryPositionKinds {
  lots: ReadonlySet<string>;
  unresolved: ReadonlySet<string>;
}

/**
 * Each position the carry names, resolved to its instrument: from today's positions, else — a position a revision
 * replaced, whose earlier months keep their carry under its old id (`buildRevisedPlan`) — from the latest line that
 * bought for it. A position that never bought before it was dropped, or whose instrument is gone, stays unresolved:
 * the document keeps no older positions.
 */
export function planCarryPositionKinds(
  plan: { positions: ReadonlyArray<Pick<PlanPosition, 'id' | 'buyAssetId'>>; installments: ReadonlyArray<Installment> },
  assets: ReadonlyArray<BondLotFields & { id: string }>,
): CarryPositionKinds {
  const assetIdOf = new Map<string, string>();
  for (const installment of plan.installments) {
    for (const line of installment.lines) assetIdOf.set(line.positionId, line.assetId);
  }
  for (const position of plan.positions) assetIdOf.set(position.id, position.buyAssetId);

  const positionIds = new Set(plan.positions.map((position) => position.id));
  for (const installment of plan.installments) {
    for (const positionId of Object.keys(installment.carryInEur ?? {})) positionIds.add(positionId);
  }
  const lots = new Set<string>();
  const unresolved = new Set<string>();
  for (const positionId of positionIds) {
    const assetId = assetIdOf.get(positionId);
    const asset = assetId === undefined ? undefined : assets.find((candidate) => candidate.id === assetId);
    if (!asset) unresolved.add(positionId);
    else if (hasBondLot(asset)) lots.add(positionId);
  }
  return { lots, unresolved };
}
