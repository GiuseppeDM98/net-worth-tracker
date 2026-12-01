/**
 * The ```asset-proposal protocol's pure layer: the schema of an account, a property, a pension fund
 * or a loan told to the Assistente, and the asset document each becomes — the asset form's own
 * payload for that type (AssetDialog's `buildAssetFormDataFromValues` and its create-time
 * suggestions of role and liquidity).
 *
 * Each block seen red with its mutation (2026-12-01; the completion seen red again the same day,
 * at the spec's retirement): the schema accepting any field on any kind; a property written `tradable`, or an
 * `allocationRole` on a loan; the mortgage's document without `financedAssetId`; the duplicate check
 * by exact name; the property completed whatever loans already finance it; the only member taken
 * whatever the household's size.
 *
 * Every figure and name is invented.
 */
import { describe, expect, it } from 'vitest';
import {
  ASSET_NOTE,
  ASSET_PROBLEM,
  assetProposalLoanFormData,
  parseAssetProposal,
  resolveAssetProposal,
  type AssetProposal,
  type AssetProposalRefs,
} from '@/lib/utils/assetProposal';
import type { Asset, FamilyMember } from '@/types/assets';

function asset(id: string, name: string | undefined, overrides: Partial<Asset> = {}): Asset {
  return { id, userId: 'u1', name, ticker: '', type: 'cash', assetClass: 'cash', quantity: 1000, currentPrice: 1, currency: 'EUR', ...overrides } as Asset;
}

const CONTO_ALFA = asset('c-alfa', 'Conto Alfa');
const CASA_BETA = asset('r-beta', 'Casa Beta', { type: 'realestate', assetClass: 'realestate', quantity: 200000 });
const PERSONA_A: FamilyMember = { id: 'm-a', name: 'Persona A' };
const PERSONA_B: FamilyMember = { id: 'm-b', name: 'Persona B' };

const refs = (overrides: Partial<AssetProposalRefs> = {}): AssetProposalRefs => ({ assets: [CONTO_ALFA, CASA_BETA], members: [PERSONA_A, PERSONA_B], ...overrides });
const parse = (value: Record<string, unknown>) => parseAssetProposal(JSON.stringify({ reason: 'Aggiungo', ...value }));
const proposal = (value: Record<string, unknown>): AssetProposal => {
  const parsed = parse(value);
  if (!parsed) throw new Error(`does not parse: ${JSON.stringify(value)}`);
  return parsed;
};

describe('assetProposalSchema — each kind with its own fields', () => {
  it('parses each kind with its own fields', () => {
    expect(parse({ kind: 'cash', name: 'Conto Gamma', amount: 2500 })).not.toBeNull();
    expect(parse({ kind: 'realestate', name: 'Casa Delta', amount: 200000, isPrimaryResidence: true, mortgage: { name: 'Mutuo Casa Delta', residualDebt: 120000, ratePct: 3 } })).not.toBeNull();
    expect(parse({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 5000, provider: 'Fondo Uno', unlockDateIso: '2050-01-31', memberId: 'm-a' })).not.toBeNull();
    expect(parse({ kind: 'loan', name: 'Prestito Auto', amount: 10000, ratePct: 5, financedPropertyId: 'r-beta' })).not.toBeNull();
  });

  it('refuses a field of another kind', () => {
    expect(parse({ kind: 'cash', name: 'Conto Gamma', amount: 2500, ratePct: 2 })).toBeNull();
    expect(parse({ kind: 'loan', name: 'Prestito', amount: 10000, mortgage: { name: 'Mutuo', residualDebt: 5000 } })).toBeNull();
    expect(parse({ kind: 'cash', name: 'Conto Gamma', amount: 2500, isPrimaryResidence: false })).toBeNull();
    expect(parse({ kind: 'realestate', name: 'Casa Delta', amount: 200000, provider: 'Fondo Uno' })).toBeNull();
  });

  it('refuses a property or a loan at zero, a negative pension fund and an unlock date of 30 February', () => {
    expect(parse({ kind: 'realestate', name: 'Casa Delta', amount: 0 })).toBeNull();
    expect(parse({ kind: 'loan', name: 'Prestito', amount: 0 })).toBeNull();
    expect(parse({ kind: 'pensionFund', name: 'Fondo Alfa', amount: -50 })).toBeNull();
    expect(parse({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 50, unlockDateIso: '2050-02-30' })).toBeNull();
  });

  it('accepts a negative balance on an account and a pension fund at 0', () => {
    expect(parse({ kind: 'cash', name: 'Carta Alfa', amount: -300 })?.amount).toBe(-300);
    expect(parse({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 0 })?.amount).toBe(0);
  });
});

