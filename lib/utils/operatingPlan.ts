/**
 * The Consulente's OPERATING PLAN (2026-11-19, doc/guide/consulente-piano.md): what to sell and how
 * much, when, what to buy and in which quotas, when to look again — written by the «Piano» stage as
 * ONE structured object on the finished report, shown on the book's page «Il piano operativo», and
 * the object a plan of accumulation is later created from.
 *
 * The model addresses every instrument by a KEY the app printed in the facts block (S = held and
 * buyable, N = new from the report, M = money-market fund): a key cannot be misspelt the way a name
 * can. `reconcileOperatingPlan` is the ONE pure check of what the model wrote, run on the server when
 * the plan is written and again, on the live portfolio, when the plan is created — every rule reads
 * `instrument.kind`, never the letter of the key.
 *
 * Zod-free and free of the hand-off and the optimizer: the Consulente's route imports this module
 * (the book reads `operatingPlanOf`), and its bundle must not pull them. The facts are built in
 * `operatingPlanFacts.ts`, which no component of the route imports.
 */

import type { AssetClass, AssetPrefill } from '@/types/assets';
import type { AllocationAdviceDocument } from '@/types/allocationAdvice';
import type { SaleTaxPerEuro } from '@/lib/utils/saleTax';
import { roundToCents } from '@/lib/utils/cents';
import { formatCurrency } from '@/lib/utils/formatters';
import { nextOrderUnits, sellableUnits, type LotRule } from '@/lib/utils/bondLot';
import { refillReserve } from '@/lib/utils/reserveRefill';

export type OperatingPlanAction = 'buy' | 'hold' | 'sell';

/** The legend of a key: what the app knew of the instrument when the plan was written. */
export interface OperatingPlanInstrument {
  ref: string;
  kind: 'held' | 'new' | 'cashFund';
  name: string;
  assetClass: AssetClass;
  subCategory?: string;
  /** held, cashFund. */
  assetId?: string;
  /** new only: what the asset is created from (the hand-off's prefill and the candidate's symbols). */
  prefill?: AssetPrefill;
  symbols?: string[];
  /**
   * A specific asset's weight in its sub-category as the user set it, and the level it is of —
   * `{assetClass}|{sub-target}` of the hand-off's row, not the asset's own sub-category (2026-11-23).
   */
  wanted?: { pct: number; group: string };
  /** A single bond's lot, in quotes and in nominal (2026-11-23); absent on anything else. */
  lot?: LotRule;
}

export interface OperatingPlanRow {
  ref: string;
  action: OperatingPlanAction;
  /** The target weight in the plan: the 'buy' rows sum to 100, 'hold' and 'sell' carry 0. */
  targetPercentage: number;
  /** 'sell' only; absent on a sale = every share. */
  sellQuantity?: number;
  /** 'sell' only, 1..months; absent = 1. */
  sellMonth?: number;
  /** 'sell' only: the ref of the 'buy' row its proceeds buy in the sale's month, the swap (owner, 2026-11-20). */
  reinvestInto?: string;
  reason: string;
  /** Sales only, the app's figures at writing time. */
  estimatedProceedsEur?: number;
  /** null = not estimable. */
  estimatedTaxEur?: number | null;
  taxUnknownReason?: 'cost-basis' | 'rate';
}

/** An outflow the user told with a date and an amount (2026-12-08): money the plan never invests while it is unpaid. */
export interface PlannedOutflow {
  label: string;
  amountEur: number;
  dateIso: string;
}

export interface OperatingPlan {
  summary: string;
  monthlyInflowEur: number;
  months: number;
  rows: OperatingPlanRow[];
  instruments: OperatingPlanInstrument[];
  reviewMonth?: number;
  reviewReason: string;
  departures: string[];
  /** The app's corrections at writing time, one sentence each. */
  corrections: string[];
  /** false = no 'buy' row above 0, or limits that cannot reach 100. */
  usable: boolean;
  /** The first instalments that only refill the reserve (2026-12-08), the app's count when the plan was written; absent = none. */
  reserveMonths?: number;
  /** The outflows the reserve held aside when the plan was written; the click holds aside those still to come. */
  heldAside?: PlannedOutflow[];
}

