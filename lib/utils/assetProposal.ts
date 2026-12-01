/**
 * An account, a property, a pension fund or a loan told to the Assistente (2026-11-23): the block
 * the model writes and the asset document it becomes — the fields the asset form writes for that
 * type, no others. These four hold their value in `quantity` at price 1 and have no trade ledger.
 */
import { z } from 'zod';
import type { Asset, AssetFormData, FamilyMember } from '@/types/assets';
import { foldName } from '@/lib/utils/assistantExpenseQueries';
import { isCalendarDate } from '@/lib/utils/expenseProposal';

// The block's constants live in a light module the first load reads (as the trade card's do).
export { ASSET_PROPOSAL_LANGUAGE, ASSET_PROPOSALS_MAX_PER_MESSAGE } from '@/lib/utils/assetProposalBlock';

const mortgageSchema = z.object({
  name: z.string().trim().min(1).max(80),
  residualDebt: z.number().positive().max(1_000_000_000),
  ratePct: z.number().min(0).max(30).optional(),
});

export const assetProposalSchema = z
  .object({
    kind: z.enum(['cash', 'realestate', 'pensionFund', 'loan']),
    name: z.string().trim().min(1).max(80),
    // The balance, the estimated value, the statement's value or the residual debt, in euro.
    amount: z.number().min(-1_000_000_000).max(1_000_000_000),
    // A property.
    isPrimaryResidence: z.boolean().optional(),
    mortgage: mortgageSchema.optional(),
    // A loan.
    ratePct: z.number().min(0).max(30).optional(),
    financedPropertyId: z.string().min(1).optional(),
    // A pension fund.
    provider: z.string().trim().max(80).optional(),
    unlockDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isCalendarDate).optional(),
    // The family member: the owner of an account, a property or a personal loan, the holder of a pension fund.
    memberId: z.string().min(1).optional(),
    reason: z.string().min(1).max(240),
  })
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if ((p.kind === 'realestate' || p.kind === 'loan') && !(p.amount > 0)) issue('a property and a loan are above zero');
    if (p.kind === 'pensionFund' && p.amount < 0) issue('a pension fund is never negative');
    if (p.kind !== 'realestate' && (p.isPrimaryResidence !== undefined || p.mortgage)) issue('only a property has a main-home flag and a mortgage');
    if (p.kind !== 'loan' && (p.ratePct !== undefined || p.financedPropertyId)) issue('only a loan has a rate and a financed property');
    if (p.kind !== 'pensionFund' && (p.provider !== undefined || p.unlockDateIso)) issue('only a pension fund has a provider and an unlock date');
    if (p.kind === 'loan' && p.financedPropertyId && p.memberId) issue('a loan on a property follows its owner');
  });

export type AssetProposal = z.infer<typeof assetProposalSchema>;