describe('resolveAssetProposal — the four documents are the asset form\'s', () => {
  const common = { ticker: '', currency: 'EUR', currentPrice: 1, autoUpdatePrice: false };

  it('an account: cash, liquid, tradable', () => {
    expect(resolveAssetProposal(proposal({ kind: 'cash', name: 'Conto Gamma', amount: 2500 }), refs()).create).toEqual({
      ...common, name: 'Conto Gamma', quantity: 2500, type: 'cash', assetClass: 'cash', isLiquid: true, stampDutyExempt: false, isPrimaryResidence: false, allocationRole: 'tradable',
    });
  });

  it('a property: real estate, illiquid, excluded from the allocation', () => {
    expect(resolveAssetProposal(proposal({ kind: 'realestate', name: 'Casa Delta', amount: 200000, isPrimaryResidence: true }), refs()).create).toEqual({
      ...common, name: 'Casa Delta', quantity: 200000, type: 'realestate', assetClass: 'realestate', isLiquid: false, stampDutyExempt: false, isPrimaryResidence: true, allocationRole: 'excluded',
    });
  });

  it('a pension fund: equity, illiquid, frozen', () => {
    expect(resolveAssetProposal(proposal({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 5000 }), refs()).create).toEqual({
      ...common, name: 'Fondo Alfa', quantity: 5000, type: 'pensionFund', assetClass: 'equity', isLiquid: false, stampDutyExempt: false, isPrimaryResidence: false, allocationRole: 'frozen',
    });
  });

  it('a loan with a property: real estate, illiquid, exempt, no role', () => {
    const create = resolveAssetProposal(proposal({ kind: 'loan', name: 'Mutuo Uno', amount: 100000, ratePct: 3.5, financedPropertyId: 'r-beta' }), refs()).create;
    expect(create).toEqual({
      ...common, name: 'Mutuo Uno', quantity: 100000, type: 'loan', assetClass: 'realestate', isLiquid: false, stampDutyExempt: true, isPrimaryResidence: false, debtInterestRate: 3.5, financedAssetId: 'r-beta',
    });
    expect('allocationRole' in create).toBe(false);
  });

  it('a personal loan: cash, liquid; a rate of 0 is not written', () => {
    expect(resolveAssetProposal(proposal({ kind: 'loan', name: 'Prestito Auto', amount: 10000, ratePct: 0 }), refs()).create).toEqual({
      ...common, name: 'Prestito Auto', quantity: 10000, type: 'loan', assetClass: 'cash', isLiquid: true, stampDutyExempt: true, isPrimaryResidence: false,
    });
  });
});

describe('resolveAssetProposal — a property told with its mortgage', () => {
  it('keeps the mortgage apart, and its document links it and names no owner', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'realestate', name: 'Casa Delta', amount: 200000, memberId: 'm-a', mortgage: { name: 'Mutuo Casa Delta', residualDebt: 120000, ratePct: 3 } }), refs());
    expect(resolved.mortgage).toEqual({ name: 'Mutuo Casa Delta', residualDebt: 120000, ratePct: 3 });
    expect(resolved.create.type).toBe('realestate');
    const loan = assetProposalLoanFormData('Mutuo Casa Delta', 120000, 3, 'new-id', 'm-a');
    expect(loan.financedAssetId).toBe('new-id');
    expect(loan.assetClass).toBe('realestate');
    expect('ownerMemberId' in loan).toBe(false);
  });
});