/** What a reconcile needs to know of today's portfolio, by key. */
export interface OperatingPlanFacts {
  instruments: OperatingPlanInstrument[];
  /** One entry per `held` and per `cashFund` key (never a `new` one). */
  held: Record<string, {
    quantity: number; priceEur: number; valueEur: number; keep: boolean;
    tax: SaleTaxPerEuro; minPct?: number; maxPct?: number;
    /** A bond's final premium (2026-11-23): the units it is owed on and the gross euro of each. */
    premium?: { units: number; perUnitEur: number };
  }>;
  /** Names of the user's specific assets the plan cannot buy; only when the plan is written, never at the click. */
  outOfPlan?: string[];
  /**
   * The cash the plan starts from (2026-12-08): the account the plan buys from, the reserve the click will use and
   * the outflows still to pay. Only when the plan is written: at the click the engine reads the live accounts, and
   * the rules that need it — the instalments that refill the reserve, a bond's lot, the review month — keep still.
   */
  cash?: { sourceEur: number; reserveEur: number; heldAside: PlannedOutflow[] };
}

/** What the stage answered, after the schema: the numbers are the reconcile's to check. */
export interface RawOperatingPlan {
  summary: string; monthlyInflowEur: number; months: number;
  rows: Array<{ ref: string; action: OperatingPlanAction; targetPercentage: number; sellQuantity?: number; sellMonth?: number; reinvestInto?: string; reason: string }>;
  reviewMonth?: number; reviewReason: string; departures: string[];
}

/** The plan of this report, or null: absent, running, failed, unusable, or written on another report. */
export function operatingPlanOf(document: Pick<AllocationAdviceDocument, 'operatingPlan' | 'report'> | null | undefined): OperatingPlan | null {
  const stored = document?.operatingPlan;
  if (!stored || stored.status !== 'ready' || !stored.plan?.usable || !document?.report) return null;
  return stored.reportFinishedAt.getTime() === document.report.finishedAt.getTime() ? stored.plan : null;
}

// ─── The reconcile ────────────────────────────────────────────────────────────

export const OPERATING_PLAN_MIN_MONTHS = 1;
export const OPERATING_PLAN_MAX_MONTHS = 60;
/** The quotas' sum the reconcile scales silently: the proposal's own tolerance (`PROPOSAL_SUM_TOLERANCE`), here without zod. */
export const OPERATING_PLAN_SUM_TOLERANCE = 0.5;
/** How far from 100 the quotas may stay once the limits are applied before the plan is unusable. */
export const OPERATING_PLAN_LIMITS_TOLERANCE = 0.005;

const EPSILON = 1e-9;

function formatPct(value: number): string {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(value);
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 6 }).format(value);
}