export function parseAssetProposal(raw: string): AssetProposal | null {
  try {
    const parsed = assetProposalSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const ASSET_KIND_LABELS: Record<AssetProposal['kind'], string> = {
  cash: 'Conto',
  realestate: 'Immobile',
  pensionFund: 'Fondo pensione',
  loan: 'Prestito',
};

/** The word the amount goes by, the asset form's own. */
export const ASSET_AMOUNT_LABELS: Record<AssetProposal['kind'], string> = {
  cash: 'Saldo',
  realestate: 'Valore stimato',
  pensionFund: 'Valore attuale',
  loan: 'Debito residuo',
};

export interface AssetProposalRefs {
  /** Every asset of the account: the duplicate check and the properties a loan may finance. */
  assets: Asset[];
  members: FamilyMember[];
}

export const ASSET_PROBLEM = {
  duplicate: (label: string, name: string) => `Hai già un ${label.toLowerCase()} che si chiama «${name}»`,
  unknownProperty: 'Immobile non trovato',
  unknownMember: 'Componente della famiglia non trovato',
} as const;

export const ASSET_NOTE = {
  propertyExists: (name: string) => `«${name}» è già in Patrimonio: «Conferma» crea solo il mutuo collegato`,
} as const;

const base = (name: string, amount: number): Pick<AssetFormData, 'ticker' | 'name' | 'currency' | 'quantity' | 'currentPrice' | 'autoUpdatePrice'> => ({
  ticker: '',
  name,
  currency: 'EUR',
  quantity: amount,
  currentPrice: 1,
  autoUpdatePrice: false,
});

/**
 * A loan's document; `financedAssetId` undefined = a personal loan, the only one that names an owner.
 * Not Compravendita's `loanFormData` (lib/services/realEstateOperationService.ts), which builds a loan
 * from a plan step: two builders, two names (2026-12-01).
 */
export function assetProposalLoanFormData(
  name: string,
  residualDebt: number,
  ratePct: number | undefined,
  financedAssetId: string | undefined,
  ownerMemberId?: string
): AssetFormData {
  return {
    ...base(name, residualDebt),
    type: 'loan',
    // The class follows what it finances; a personal loan is negative liquidity.
    assetClass: financedAssetId ? 'realestate' : 'cash',
    isLiquid: !financedAssetId,
    stampDutyExempt: true,
    isPrimaryResidence: false,
    ...(ratePct !== undefined && ratePct > 0 ? { debtInterestRate: ratePct } : {}),
    ...(financedAssetId ? { financedAssetId } : {}),
    ...(!financedAssetId && ownerMemberId ? { ownerMemberId } : {}),
  };
}

export interface ResolvedAssetProposal {
  create: AssetFormData;
  /** The property is already there under this name with no loan on it: only the mortgage is created. */
  existingPropertyId: string | null;
  /** A property's mortgage, created after it and linked to its id. */
  mortgage: { name: string; residualDebt: number; ratePct?: number } | null;
  labels: { kind: string; amount: string; member: string | null; property: string | null };
  problems: string[];
  /** Said on the card without blocking. */
  notes: string[];
}

export function resolveAssetProposal(p: AssetProposal, refs: AssetProposalRefs): ResolvedAssetProposal {
  const problems: string[] = [];
  const notes: string[] = [];
  // A legacy document may have no name.
  const named = (type: Asset['type'], name: string) =>
    refs.assets.find((asset) => asset.type === type && foldName(asset.name ?? '') === foldName(name)) ?? null;

  // A property told with its mortgage, already there with no loan on it — this card created it and the mortgage
  // failed, before or after a reload — is completed, not refused.
  const twin = named(p.kind, p.name);
  const completes =
    p.kind === 'realestate' && p.mortgage !== undefined && twin !== null
    && !refs.assets.some((asset) => asset.type === 'loan' && asset.financedAssetId === twin.id);
  if (twin && completes) notes.push(ASSET_NOTE.propertyExists(twin.name));
  if (twin && !completes) problems.push(ASSET_PROBLEM.duplicate(ASSET_KIND_LABELS[p.kind], p.name));
  if (p.mortgage && named('loan', p.mortgage.name)) problems.push(ASSET_PROBLEM.duplicate(ASSET_KIND_LABELS.loan, p.mortgage.name));

  const said = p.memberId ? (refs.members.find((item) => item.id === p.memberId) ?? null) : null;
  if (p.memberId && !said) problems.push(ASSET_PROBLEM.unknownMember);
  // A pension fund in a household of one is that person's: unassigned, Previdenza counts it for nobody.
  const member = said ?? (p.kind === 'pensionFund' && !p.memberId && refs.members.length === 1 ? refs.members[0] : null);

  const property = p.financedPropertyId ? (refs.assets.find((asset) => asset.id === p.financedPropertyId && asset.type === 'realestate') ?? null) : null;
  if (p.financedPropertyId && !property) problems.push(ASSET_PROBLEM.unknownProperty);

  let create: AssetFormData;
  if (p.kind === 'loan') {
    create = assetProposalLoanFormData(p.name, p.amount, p.ratePct, property?.id, member?.id);
  } else if (p.kind === 'cash') {
    create = { ...base(p.name, p.amount), type: 'cash', assetClass: 'cash', isLiquid: true, stampDutyExempt: false, isPrimaryResidence: false, allocationRole: 'tradable', ...(member ? { ownerMemberId: member.id } : {}) };
  } else if (p.kind === 'realestate') {
    create = { ...base(p.name, p.amount), type: 'realestate', assetClass: 'realestate', isLiquid: false, stampDutyExempt: false, isPrimaryResidence: p.isPrimaryResidence ?? false, allocationRole: 'excluded', ...(member ? { ownerMemberId: member.id } : {}) };
  } else {
    const provider = p.provider?.trim();
    const details = provider || p.unlockDateIso || member
      ? { provider: provider ?? '', ...(p.unlockDateIso ? { unlockDate: p.unlockDateIso } : {}), ...(member ? { familyMemberId: member.id } : {}) }
      : undefined;
    create = { ...base(p.name, p.amount), type: 'pensionFund', assetClass: 'equity', isLiquid: false, stampDutyExempt: false, isPrimaryResidence: false, allocationRole: 'frozen', ...(details ? { pensionFundDetails: details } : {}) };
  }

  return {
    create,
    existingPropertyId: twin && completes ? twin.id : null,
    mortgage: p.mortgage ? { name: p.mortgage.name, residualDebt: p.mortgage.residualDebt, ...(p.mortgage.ratePct !== undefined ? { ratePct: p.mortgage.ratePct } : {}) } : null,
    labels: { kind: ASSET_KIND_LABELS[p.kind], amount: ASSET_AMOUNT_LABELS[p.kind], member: member?.name ?? null, property: property?.name ?? null },
    problems,
    notes,
  };
}