describe('resolveAssetProposal — a name already used', () => {
  it('refuses the same name on the same type, folded', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'cash', name: 'conto alfa', amount: 100 }), refs());
    expect(resolved.problems).toEqual([ASSET_PROBLEM.duplicate('Conto', 'conto alfa')]);
  });

  it('accepts the same name on another type', () => {
    expect(resolveAssetProposal(proposal({ kind: 'pensionFund', name: 'Conto Alfa', amount: 100 }), refs()).problems).toEqual([]);
  });

  it('does not throw on an asset with no name', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'cash', name: 'Conto Gamma', amount: 100 }), refs({ assets: [asset('c-x', undefined)] }));
    expect(resolved.problems).toEqual([]);
  });

  it('names an unknown property and an unknown member', () => {
    expect(resolveAssetProposal(proposal({ kind: 'loan', name: 'Mutuo', amount: 1000, financedPropertyId: 'r-nope' }), refs()).problems).toEqual([ASSET_PROBLEM.unknownProperty]);
    // An account's id is not a property.
    expect(resolveAssetProposal(proposal({ kind: 'loan', name: 'Mutuo', amount: 1000, financedPropertyId: 'c-alfa' }), refs()).problems).toEqual([ASSET_PROBLEM.unknownProperty]);
    expect(resolveAssetProposal(proposal({ kind: 'cash', name: 'Conto Gamma', amount: 100, memberId: 'm-nope' }), refs()).problems).toEqual([ASSET_PROBLEM.unknownMember]);
  });
});

describe('resolveAssetProposal — the property found already there', () => {
  const withMortgage = proposal({ kind: 'realestate', name: 'Casa Beta', amount: 200000, mortgage: { name: 'Mutuo Casa Beta', residualDebt: 120000 } });

  it('completes it when no loan finances it: only the mortgage, with a note', () => {
    const resolved = resolveAssetProposal(withMortgage, refs());
    expect(resolved.existingPropertyId).toBe('r-beta');
    expect(resolved.notes).toEqual([ASSET_NOTE.propertyExists('Casa Beta')]);
    expect(resolved.problems).toEqual([]);
  });

  it('refuses it when a loan already finances it', () => {
    const loan = asset('l-x', 'Mutuo Vecchio', { type: 'loan', assetClass: 'realestate', financedAssetId: 'r-beta' });
    const resolved = resolveAssetProposal(withMortgage, refs({ assets: [CONTO_ALFA, CASA_BETA, loan] }));
    expect(resolved.existingPropertyId).toBeNull();
    expect(resolved.problems).toEqual([ASSET_PROBLEM.duplicate('Immobile', 'Casa Beta')]);
  });

  it('refuses the same property told without a mortgage', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'realestate', name: 'Casa Beta', amount: 200000 }), refs());
    expect(resolved.existingPropertyId).toBeNull();
    expect(resolved.problems).toEqual([ASSET_PROBLEM.duplicate('Immobile', 'Casa Beta')]);
  });
});

describe('resolveAssetProposal — the family member', () => {
  it('a member on a personal loan is its owner', () => {
    expect(resolveAssetProposal(proposal({ kind: 'loan', name: 'Prestito Auto', amount: 10000, memberId: 'm-b' }), refs()).create.ownerMemberId).toBe('m-b');
  });

  it('a member on a loan that finances a property does not parse', () => {
    expect(parse({ kind: 'loan', name: 'Mutuo', amount: 1000, financedPropertyId: 'r-beta', memberId: 'm-a' })).toBeNull();
  });

  it('a pension fund in a household of one is that member\'s, said or not', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 5000 }), refs({ members: [PERSONA_A] }));
    expect(resolved.create.pensionFundDetails).toEqual({ provider: '', familyMemberId: 'm-a' });
    expect(resolved.labels.member).toBe('Persona A');
  });

  it('a pension fund in a household of two, none said, names nobody', () => {
    const resolved = resolveAssetProposal(proposal({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 5000 }), refs());
    expect(resolved.create.pensionFundDetails?.familyMemberId).toBeUndefined();
  });
});