/** «A», «A e B», «A, B e C». */
function joinNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export const OPERATING_PLAN_COPY = {
  /** The page's label of `describePlanReserve`'s sentences. */
  reserveLabel: 'La riserva prima',
  months: (n: number) => `La durata indicata non è fra ${OPERATING_PLAN_MIN_MONTHS} e ${OPERATING_PLAN_MAX_MONTHS} mesi: il piano dura ${n} ${n === 1 ? 'mese' : 'mesi'}.`,
  unknownRef: 'Il piano citava uno strumento che non è fra i tuoi né fra quelli del report: la riga non entra.',
  cashFund: (name: string) => `${name} è un fondo monetario: il piano non lo compra.`,
  kept: (name: string) => `Hai indicato di tenere ${name}: la vendita non entra nel piano.`,
  tooMany: (asked: number, name: string, held: number) => `Il Consulente indicava ${formatQuantity(asked)} quote di ${name}: il piano ne vende ${formatQuantity(held)}, quelle che possiedi.`,
  toLot: (asked: number, name: string, sold: number) =>
    `Il Consulente indicava ${formatQuantity(asked)} quote di ${name}: il piano ne vende ${formatQuantity(sold)}, quanto il suo taglio minimo permette.`,
  belowLot: (name: string) => `La vendita parziale di ${name} non rispetta il suo taglio minimo: non entra nel piano.`,
  premiumLost: (name: string, units: number, lostEur: number) =>
    `Vendendo ${name} perdi il premio finale su ${formatQuantity(units)} quote: ${formatCurrency(lostEur, 'EUR')} lordi a scadenza.`,
  saleMonth: (name: string, month: number) => `La vendita di ${name} era fissata fuori dal piano: va al mese ${month}.`,
  swapDropped: (name: string) => `La vendita di ${name} reinvestiva in uno strumento che il piano non compra: il ricavato entra nel piano come le altre vendite.`,
  forgotten: (names: readonly string[]) =>
    names.length === 1
      ? `${names[0]}: il piano non lo cita. Resta dov'è e il piano non lo compra.`
      : `${joinNames(names)}: il piano non li cita. Restano dove sono e il piano non li compra.`,
  scaled: (sum: number) => `Le quote sommavano a ${formatPct(sum)}%: riportate a 100 in proporzione.`,
  limit: (name: string, from: number, to: number) => `${name}: quota portata dal ${formatPct(from)}% al ${formatPct(to)}%, il limite dei tuoi Criteri del modello.`,
  limitsUnreachable: 'I limiti dei tuoi Criteri del modello non lasciano arrivare al 100%: il piano non può diventare un piano di accumulo.',
  wantedWeights: (subTarget: string) => `${subTarget}: le quote degli asset specifici seguono i pesi che hai dato in Impostazioni.`,
  outOfPlan: (name: string) => `${name} non ha un ticker né un ISIN: il piano non lo compra.`,
  nothingBought: 'Il piano non compra niente: non può diventare un piano di accumulo.',
  underLot: (name: string, shareEur: number, lotEur: number) =>
    `${name}: la sua parte del piano (${formatCurrency(shareEur, 'EUR')}) non arriva al taglio minimo (circa ${formatCurrency(lotEur, 'EUR')}): il piano non lo compra e le altre quote salgono in proporzione.`,
  reviewMoved: (asked: number, month: number) =>
    `Il Consulente fissava la revisione al mese ${asked}, quando il piano sta ancora ricostituendo la riserva: va al mese ${month}, il primo in cui compra.`,
  onlyReserve: 'Le rate del piano bastano solo a ricostituire la riserva: il piano non compra niente e non può diventare un piano di accumulo.',
} as const;

/** «15/01/2027» of «2027-01-15»: the day as written, never through a `Date` and its zone. */
export function formatIsoDay(dateIso: string): string {
  return `${dateIso.slice(8, 10)}/${dateIso.slice(5, 7)}/${dateIso.slice(0, 4)}`;
}

/** What the page says of the reserve before the plan's groups: the instalments that only refill it, what it holds aside. */
export function describePlanReserve(plan: Pick<OperatingPlan, 'reserveMonths' | 'heldAside' | 'months'>): string[] {
  const out: string[] = [];
  const n = plan.reserveMonths ?? 0;
  if (n > 0 && n < plan.months) {
    out.push(n === 1
      ? 'La prima rata ricostituisce la riserva e non compra niente: il piano compra dal mese 2.'
      : `Le prime ${n} rate ricostituiscono la riserva e non comprano niente: il piano compra dal mese ${n + 1}.`);
  }
  for (const outflow of plan.heldAside ?? []) {
    out.push(`La riserva tiene da parte anche ${formatCurrency(outflow.amountEur, 'EUR')} per ${outflow.label}, da pagare entro il ${formatIsoDay(outflow.dateIso)}: il piano non li investe.`);
  }
  return out;
}

const KEY = '[SNM]\\d{1,3}';
const KEYS_IN_BRACKETS = new RegExp(`\\s*\\(\\s*(${KEY}(?:\\s*(?:,|e)\\s*${KEY})*)\\s*\\)`, 'g');
const BARE_KEY = new RegExp(`\\b${KEY}\\b`, 'g');

/**
 * A sentence without the keys (2026-12-08: a real plan showed «(N2)» in a departure). A key in brackets beside
 * its instrument's name goes; one standing for the name becomes the name; a key the facts do not know goes when
 * it is in brackets and stays when it is bare (it may be a word of the user's). Idempotent: a name carries no key.
 */
