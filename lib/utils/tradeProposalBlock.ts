/**
 * The ```trade-proposal block's constants (2026-11-30), apart from the schema and the resolver in
 * `tradeProposal.ts`: the Assistente's first load (`AssistantStreamingResponse`, the STRUMENTI block)
 * reads these alone, and the card's chunk brings the rest on demand.
 */

export const TRADE_PROPOSAL_LANGUAGE = 'trade-proposal';
export const TRADE_PROPOSALS_MAX_PER_MESSAGE = 3;

export const NEW_INSTRUMENT_TYPES = ['stock', 'etf', 'crypto', 'commodity', 'bond'] as const;

export const TRADE_TYPE_LABELS: Record<(typeof NEW_INSTRUMENT_TYPES)[number], string> = {
  stock: 'Azione',
  etf: 'ETF',
  crypto: 'Criptovaluta',
  commodity: 'Materia prima',
  bond: 'Obbligazione',
};
