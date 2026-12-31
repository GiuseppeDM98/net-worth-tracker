/**
 * Tests for lib/utils/settingsNarrative.ts — the reading line of every Impostazioni tile.
 * The page has no verdict (it is a form), but every tile states its group's current state in
 * ONE rule-generated sentence; each phrasing is pinned here. Pure; chartService's Firebase
 * chain is mocked exactly like __tests__/budgetNarrative.test.ts does. Expectations are
 * written the way the screen prints them (nbsp flattened, four-digit amounts ungrouped).
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(),
}));

import { narrativeToText, type Narrative } from '@/lib/utils/narrative';
import {
  describeAllocationTotal,
  describeAssistantPreferences,
  describeAutoCalc,
  describeBtpItalia,
  describeCashflowSettings,
  describeClassTargets,
  describeColorTheme,
  describeCosts,
  describeDefaultAccounts,
  describeDividendCategory,
  describeExpenseCategories,
  describeEmails,
  describeFamily,
  describeFireToggles,
  buildIdealAllocationInput,
  describeIdealAllocation,
  describeIdealComposition,
  describeImport,
  describePerformanceBase,
  describePlanParameters,
  describeSharing,
  describeTargetProblem,
  describeThemeMode,
  describeTransferFeeCategory,
  describeRealEstateCategoriesSetting,
  describeSpendingRolesSetting,
  describeUnsavedChanges,
  summarizeExpenseCategories,
  describeLeverageRowLabel,
  IDEAL_CLASS_ROW_LABEL,
  IDEAL_PRIORITY_PREFIX,
} from '@/lib/utils/settingsNarrative';

const plain = (n: Narrative | null) => (n ? narrativeToText(n).replace(/ /g, ' ') : null);

// ─── Preferenze ───────────────────────────────────────────────────────────────

describe('describeUnsavedChanges', () => {
  it('says nothing when every tab is saved', () => {
    expect(describeUnsavedChanges([])).toBeNull();
  });

  it('names the one tab with pending edits', () => {
    expect(describeUnsavedChanges(['Allocazione'])).toBe('Modifiche non salvate in Allocazione');
  });

  it('joins several tabs the Italian way, in the order it is handed', () => {
    expect(describeUnsavedChanges(['Allocazione', 'Preferenze', 'Dividendi'])).toBe(
      'Modifiche non salvate in Allocazione, Preferenze e Dividendi'
    );
  });
});

describe('describePerformanceBase', () => {
  it('reads the managed base with a start month', () => {
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: false,
          includesExcludedAssets: false,
          pensionReturnStartMonth: '2025-11',
        })
      )
    ).toBe(
      'Base gestita: fondi pensione e asset esclusi restano fuori; il rendimento del fondo si misura da novembre 2025.'
    );
  });

  it('adds the liquidity clause when the cash accounts are out of the base', () => {
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: false,
          includesExcludedAssets: false,
          excludesCash: true,
          pensionReturnStartMonth: '2025-11',
        })
      )
    ).toBe(
      'Base gestita: fondi pensione e asset esclusi restano fuori; la liquidità resta fuori e gli acquisti pagati dai conti sono flussi misurati, non rendimento; il rendimento del fondo si misura da novembre 2025.'
    );
  });

  it('reads the first-contribution fallback when no month is set', () => {
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: false,
          includesExcludedAssets: false,
          pensionReturnStartMonth: '',
        })
      )
    ).toBe(
      'Base gestita: fondi pensione e asset esclusi restano fuori; il rendimento del fondo si misura dal primo versamento registrato.'
    );
  });

  it('names the widened base per toggle', () => {
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: true,
          includesExcludedAssets: false,
          pensionReturnStartMonth: '',
        })
      )
    ).toContain('Base allargata ai fondi pensione dal mese tracciato (i versamenti sono flussi, non rendimento)');
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: false,
          includesExcludedAssets: true,
          pensionReturnStartMonth: '',
        })
      )
    ).toContain('Base allargata agli asset esclusi');
    expect(
      plain(
        describePerformanceBase({
          includesPensionFunds: true,
          includesExcludedAssets: true,
          pensionReturnStartMonth: '',
        })
      )
    ).toContain('Base completa');
  });
});

describe('describeCosts', () => {
  it('reads the active duty with the checking subcategory threshold', () => {
    expect(
      plain(
        describeCosts({ stampDutyEnabled: true, stampDutyRate: 0.2, checkingAccountSubCategory: 'Conto Corrente' })
      )
    ).toBe(
      "Bollo allo 0,2% attivo: entra nel costo annuo del portafoglio; per i conti in Conto Corrente è fisso, 34,20 € l'anno solo oltre 5000 €."
    );
  });

  it('says the threshold does not apply without a subcategory', () => {
    expect(
      plain(describeCosts({ stampDutyEnabled: true, stampDutyRate: 0.2, checkingAccountSubCategory: '__none__' }))
    ).toBe(
      'Bollo allo 0,2% attivo: entra nel costo annuo del portafoglio; senza la sottocategoria dei conti correnti, la soglia dei 5000 € e il bollo fisso non si applicano.'
    );
  });

  it('reads the disabled state plainly', () => {
    expect(
      plain(describeCosts({ stampDutyEnabled: false, stampDutyRate: 0.2, checkingAccountSubCategory: '__none__' }))
    ).toBe('Imposta di bollo spenta: non entra nel costo annuo del portafoglio.');
  });
});

describe('describeFireToggles', () => {
  it('reads house out, goals on with manual targets', () => {
    expect(
      plain(
        describeFireToggles({
          includePrimaryResidenceInFIRE: false,
          goalBasedInvestingEnabled: true,
          goalDrivenAllocationEnabled: false,
        })
      )
    ).toBe('La casa resta fuori dal patrimonio FIRE; obiettivi attivi, con target di allocazione manuali.');
  });

  it('reads house in and goal-derived targets', () => {
    expect(
      plain(
        describeFireToggles({
          includePrimaryResidenceInFIRE: true,
          goalBasedInvestingEnabled: true,
          goalDrivenAllocationEnabled: true,
        })
      )
    ).toBe('La casa è dentro il patrimonio FIRE; obiettivi attivi e target di allocazione derivati dagli obiettivi.');
  });

  it('reads goals off', () => {
    expect(
      plain(
        describeFireToggles({
          includePrimaryResidenceInFIRE: false,
          goalBasedInvestingEnabled: false,
          goalDrivenAllocationEnabled: false,
        })
      )
    ).toBe('La casa resta fuori dal patrimonio FIRE; obiettivi di investimento spenti.');
  });
});

describe('describePlanParameters', () => {
  it('reads the full plan with the lock clause', () => {
    expect(
      plain(
        describePlanParameters({
          withdrawalRate: 3.5,
          plannedAnnualExpenses: 24000,
          pensionInpsRetirementAge: 67,
          pensionRitaLongUnemployment: false,
          respectPensionLockInFire: true,
        })
      )
    ).toBe(
      "SWR al 3,5% e spese per 24.000 € l'anno; pensione INPS a 67 anni, RITA a 62 anni; il fondo pensione vincolato resta fuori dal FIRE fino allo sblocco."
    );
  });

  it('applies the long-unemployment RITA rule and drops the lock clause when off', () => {
    expect(
      plain(
        describePlanParameters({
          withdrawalRate: 4,
          plannedAnnualExpenses: undefined,
          pensionInpsRetirementAge: 67,
          pensionRitaLongUnemployment: true,
          respectPensionLockInFire: false,
        })
      )
    ).toBe('SWR al 4%; pensione INPS a 67 anni, RITA a 57 anni.');
  });

  it('marks the applicative INPS default as such', () => {
    expect(
      plain(
        describePlanParameters({
          withdrawalRate: undefined,
          plannedAnnualExpenses: 24000,
          pensionInpsRetirementAge: undefined,
          pensionRitaLongUnemployment: false,
          respectPensionLockInFire: false,
        })
      )
    ).toBe("Spese per 24.000 € l'anno; pensione INPS a 67 anni (predefinita), RITA a 62 anni.");
  });

  it('states the empty state and where the parameters live', () => {
    expect(
      plain(
        describePlanParameters({
          withdrawalRate: undefined,
          plannedAnnualExpenses: undefined,
          pensionInpsRetirementAge: undefined,
          pensionRitaLongUnemployment: false,
          respectPensionLockInFire: false,
        })
      )
    ).toBe('Nessun parametro salvato: SWR e spese si impostano da FIRE › Calcolatore, età INPS e RITA da Coast FIRE.');
  });
});

describe('describeAssistantPreferences', () => {
  it('reads the three preferences', () => {
    expect(
      plain(describeAssistantPreferences({ responseStyle: 'balanced', memoryEnabled: true, macroContextEnabled: false }))
    ).toBe('Risposte bilanciate, apprendimento attivo, ricerca web spenta.');
  });

  it('maps the other styles and drops missing clauses', () => {
    expect(plain(describeAssistantPreferences({ responseStyle: 'deep', memoryEnabled: undefined, macroContextEnabled: true }))).toBe(
      'Risposte approfondite, ricerca web attiva.'
    );
    expect(plain(describeAssistantPreferences({ responseStyle: 'concise', memoryEnabled: false, macroContextEnabled: undefined }))).toBe(
      'Risposte concise, apprendimento spento.'
    );
  });

  it('states the never-synced state', () => {
    expect(plain(describeAssistantPreferences({}))).toBe(
      "Preferenze non ancora sincronizzate: si leggono e modificano dall'Assistente, nel menu «⋯» → Preferenze."
    );
  });
});

describe('describeCashflowSettings', () => {
  const SPLIT_OFF = { expenseSplitEnabled: false, familyMemberCount: 0 };

  it('names up to two labor categories, the history floor and cost centers', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: ['Stipendio', 'Freelance'],
          historyStartYear: 2023,
          costCentersEnabled: true,
          ...SPLIT_OFF,
        })
      )
    ).toBe(
      'Stipendio e Freelance contano come reddito da lavoro; lo storico parte dal 2023; Centri di Costo attivi; Divisione spenta.'
    );
  });

  it('counts the overflow past two names and reads the off state', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: ['Stipendio', 'Freelance', 'Bonus'],
          historyStartYear: 2025,
          costCentersEnabled: false,
          ...SPLIT_OFF,
        })
      )
    ).toBe(
      'Stipendio, Freelance e 1 altra contano come reddito da lavoro; lo storico parte dal 2025; Centri di Costo spenti; Divisione spenta.'
    );
  });

  it('reads the empty labor selection', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: [],
          historyStartYear: 2025,
          costCentersEnabled: false,
          ...SPLIT_OFF,
        })
      )
    ).toBe(
      'Nessuna categoria conta come reddito da lavoro; lo storico parte dal 2025; Centri di Costo spenti; Divisione spenta.'
    );
  });

  it('does not read a failed category fetch as «no labor category»', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: [],
          historyStartYear: 2025,
          costCentersEnabled: false,
          categoriesUnread: true,
          ...SPLIT_OFF,
        })
      )
    ).toBe(
      'Le categorie non sono state lette: il reddito da lavoro scelto non si può mostrare; lo storico parte dal 2025; Centri di Costo spenti; Divisione spenta.'
    );
  });

  it('states what the Divisione does once two people exist', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: ['Stipendio'],
          historyStartYear: 2025,
          costCentersEnabled: false,
          expenseSplitEnabled: true,
          familyMemberCount: 2,
        })
      )
    ).toBe(
      'Stipendio conta come reddito da lavoro; lo storico parte dal 2025; Centri di Costo spenti; ogni voce si può marcare come personale e la Divisione ripartisce le comuni fra 2 persone.'
    );
  });

  // The toggle can be on with the household half-configured, and the reading has to say which
  // input is missing instead of promising a division that cannot happen.
  it('names the missing input when the split is on without two people', () => {
    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: ['Stipendio'],
          historyStartYear: 2025,
          costCentersEnabled: false,
          expenseSplitEnabled: true,
          familyMemberCount: 1,
        })
      )
    ).toContain('Divisione attiva, ma in Famiglia c\'è una persona sola: servono almeno due.');

    expect(
      plain(
        describeCashflowSettings({
          laborCategoryNames: ['Stipendio'],
          historyStartYear: 2025,
          costCentersEnabled: false,
          expenseSplitEnabled: true,
          familyMemberCount: 0,
        })
      )
    ).toContain('Divisione attiva, ma senza nessuno in Famiglia non riparte nulla.');
  });
});

describe('describeFamily', () => {
  it('reads each member with their RAL', () => {
    expect(
      plain(
        describeFamily({
          members: [
            { name: 'Mario', grossAnnualIncome: 35000 },
            { name: 'Anna', grossAnnualIncome: 28000 },
          ],
        })
      )
    ).toBe('Il beneficio fiscale di Previdenza si calcola per persona: Mario (RAL 35.000 €) e Anna (RAL 28.000 €).');
  });

  it('says when a member has no RAL', () => {
    expect(plain(describeFamily({ members: [{ name: 'Anna' }] }))).toBe(
      'Il beneficio fiscale di Previdenza si calcola per persona: Anna (senza RAL).'
    );
  });

  it('states the empty state and its consequence', () => {
    expect(plain(describeFamily({ members: [] }))).toBe(
      'Nessun membro: i fondi pensione restano in Previdenza senza il calcolo del beneficio fiscale.'
    );
  });
});

describe('describeEmails', () => {
  it('lists the active reports and the recipients', () => {
    expect(
      plain(
        describeEmails({
          monthly: true,
          yearly: true,
          spendingReview: false,
          recipientCount: 2,
        })
      )
    ).toBe('Report mensile e annuale attivi, verso 2 destinatari.');
  });

  it('uses the singular for one report and one recipient', () => {
    expect(
      plain(
        describeEmails({
          monthly: true,
          yearly: false,
          spendingReview: false,
          recipientCount: 1,
        })
      )
    ).toBe('Report mensile attivo, verso 1 destinatario.');
  });

  it('flags active reports with no recipients', () => {
    expect(
      plain(
        describeEmails({
          monthly: true,
          yearly: false,
          spendingReview: false,
          recipientCount: 0,
        })
      )
    ).toBe('Report mensile attivo, ma senza destinatari: aggiungi un indirizzo o non parte nulla.');
  });

  // The spending review (2026-11-29): both cases seen red with its `active.push` removed.
  it('names the spending review after the two reports', () => {
    expect(plain(describeEmails({ monthly: true, yearly: true, spendingReview: true, recipientCount: 2 }))).toBe(
      'Report mensile, annuale e revisione delle spese attivi, verso 2 destinatari.',
    );
  });

  it('the spending review alone, with no recipient', () => {
    expect(plain(describeEmails({ monthly: false, yearly: false, spendingReview: true, recipientCount: 0 }))).toBe(
      'Report revisione delle spese attivo, ma senza destinatari: aggiungi un indirizzo o non parte nulla.',
    );
  });

  it('states the all-off state', () => {
    expect(
      plain(
        describeEmails({
          monthly: false,
          yearly: false,
          spendingReview: false,
          recipientCount: 2,
        })
      )
    ).toBe('Nessun report attivo: nessuna email in partenza.');
  });
});

// ─── Allocazione ──────────────────────────────────────────────────────────────

describe('describeAllocationTotal', () => {
  it('reads a leveraged plan', () => {
    expect(
      plain(
        describeAllocationTotal({
          total: 102.5,
          isValid: true,
          leverageRatio: 1.025,
          hasLeverage: true,
          cashUseFixedAmount: false,
          cashFixedAmount: 0,
        })
      )
    ).toBe('Il piano impegna il 102,5% del capitale investito: leva target 1,03×.');
  });

  it('reads an unleveraged plan', () => {
    expect(
      plain(
        describeAllocationTotal({
          total: 100,
          isValid: true,
          leverageRatio: 1,
          hasLeverage: false,
          cashUseFixedAmount: false,
          cashFixedAmount: 0,
        })
      )
    ).toBe('Il piano impegna il 100% del capitale investito, senza leva.');
  });

  it('reads an under-allocated plan as blocking', () => {
    expect(
      plain(
        describeAllocationTotal({
          total: 92.5,
          isValid: false,
          leverageRatio: 0.925,
          hasLeverage: false,
          cashUseFixedAmount: false,
          cashFixedAmount: 0,
        })
      )
    ).toBe('Il piano impegna il 92,5% del capitale investito: mancano 7,5 punti al 100% e il salvataggio è bloccato.');
  });

  it('names the fixed cash outside the percentage budget', () => {
    expect(
      plain(
        describeAllocationTotal({
          total: 100,
          isValid: true,
          leverageRatio: 1,
          hasLeverage: false,
          cashUseFixedAmount: true,
          cashFixedAmount: 10000,
        })
      )
    ).toBe(
      'Il piano impegna il 100% del capitale investito, senza leva; la liquidità fissa (10.000 €) resta fuori dal budget percentuale.'
    );
  });
});

describe('describeAutoCalc', () => {
  it('reads the enabled formula with the funded classes', () => {
    expect(
      plain(
        describeAutoCalc({
          enabled: true,
          userAge: 34,
          riskFreeRate: 3.5,
          equityPct: 46,
          bondsPct: 26.5,
          otherTotal: 27.5,
        })
      )
    ).toBe(
      'Formula su 34 anni e 3,5%: 46% alle Azioni e 26,5% alle Obbligazioni; le altre classi (27,5%) scalano dalle Azioni.'
    );
  });

  it('drops the funding clause when no other class has a target', () => {
    expect(
      plain(
        describeAutoCalc({ enabled: true, userAge: 34, riskFreeRate: 3.5, equityPct: 73.5, bondsPct: 26.5, otherTotal: 0 })
      )
    ).toBe('Formula su 34 anni e 3,5%: 73,5% alle Azioni e 26,5% alle Obbligazioni.');
  });

  it('reads the off state with what the formula would do', () => {
    expect(
      plain(
        describeAutoCalc({ enabled: false, userAge: 34, riskFreeRate: 3.5, equityPct: 46, bondsPct: 26.5, otherTotal: 27.5 })
      )
    ).toBe('Spento: i target sono manuali; con la formula su 34 anni e 3,5% le Azioni andrebbero al 46%.');
  });

  it('names both missing inputs, which live in the same tile', () => {
    expect(plain(describeAutoCalc({ enabled: false }))).toBe(
      "Spento: i target sono manuali; per usare la formula manca l'età e il risk-free rate, qui sotto."
    );
  });

  it('names only the missing input', () => {
    expect(plain(describeAutoCalc({ enabled: false, userAge: 34 }))).toBe(
      'Spento: i target sono manuali; per usare la formula manca il risk-free rate, qui sotto.'
    );
    expect(plain(describeAutoCalc({ enabled: false, riskFreeRate: 3.5 }))).toBe(
      "Spento: i target sono manuali; per usare la formula manca l'età, qui sotto."
    );
  });

  it('does not call a switched-on formula «spento» when an input was cleared', () => {
    expect(plain(describeAutoCalc({ enabled: true, userAge: 34 }))).toBe(
      "Attivo, ma manca il risk-free rate, qui sotto: finché non c'è, i target restano quelli scritti a mano."
    );
  });
});

describe('describeClassTargets', () => {
  it('counts the classes and reads leverage as legitimate', () => {
    expect(plain(describeClassTargets({ classCount: 8, withSubcategories: 1, problem: null }))).toBe(
      '8 classi, 1 con sottocategorie; un totale sopra il 100% è la leva target.'
    );
  });

  it('replaces the inventory with the one problem blocking the save', () => {
    expect(
      plain(
        describeClassTargets({
          classCount: 8,
          withSubcategories: 1,
          problem: { kind: 'sub-total', assetClass: 'equity', total: 95 },
        })
      )
    ).toBe('Le sottocategorie di Azioni sommano 95% invece del 100%. «Salva» ti porta lì e non scrive nulla finché non è corretto.');
  });
});

describe('describeTargetProblem', () => {
  // 2026-11-23. Red with the case out of the switch.
  it('says what a «Ticker o ISIN» may hold', () => {
    expect(plain(describeTargetProblem({ kind: 'instrument-invalid', assetClass: 'equity', subIndex: 0 }))).toBe(
      'Ticker o ISIN non valido: lettere, cifre e . - = ^, al massimo 20 caratteri.'
    );
  });

  // 2026-12-07. Red with the case out of the switch.
  it('says which target is negative', () => {
    expect(plain(describeTargetProblem({ kind: 'negative-target', assetClass: 'bonds' }))).toBe('Il target di Obbligazioni è negativo: un target parte da zero.');
    expect(plain(describeTargetProblem({ kind: 'negative-target', assetClass: 'equity', subIndex: 1 }))).toBe('Una sottocategoria di Azioni ha un target negativo: un target parte da zero.');
    expect(plain(describeTargetProblem({ kind: 'negative-target', assetClass: 'cash', fixedAmount: true }))).toBe("L'importo fisso della Liquidità è negativo: parte da zero.");
  });

  // 2026-12-07. Red with the case out of the switch.
  it('names the row that already holds a duplicated «Ticker o ISIN»', () => {
    const where = { kind: 'instrument-duplicate' as const, assetClass: 'equity' as const, subIndex: 0, assetIndex: 1, code: 'IE00TEST0017' };
    expect(plain(describeTargetProblem({ ...where, first: { assetClass: 'equity', subName: 'Fattoriali', assetName: 'Value' } }))).toBe(
      'IE00TEST0017 è già su «Value» (Azioni › Fattoriali): un codice sta su una sola riga dei target.'
    );
    expect(plain(describeTargetProblem({ ...where, first: { assetClass: 'commodity', subName: 'Oro' } }))).toBe(
      'IE00TEST0017 è già su «Oro» (Materie Prime): un codice sta su una sola riga dei target.'
    );
    expect(plain(describeTargetProblem({ ...where, first: { assetClass: 'bonds' } }))).toBe(
      'IE00TEST0017 è già su Obbligazioni: un codice sta su una sola riga dei target.'
    );
  });

  it('reads a total below 100 with the missing points', () => {
    expect(plain(describeTargetProblem({ kind: 'total-below-100', total: 90 }))).toBe(
      'Le classi sommano 90%: mancano 10 punti al 100%.'
    );
  });

  it('names the class of a duplicated subcategory', () => {
    expect(
      plain(describeTargetProblem({ kind: 'sub-name-duplicate', assetClass: 'bonds', subIndex: 1, name: 'Governativi' }))
    ).toBe('Due sottocategorie di Obbligazioni si chiamano «Governativi»: i nomi devono essere diversi.');
  });

  it('speaks Italian for every specific-asset rule the service used to print in English', () => {
    const where = { assetClass: 'equity' as const, subIndex: 0, subName: 'ETF' };
    expect(plain(describeTargetProblem({ kind: 'specific-empty', ...where }))).toBe(
      '«ETF» (Azioni) traccia asset specifici ma non ne ha nessuno: aggiungine uno o spegni il tracciamento.'
    );
    expect(plain(describeTargetProblem({ kind: 'specific-name-missing', ...where, assetIndex: 1 }))).toBe(
      'Un asset specifico di «ETF» (Azioni) non ha nome.'
    );
    expect(plain(describeTargetProblem({ kind: 'specific-out-of-range', ...where, assetIndex: 0 }))).toBe(
      "Un asset specifico di «ETF» (Azioni) è fuori dall'intervallo 0–100%."
    );
    expect(plain(describeTargetProblem({ kind: 'specific-name-duplicate', ...where, assetIndex: 1, name: 'VWCE' }))).toBe(
      'Due asset specifici di «ETF» (Azioni) si chiamano «VWCE».'
    );
    expect(plain(describeTargetProblem({ kind: 'specific-total', ...where, total: 99.5 }))).toBe(
      'Gli asset specifici di «ETF» (Azioni) sommano 99,5% invece del 100%.'
    );
  });
});

describe('describeIdealAllocation', () => {
  it('states the off state without touching the PAC', () => {
    expect(
      plain(
        describeIdealAllocation({
          enabled: false,
          classPriority: 'essential',
          leveragePriority: 'high',
          targetLeverageRatio: 1,
          factorObjectives: [],
        })
      )
    ).toBe('Spenta: nel portafoglio modello e nel PAC i pesi si inseriscono solo a mano.');
  });

  it('names the only active objective when just the classes are on', () => {
    expect(
      plain(
        describeIdealAllocation({
          enabled: true,
          classPriority: 'essential',
          leveragePriority: 'off',
          targetLeverageRatio: 1,
          factorObjectives: [],
        })
      )
    ).toBe('Il portafoglio modello e il PAC possono proporre i pesi da 1 criterio: classi (priorità essenziale).');
  });

  it('lists the three objectives with their priorities', () => {
    expect(
      plain(
        describeIdealAllocation({
          enabled: true,
          classPriority: 'essential',
          leveragePriority: 'high',
          targetLeverageRatio: 1.23,
          factorObjectives: [{ classLabel: 'Azioni (Equity)', priority: 'high' }],
        })
      )
    ).toBe(
      'Il portafoglio modello e il PAC possono proporre i pesi da 3 criteri: classi (priorità essenziale), leva 1,23× (priorità alta), secondo livello di Azioni (Equity) (priorità alta).'
    );
  });
});

describe('buildIdealAllocationInput', () => {
  const saved = {
    enabled: true,
    classPriority: 'essential' as const,
    leveragePriority: 'high' as const,
    factorObjectives: [{ assetClass: 'equity' as const, priority: 'high' as const }],
    instrumentLimits: [],
    groupLimits: [],
  };

  it('labels the classes in Italian and carries the leverage the targets imply', () => {
    const input = buildIdealAllocationInput(saved, 1.3);

    expect(input.factorObjectives).toEqual([{ classLabel: 'Azioni', priority: 'high' }]);
    expect(input.targetLeverageRatio).toBe(1.3);
  });
});

describe('describeIdealComposition', () => {
  it('reads the objectives as the portfolio they describe, not as what the PAC can do', () => {
    expect(
      plain(
        describeIdealComposition({
          enabled: true,
          classPriority: 'essential',
          leveragePriority: 'high',
          targetLeverageRatio: 1.3,
          factorObjectives: [{ classLabel: 'Azioni', priority: 'high' }],
        })
      )
    ).toBe(
      'Il portafoglio che rispetta meglio i tuoi 3 criteri, strumento per strumento: classi (priorità essenziale), leva 1,3× (priorità alta), secondo livello di Azioni (priorità alta).'
    );
  });

  // «Leva · Alta» read as a high leverage (owner, tour of 2026-11-17): the rows name what is respected, the
  // select names the priority. Seen red with the old «Classi» / «Leva» rows.
  it('the criteria rows name what is respected, never «Leva» alone', () => {
    expect(IDEAL_CLASS_ROW_LABEL).toBe('Rispetto dei target di classe');
    expect(describeLeverageRowLabel(1)).toBe('Rispetto della leva 1,00×');
    expect(describeLeverageRowLabel(1.3)).toBe('Rispetto della leva 1,30×');
    expect(IDEAL_PRIORITY_PREFIX).toBe('Priorità');
  });

  it('speaks of ONE objective in the singular', () => {
    expect(
      plain(
        describeIdealComposition({
          enabled: true,
          classPriority: 'low',
          leveragePriority: 'off',
          targetLeverageRatio: 1,
          factorObjectives: [],
        })
      )
    ).toBe('Il portafoglio che rispetta meglio il tuo criterio, strumento per strumento: classi (priorità bassa).');
  });
});

// ─── Spese ────────────────────────────────────────────────────────────────────

describe('describeDefaultAccounts', () => {
  it('reads two different accounts', () => {
    expect(plain(describeDefaultAccounts({ debitName: 'Conto A', creditName: 'Conto B' }))).toBe(
      'Le spese scalano da Conto A, le entrate arrivano su Conto B.'
    );
  });

  it('collapses the same account into one clause', () => {
    expect(plain(describeDefaultAccounts({ debitName: 'Conto BancoPosta', creditName: 'Conto BancoPosta' }))).toBe(
      'Spese ed entrate passano entrambe da Conto BancoPosta.'
    );
  });

  it('names the missing half', () => {
    expect(plain(describeDefaultAccounts({ debitName: 'Conto A' }))).toBe(
      'Le spese scalano da Conto A; nessun conto di accredito predefinito.'
    );
    expect(plain(describeDefaultAccounts({ creditName: 'Conto B' }))).toBe(
      'Le entrate arrivano su Conto B; nessun conto di prelievo predefinito.'
    );
  });

  it('states the empty state', () => {
    expect(plain(describeDefaultAccounts({}))).toBe(
      'Nessun conto predefinito: il modulo delle spese parte senza conto.'
    );
  });

  // The account for the investments (owner, 2026-11-19): a second segment after every branch, absent = today's reading.
  // Mutation that turns it red: the second segment dropped.
  it('adds the account for the investments after every branch', () => {
    expect(plain(describeDefaultAccounts({ debitName: 'Conto A', creditName: 'Conto B', investmentName: 'Conto C' }))).toBe(
      'Le spese scalano da Conto A, le entrate arrivano su Conto B. Il piano di accumulo attinge da Conto C.'
    );
    expect(plain(describeDefaultAccounts({ investmentName: 'Conto C' }))).toBe(
      'Nessun conto predefinito: il modulo delle spese parte senza conto. Il piano di accumulo attinge da Conto C.'
    );
    expect(describeDefaultAccounts({ debitName: 'Conto A', creditName: 'Conto A', investmentName: 'Conto C' })).toHaveLength(2);
  });
});

describe('summarizeExpenseCategories + describeExpenseCategories', () => {
  it('counts by type and with subcategories', () => {
    const counts = summarizeExpenseCategories([
      { type: 'income', subCategories: [] },
      { type: 'income', subCategories: [{}, {}] },
      { type: 'fixed', subCategories: [{}] },
      { type: 'variable', subCategories: [] },
      { type: 'debt', subCategories: [] },
    ]);
    expect(counts).toEqual({ income: 2, fixed: 1, variable: 1, debt: 1, withSubcategories: 2 });
  });

  it('reads the counts with singulars where due', () => {
    expect(
      plain(describeExpenseCategories({ income: 4, fixed: 4, variable: 5, debt: 1, withSubcategories: 8 }))
    ).toBe('14 categorie: 4 di entrate, 4 necessarie, 5 non necessarie e 1 di debito; 8 con sottocategorie.');
    expect(plain(describeExpenseCategories({ income: 0, fixed: 1, variable: 0, debt: 0, withSubcategories: 0 }))).toBe(
      '1 categoria: 1 necessaria.'
    );
    // The types read «Spese Necessarie» / «Spese Non Necessarie» since 2026-10-20.
    expect(plain(describeExpenseCategories({ income: 0, fixed: 0, variable: 1, debt: 0, withSubcategories: 0 }))).toBe(
      '1 categoria: 1 non necessaria.'
    );
  });

  it('states the empty state', () => {
    expect(plain(describeExpenseCategories({ income: 0, fixed: 0, variable: 0, debt: 0, withSubcategories: 0 }))).toBe(
      'Nessuna categoria: creane una per dare un nome ai movimenti.'
    );
  });
});

describe('describeImport', () => {
  it('reads the idle promise', () => {
    expect(plain(describeImport({ phase: 'idle' }))).toBe(
      'Carichi un CSV e vedi cosa verrà importato, saltato e creato prima di confermare; ogni import si annulla in un tocco.'
    );
  });

  it('reads the preview counts', () => {
    expect(
      plain(describeImport({ phase: 'preview', fileName: 'movimenti-2023.csv', validCount: 142, skippedCount: 6, newCategoriesCount: 3 }))
    ).toBe('Da movimenti-2023.csv: 142 voci da importare, 6 righe scartate, 3 categorie da creare.');
  });

  it('spells the zeroes out in the preview', () => {
    expect(
      plain(describeImport({ phase: 'preview', fileName: 'due.csv', validCount: 1, skippedCount: 0, newCategoriesCount: 0 }))
    ).toBe('Da due.csv: 1 voce da importare, nessuna riga scartata, nessuna categoria da creare.');
  });

  it('never reads a success over an interrupted import', () => {
    expect(plain(describeImport({ phase: 'interrupted' }))).toBe('Importazione interrotta: alcune transazioni sono rimaste scritte. Premi «Annulla import» prima di lasciare la pagina, poi ricarica il file.');
  });

  it('reads the done state with the undo', () => {
    expect(plain(describeImport({ phase: 'done', created: 142 }))).toBe(
      'Importate 142 transazioni: le trovi in Cashflow e Analisi; «Annulla import» le rimuove tutte insieme.'
    );
    expect(plain(describeImport({ phase: 'done', created: 1 }))).toBe(
      'Importata 1 transazione: la trovi in Cashflow e Analisi; «Annulla import» la rimuove.'
    );
  });
});

// ─── Commissioni sui trasferimenti ────────────────────────────────────────────

describe('describeSpendingRolesSetting', () => {
  const ON = { enabled: true };

  it('says what off means, and that the roles already set survive it', () => {
    expect(plain(describeSpendingRolesSetting({ enabled: false, classification: { spending: 4, classified: 0 } }))).toBe(
      'Spenti: il flusso di Analisi si legge solo per tipo di spesa. I ruoli già assegnati restano sulle categorie.'
    );
  });

  it('names how many categories still land in «Da classificare»', () => {
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 14, classified: 11 } }))).toBe(
      'Attivi: 11 categorie di spesa su 14 hanno un ruolo; 3 finiscono in «Da classificare».'
    );
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 14, classified: 13 } }))).toBe(
      'Attivi: 13 categorie di spesa su 14 hanno un ruolo; 1 finisce in «Da classificare».'
    );
  });

  it('speaks of ONE classified category in the singular', () => {
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 3, classified: 1 } }))).toBe(
      'Attivi: 1 categoria di spesa su 3 ha un ruolo; 2 finiscono in «Da classificare».'
    );
  });

  it('reads the fully classified state', () => {
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 14, classified: 14 } }))).toBe(
      'Attivi: tutte le 14 categorie di spesa hanno un ruolo.'
    );
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 1, classified: 1 } }))).toBe(
      'Attivi: l’unica categoria di spesa ha un ruolo.'
    );
  });

  it('names the missing input when there is nothing to classify', () => {
    expect(plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 0, classified: 0 } }))).toBe(
      'Attivi, ma non c’è ancora nessuna categoria di spesa da classificare.'
    );
  });

  it('does not read a failed category fetch as «nothing to classify»', () => {
    expect(
      plain(describeSpendingRolesSetting({ ...ON, classification: { spending: 0, classified: 0 }, categoriesUnread: true }))
    ).toBe('Attivi; i ruoli delle categorie non sono stati letti.');
  });
});

describe('describeTransferFeeCategory', () => {
  it('says where a typed fee lands, subcategory included, and which account pays it', () => {
    expect(plain(describeTransferFeeCategory({ categoryName: 'Commissioni', subCategoryName: 'Bonifici' }))).toBe(
      'La commissione scritta su una voce diventa una spesa in Commissioni › Bonifici, addebitata sul suo conto alla sua data; su una serie, una per ogni voce.'
    );
  });

  it('says what stalls without a category: the form field stays off', () => {
    expect(plain(describeTransferFeeCategory({}))).toBe('Senza una categoria, il campo «Commissione» del form spesa resta spento.');
  });
});

describe('describeRealEstateCategoriesSetting', () => {
  it('says how many kinds of a house operation start on a saved category, and what the rest do', () => {
    expect(plain(describeRealEstateCategoriesSetting(0, 13))).toBe('Nessuna categoria predefinita: la compravendita propone ogni volta quella dal nome più simile.');
    expect(plain(describeRealEstateCategoriesSetting(4, 13))).toBe('4 voci su 13 della compravendita partono dalla loro categoria predefinita; le altre da quella dal nome più simile.');
    expect(plain(describeRealEstateCategoriesSetting(13, 13))).toBe('Ogni voce della compravendita parte dalla sua categoria predefinita.');
  });
});

// ─── Dividendi ────────────────────────────────────────────────────────────────

describe('describeDividendCategory', () => {
  it('names the landing category and subcategory', () => {
    expect(plain(describeDividendCategory({ categoryName: 'Dividendi', subCategoryName: 'ETF' }))).toBe(
      "Ogni incasso registrato diventa un'entrata in Dividendi › ETF, senza doppioni."
    );
  });

  it('works without a subcategory', () => {
    expect(plain(describeDividendCategory({ categoryName: 'Dividendi' }))).toBe(
      "Ogni incasso registrato diventa un'entrata in Dividendi, senza doppioni."
    );
  });

  it('names the default account and says an instrument can override it', () => {
    expect(plain(describeDividendCategory({ categoryName: 'Dividendi', accountName: 'Directa' }))).toBe(
      "Ogni incasso registrato diventa un'entrata in Dividendi, senza doppioni; dal giorno del pagamento accredita Directa, salvo un conto scelto sullo strumento."
    );
  });

  it('states the consequence of no category', () => {
    expect(plain(describeDividendCategory({}))).toBe(
      'Senza una categoria, gli incassi non diventano entrate nel cashflow.'
    );
  });
});

describe('describeBtpItalia', () => {
  it('declares where the FOI is announced', () => {
    expect(plain(describeBtpItalia())).toBe(
      'Le cedole indicizzate attendono il FOI del periodo: lo annunci dal calendario di Dividendi, cedola per cedola.'
    );
  });
});

// ─── Condivisione e Aspetto ───────────────────────────────────────────────────

describe('describeSharing', () => {
  it('names the member and what they can do', () => {
    expect(plain(describeSharing({ memberNames: ['Elena'] }))).toBe(
      'Elena vede e modifica tutto — spese, asset, dividendi — con le sue credenziali.'
    );
  });

  it('handles more members', () => {
    expect(plain(describeSharing({ memberNames: ['Elena', 'Luca'] }))).toBe(
      'Elena e Luca vedono e modificano tutto — spese, asset, dividendi — con le loro credenziali.'
    );
  });

  it('states the empty state', () => {
    expect(plain(describeSharing({ memberNames: [] }))).toBe(
      'Nessun accesso condiviso: il tuo account lo vedi solo tu.'
    );
  });
});

describe('describeThemeMode', () => {
  it('reads the explicit modes', () => {
    expect(plain(describeThemeMode('dark'))).toBe(
      'Tema scuro su questo dispositivo; «Sistema» segue le impostazioni del dispositivo.'
    );
    expect(plain(describeThemeMode('light'))).toBe(
      'Tema chiaro su questo dispositivo; «Sistema» segue le impostazioni del dispositivo.'
    );
    expect(plain(describeThemeMode('system'))).toBe(
      'Il tema segue il dispositivo; la scelta vale solo su questo browser.'
    );
  });

  it('returns null before hydration resolves the theme', () => {
    expect(describeThemeMode(undefined)).toBeNull();
  });
});

describe('describeColorTheme', () => {
  it('names the active theme and its sync scope', () => {
    expect(plain(describeColorTheme('Solar Dusk'))).toBe('Solar Dusk attivo, sincronizzato su tutti i dispositivi.');
  });
});

// The risk-free reference (owner, 2026-12-07): what the choice does on Rendimenti, and the BTP of now.
import { describeBtpNow, describeRiskFreeMode } from '@/lib/utils/settingsNarrative';

describe('the risk-free reference of Auto-calcolo', () => {
  const text = (value: string | null) => (value ?? '').replace(/[\u00a0\u202f]/g, ' ');

  it('says what each mode measures downstream', () => {
    expect(describeRiskFreeMode('btp10y')).toBe('Sharpe e Sortino di ogni periodo leggono il rendimento medio del BTP in quei mesi');
    expect(describeRiskFreeMode('custom')).toBe('Sharpe e Sortino leggono il tuo valore, lo stesso per ogni periodo');
  });

  it('names the last published yield with its month, at two decimals', () => {
    expect(text(describeBtpNow({ year: 2026, month: 10, rate: 4.684 }))).toBe('BTP ora 4,68% (ottobre 2026)');
    expect(text(describeBtpNow({ year: 2027, month: 1, rate: 4 }))).toBe('BTP ora 4,00% (gennaio 2027)');
  });

  it('says a series that cannot be read, and nothing of one not read yet', () => {
    expect(describeBtpNow(null)).toBe('Il rendimento del BTP non è leggibile ora: la formula resta sul valore salvato');
    expect(describeBtpNow(undefined)).toBeNull();
  });
});

// Impostazioni › Aspetto, the tile «App».
import { describeInstallState } from '@/lib/utils/settingsNarrative';

describe('describeInstallState', () => {
  const PROMISE = "Puoi installare l'app: si apre in una finestra sua, senza la barra del browser.";

  it('says the app is in use when it runs installed', () => {
    expect(plain(describeInstallState('installed'))).toBe("Stai usando l'app installata su questo dispositivo.");
  });

  it('says where to open it after an install made from this tab', () => {
    expect(plain(describeInstallState('installedHere'))).toBe(
      "L'app è installata su questo dispositivo: aprila dalla schermata Home, dal Dock o dal menu Start.",
    );
  });

  it('promises the install where the app can offer it or give the steps', () => {
    for (const state of ['prompt', 'ios'] as const) {
      expect(plain(describeInstallState(state))).toBe(PROMISE);
    }
  });

  it('makes the promise conditional where only the browser menu is left, which may not install at all', () => {
    expect(plain(describeInstallState('manual'))).toBe(
      "Se il browser lo permette, puoi installare l'app: si apre in una finestra sua, senza la barra del browser.",
    );
  });
});