function withoutKeys(text: string, nameOf: (ref: string) => string | undefined): string {
  const said = (name: string) => text.toLowerCase().includes(name.toLowerCase());
  return text
    .replace(KEYS_IN_BRACKETS, (_match, keys: string) => {
      const names = (keys.match(BARE_KEY) ?? []).map((key) => nameOf(key)).filter((name): name is string => name !== undefined && !said(name));
      return names.length > 0 ? ` (${names.join(', ')})` : '';
    })
    .replace(BARE_KEY, (key) => nameOf(key) ?? key)
    .trim();
}

type WorkRow = { ref: string; action: OperatingPlanAction; targetPercentage: number; sellQuantity?: number; sellMonth?: number; reinvestInto?: string; reason: string };

const finiteOr = (value: number | undefined, fallback: number) => (value !== undefined && Number.isFinite(value) ? value : fallback);
const clampInt = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

/**
 * Spreads `diff` over the 'buy' rows not yet fixed at a limit, in proportion to their quotas, until
 * every row is within its limits or nothing is left to move: a row a redistribution pushes past a
 * limit is clamped and fixed, silently, and the pass repeats. Moves the quotas in place.
 */
function redistributeWithinLimits(rows: WorkRow[], limits: (ref: string) => { min: number; max: number }, fixed: Set<string>): void {
  for (let pass = 0; pass <= rows.length; pass++) {
    const buys = rows.filter((row) => row.action === 'buy');
    const diff = 100 - buys.reduce((sum, row) => sum + row.targetPercentage, 0);
    if (Math.abs(diff) <= EPSILON) return;
    const free = buys.filter((row) => !fixed.has(row.ref));
    const weight = free.reduce((sum, row) => sum + row.targetPercentage, 0);
    if (free.length === 0) return;
    for (const row of free) {
      row.targetPercentage += weight > 0 ? (diff * row.targetPercentage) / weight : diff / free.length;
    }
    let clamped = false;
    for (const row of free) {
      const { min, max } = limits(row.ref);
      if (row.targetPercentage > max + EPSILON || row.targetPercentage < min - EPSILON) {
        row.targetPercentage = Math.min(max, Math.max(min, row.targetPercentage));
        fixed.add(row.ref);
        clamped = true;
      }
    }
    if (!clamped) return;
  }
}

/**
 * The seventeen rules (doc/guide/consulente-piano.md § The reconcile), in order; each correction
 * pushes ONE sentence. The scaling to 100 runs BEFORE the limits, so a quota clamped to its limit
 * is never scaled off it again — which is what makes the function idempotent: a second pass adds
 * no sentence. The rows come back in the order of `facts.instruments` (S, N, M).
 */
export function reconcileOperatingPlan(raw: RawOperatingPlan, facts: OperatingPlanFacts): OperatingPlan {
  const corrections: string[] = [];
  const byRef = new Map(facts.instruments.map((instrument) => [instrument.ref, instrument]));
  const nameOf = (ref: string) => byRef.get(ref)?.name ?? ref;
  const kindOf = (ref: string) => byRef.get(ref)?.kind;

  // 1. The duration.
  const rawMonths = finiteOr(raw.months, OPERATING_PLAN_MIN_MONTHS);
  const months = clampInt(rawMonths, OPERATING_PLAN_MIN_MONTHS, OPERATING_PLAN_MAX_MONTHS);
  if (Math.round(rawMonths) !== months || !Number.isFinite(raw.months)) corrections.push(OPERATING_PLAN_COPY.months(months));

  // 2. The inflow: whether there is money to invest is the click's check, not this one's.
  const monthlyInflowEur = Number.isFinite(raw.monthlyInflowEur) && raw.monthlyInflowEur > 0 ? raw.monthlyInflowEur : 0;

  // 3. Unknown keys and second rows for a key.
  const seen = new Set<string>();
  let unknown = false;
  const rows: WorkRow[] = [];
  for (const row of raw.rows) {
    if (!byRef.has(row.ref) || seen.has(row.ref)) {
      unknown = true;
      continue;
    }
    seen.add(row.ref);
    rows.push({
      ref: row.ref,
      action: row.action,
      targetPercentage: finiteOr(row.targetPercentage, 0),
      ...(row.sellQuantity !== undefined ? { sellQuantity: row.sellQuantity } : {}),
      ...(row.sellMonth !== undefined ? { sellMonth: row.sellMonth } : {}),
      ...(row.reinvestInto !== undefined ? { reinvestInto: row.reinvestInto } : {}),
      reason: row.reason,
    });
  }
  if (unknown) corrections.push(OPERATING_PLAN_COPY.unknownRef);

  const removeSale = (row: WorkRow) => {
    delete row.sellQuantity;
    delete row.sellMonth;
    delete row.reinvestInto;
    row.action = kindOf(row.ref) === 'held' && row.targetPercentage > 0 ? 'buy' : 'hold';
  };

  // 4. A new instrument is only bought; a money-market fund is never bought.
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index];
    const kind = kindOf(row.ref);
    if (kind === 'new' && row.action !== 'buy') rows.splice(index, 1);
  }
  for (const row of rows) {
    if (kindOf(row.ref) === 'cashFund' && row.action === 'buy') {
      row.action = 'hold';
      row.targetPercentage = 0;
      corrections.push(OPERATING_PLAN_COPY.cashFund(nameOf(row.ref)));
    }
  }

  // 5. The answers' «da tenere» are never sold; «smetti di comprare» stays allowed.
  for (const row of rows) {
    if (row.action === 'sell' && facts.held[row.ref]?.keep) {
      removeSale(row);
      corrections.push(OPERATING_PLAN_COPY.kept(nameOf(row.ref)));
    }
  }

  // 6. The quantities held.
  for (const row of rows) {
    if (row.action !== 'sell') continue;
    const heldQuantity = facts.held[row.ref]?.quantity ?? 0;
    if (heldQuantity <= 0) {
      removeSale(row);
      continue;
    }
    if (row.sellQuantity !== undefined) {
      const asked = Number.isFinite(row.sellQuantity) ? Math.floor(row.sellQuantity) : 0;
      if (asked <= 0) {
        removeSale(row);
        continue;
      }
      // A partial sale of a single bond is brought down to what its lot allows, or leaves the plan (owner, 2026-11-23).
      const lot = facts.instruments.find((instrument) => instrument.ref === row.ref)?.lot;
      if (asked >= heldQuantity) {
        delete row.sellQuantity;
        if (asked > heldQuantity) corrections.push(OPERATING_PLAN_COPY.tooMany(asked, nameOf(row.ref), heldQuantity));
      } else if (lot) {
        const whole = sellableUnits(asked, lot, heldQuantity);
        if (whole <= 0) {
          corrections.push(OPERATING_PLAN_COPY.belowLot(nameOf(row.ref)));
          removeSale(row);
          continue;
        }
        if (whole !== asked) corrections.push(OPERATING_PLAN_COPY.toLot(asked, nameOf(row.ref), whole));
        row.sellQuantity = whole;
      } else {
        row.sellQuantity = asked;
      }
    }
    // The sale stays (owner, 2026-11-23): what it gives up of a final premium, in euro. No quantity = everything.
    const premium = facts.held[row.ref]?.premium;
    if (premium) {
      const sold = row.sellQuantity ?? heldQuantity;
      const units = Math.min(premium.units, heldQuantity) - Math.max(0, heldQuantity - sold);
      if (units > EPSILON) corrections.push(OPERATING_PLAN_COPY.premiumLost(nameOf(row.ref), units, roundToCents(units * premium.perUnitEur)));
    }
  }

  // 7. A sale keeps the rest where it is: the plan does not buy what it sells. 8. Its month.
  for (const row of rows) {
    if (row.action !== 'sell') {
      delete row.sellQuantity;
      delete row.sellMonth;
      delete row.reinvestInto;
      continue;
    }
    row.targetPercentage = 0;
    if (row.sellMonth === undefined) continue;
    const asked = finiteOr(row.sellMonth, 1);
    const month = clampInt(asked, 1, months);
    if (month !== Math.round(asked) || !Number.isFinite(row.sellMonth)) corrections.push(OPERATING_PLAN_COPY.saleMonth(nameOf(row.ref), month));
    row.sellMonth = month;
  }

  // 8b. The swap (owner, 2026-11-20): it buys a row the plan buys, never the sold one; otherwise the sale is an
  // ordinary one. A row a swap buys stays a buy at quota 0: the swap alone funds it.
  const swapTargets = new Set<string>();
  for (const row of rows) {
    if (row.reinvestInto === undefined) continue;
    const target = rows.find((other) => other.ref === row.reinvestInto);
    if (!target || target.ref === row.ref || target.action !== 'buy') {
      delete row.reinvestInto;
      corrections.push(OPERATING_PLAN_COPY.swapDropped(nameOf(row.ref)));
      continue;
    }
    swapTargets.add(target.ref);
  }

  // 9. Every held instrument has a row.
  const forgotten = facts.instruments.filter((instrument) => instrument.kind === 'held' && !rows.some((row) => row.ref === instrument.ref));
  for (const instrument of forgotten) rows.push({ ref: instrument.ref, action: 'hold', targetPercentage: 0, reason: '' });
  if (forgotten.length > 0) corrections.push(OPERATING_PLAN_COPY.forgotten(forgotten.map((instrument) => instrument.name)));

  // 10. The quotas' signs and the actions they imply.
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index];
    const kind = kindOf(row.ref);
    if (row.targetPercentage < 0) row.targetPercentage = 0;
    if (kind === 'cashFund') row.targetPercentage = 0;
    if (row.action === 'buy' && row.targetPercentage <= 0) {
      if (swapTargets.has(row.ref)) continue;
      if (kind === 'new') rows.splice(index, 1);
      else row.action = 'hold';
    } else if (row.action === 'hold' && row.targetPercentage > 0) {
      if (kind === 'held') row.action = 'buy';
      else row.targetPercentage = 0;
    }
  }

  // 11. The 'buy' quotas back to 100, in proportion.
  const buys = () => rows.filter((row) => row.action === 'buy');
  const sum = buys().reduce((total, row) => total + row.targetPercentage, 0);
  if (sum > 0 && Math.abs(sum - 100) > EPSILON) {
    for (const row of buys()) row.targetPercentage = (row.targetPercentage * 100) / sum;
    if (Math.abs(sum - 100) > OPERATING_PLAN_SUM_TOLERANCE) corrections.push(OPERATING_PLAN_COPY.scaled(sum));
  }

  // 11b. The cash (2026-12-08), only when the plan is written. The instalments that refill the reserve are the
  // engine's own count (`refillReserve`): the account, the reserve with the outflows held aside on top, the sales in
  // their months — but a swap's, which buys its instrument, and a money-market fund's, which raises the reserve by
  // what it brings. Then a bond's lot, on the money the plan really spends: a quota that never reaches an order is
  // no purchase, and the others take its share.
  const cash = facts.cash;
  let reserveMonths = 0;
  if (cash) {
    const reserveEur = cash.reserveEur + cash.heldAside.reduce((total, outflow) => total + outflow.amountEur, 0);
    const proceedsOf = (row: WorkRow) => (row.sellQuantity ?? facts.held[row.ref]?.quantity ?? 0) * (facts.held[row.ref]?.priceEur ?? 0);
    const sales = rows
      .filter((row) => row.action === 'sell' && row.reinvestInto === undefined && kindOf(row.ref) !== 'cashFund')
      .map((row) => ({ offset: (row.sellMonth ?? 1) - 1, eur: proceedsOf(row) }));
    const shortfallEur = Math.max(0, reserveEur - cash.sourceEur);
    reserveMonths = refillReserve(shortfallEur, monthlyInflowEur, months, sales).refillMonths;
    const spendableEur = Math.max(0, cash.sourceEur - reserveEur)
      + Math.max(0, sales.reduce((total, sale) => total + sale.eur, 0) + monthlyInflowEur * months - shortfallEur);
    const swappedInto = (ref: string) => rows.filter((row) => row.reinvestInto === ref).reduce((total, row) => total + proceedsOf(row), 0);
    for (let pass = 0; pass < rows.length; pass++) {
      const total = buys().reduce((acc, row) => acc + row.targetPercentage, 0);
      // The one furthest from its lot goes first: what it leaves may carry another one over its own.
      let worst: { row: WorkRow; shareEur: number; lotEur: number } | null = null;
      for (const row of buys()) {
        const instrument = byRef.get(row.ref);
        if (!instrument?.lot || !(total > 0)) continue;
        const fact = facts.held[row.ref];
        // A new bond has no price yet: par, 1 € of nominal a unit.
        const unitEur = fact && fact.priceEur > 0 ? fact.priceEur : instrument.lot.minNominal / instrument.lot.minUnits;
        const lotEur = roundToCents(nextOrderUnits(instrument.lot, fact?.quantity ?? 0) * unitEur);
        const shareEur = roundToCents((spendableEur * row.targetPercentage) / total + swappedInto(row.ref));
        if (shareEur + 0.005 < lotEur && (!worst || shareEur / lotEur < worst.shareEur / worst.lotEur)) worst = { row, shareEur, lotEur };
      }
      if (!worst) break;
      corrections.push(OPERATING_PLAN_COPY.underLot(nameOf(worst.row.ref), worst.shareEur, worst.lotEur));
      for (const sale of rows) if (sale.reinvestInto === worst.row.ref) delete sale.reinvestInto;
      if (kindOf(worst.row.ref) === 'new') rows.splice(rows.indexOf(worst.row), 1);
      else {
        worst.row.action = 'hold';
        worst.row.targetPercentage = 0;
      }
      const left = buys().reduce((acc, row) => acc + row.targetPercentage, 0);
      if (left > 0) for (const row of buys()) row.targetPercentage = (row.targetPercentage * 100) / left;
    }
  }

  // 12. The user's weights (owner, 2026-11-23): the specific assets of one sub-category split what the plan gives
  // them TOGETHER in proportion to the weights set in Impostazioni. Only the rows the plan buys: one it holds or
  // sells keeps out, and the others split among themselves.
  const wantedOf = (ref: string) => facts.instruments.find((item) => item.ref === ref)?.wanted;
  const groups = new Map<string, WorkRow[]>();
  for (const row of buys()) {
    const wanted = wantedOf(row.ref);
    if (!wanted || !(row.targetPercentage > 0)) continue;
    groups.set(wanted.group, [...(groups.get(wanted.group) ?? []), row]);
  }
  for (const [group, members] of groups) {
    const weights = members.map((row) => wantedOf(row.ref)!.pct);
    const weightSum = weights.reduce((sum, pct) => sum + pct, 0);
    if (members.length < 2 || !(weightSum > 0)) continue;
    const total = members.reduce((sum, row) => sum + row.targetPercentage, 0);
    let moved = false;
    members.forEach((row, index) => {
      const next = (total * weights[index]) / weightSum;
      if (Math.abs(next - row.targetPercentage) > OPERATING_PLAN_SUM_TOLERANCE) moved = true;
      row.targetPercentage = next;
    });
    if (moved) corrections.push(OPERATING_PLAN_COPY.wantedWeights(group.split('|')[1]));
  }

  // 13. The limits of «Criteri del modello», AFTER the scaling and the user's weights: they are the user's too, and they win.
  const limits = (ref: string) => ({ min: facts.held[ref]?.minPct ?? 0, max: facts.held[ref]?.maxPct ?? 100 });
  let usable = true;
  if (sum > 0) {
    const fixed = new Set<string>();
    for (const row of buys()) {
      const { min, max } = limits(row.ref);
      const bounded = Math.min(max, Math.max(min, row.targetPercentage));
      if (Math.abs(bounded - row.targetPercentage) > EPSILON) {
        corrections.push(OPERATING_PLAN_COPY.limit(nameOf(row.ref), roundToCents(row.targetPercentage), bounded));
        row.targetPercentage = bounded;
        fixed.add(row.ref);
      }
    }
    if (fixed.size > 0) redistributeWithinLimits(rows, limits, fixed);
    const total = buys().reduce((acc, row) => acc + row.targetPercentage, 0);
    if (Math.abs(total - 100) > OPERATING_PLAN_LIMITS_TOLERANCE) {
      usable = false;
      corrections.push(OPERATING_PLAN_COPY.limitsUnreachable);
    }
  }

  // 14. Two decimals; the missing or extra cents to the largest quota its limits leave room on.
  const order = new Map(facts.instruments.map((instrument, index) => [instrument.ref, index]));
  rows.sort((a, b) => (order.get(a.ref) ?? 0) - (order.get(b.ref) ?? 0));
  for (const row of buys()) row.targetPercentage = roundToCents(row.targetPercentage);
  if (usable && buys().length > 0) {
    const cents = Math.round((100 - buys().reduce((acc, row) => acc + row.targetPercentage, 0)) * 100);
    if (cents !== 0) {
      const delta = cents / 100;
      const room = buys().filter((row) => {
        const { min, max } = limits(row.ref);
        const next = row.targetPercentage + delta;
        return next <= max + EPSILON && next >= min - EPSILON;
      });
      // The stable sort keeps the facts' order among equal quotas: the first one wins a tie.
      const target = [...room].sort((a, b) => b.targetPercentage - a.targetPercentage)[0];
      if (target) target.targetPercentage = roundToCents(target.targetPercentage + delta);
    }
  }

  // 15. The review month.
  let reviewMonth = raw.reviewMonth !== undefined && Number.isFinite(raw.reviewMonth) && Math.round(raw.reviewMonth) >= 1 && Math.round(raw.reviewMonth) <= months
    ? Math.round(raw.reviewMonth)
    : undefined;
  // A review before the first purchase has nothing to look at (2026-12-08): it goes to the first month the plan buys.
  if (reviewMonth !== undefined && reviewMonth <= reserveMonths) {
    if (reserveMonths < months) corrections.push(OPERATING_PLAN_COPY.reviewMoved(reviewMonth, reserveMonths + 1));
    reviewMonth = reserveMonths < months ? reserveMonths + 1 : undefined;
  }

  // 16. A plan that buys nothing is no plan of accumulation: no quota above 0, or every instalment gone to the reserve.
  if (!buys().some((row) => row.targetPercentage > 0)) {
    corrections.push(OPERATING_PLAN_COPY.nothingBought);
    usable = false;
  } else if (cash && reserveMonths >= months) {
    corrections.push(OPERATING_PLAN_COPY.onlyReserve);
    usable = false;
  }

  // 17. The specific assets the plan cannot buy (owner, 2026-11-23). Last, but for an unusable plan: «Applica»
  // shows its last correction as the reason.
  const outOfPlan = (facts.outOfPlan ?? []).map((name) => OPERATING_PLAN_COPY.outOfPlan(name));

  // The model's sentences call an instrument by its name: the keys live in `ref` and `reinvestInto` alone.
  const said = (text: string) => withoutKeys(text, (ref) => byRef.get(ref)?.name.trim());

  // The sales' figures: on the quantity really sold, at the price and the tax of today.
  const out: OperatingPlanRow[] = rows.map((row) => {
    if (row.action !== 'sell') return { ref: row.ref, action: row.action, targetPercentage: row.targetPercentage, reason: said(row.reason) };
    const fact = facts.held[row.ref];
    const quantitySold = row.sellQuantity ?? fact?.quantity ?? 0;
    const proceeds = roundToCents(quantitySold * (fact?.priceEur ?? 0));
    const tax = fact?.tax ?? { kind: 'exempt' as const };
    return {
      ref: row.ref,
      action: row.action,
      targetPercentage: 0,
      ...(row.sellQuantity !== undefined ? { sellQuantity: row.sellQuantity } : {}),
      ...(row.sellMonth !== undefined ? { sellMonth: row.sellMonth } : {}),
      ...(row.reinvestInto !== undefined ? { reinvestInto: row.reinvestInto } : {}),
      reason: said(row.reason),
      estimatedProceedsEur: proceeds,
      ...(tax.kind === 'taxed'
        ? { estimatedTaxEur: roundToCents(proceeds * tax.perEuro) }
        : tax.kind === 'exempt'
          ? { estimatedTaxEur: 0 }
          : { estimatedTaxEur: null, taxUnknownReason: tax.reason }),
    };
  });

  return {
    summary: said(raw.summary),
    monthlyInflowEur,
    months,
    rows: out,
    instruments: facts.instruments,
    ...(reviewMonth !== undefined ? { reviewMonth } : {}),
    reviewReason: said(raw.reviewReason),
    departures: raw.departures.map(said),
    corrections: usable ? [...corrections, ...outOfPlan] : [...outOfPlan, ...corrections],
    usable,
    ...(reserveMonths > 0 ? { reserveMonths } : {}),
    ...(cash && cash.heldAside.length > 0 ? { heldAside: cash.heldAside } : {}),
  };
}
