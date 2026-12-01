/**
 * The ```asset-proposal block's constants (2026-12-01), apart from the schema and the resolver in
 * `assetProposal.ts`: the Assistente's first load (`AssistantStreamingResponse`, the Registra
 * contract) reads these alone, and the card's chunk brings the rest on demand.
 */

export const ASSET_PROPOSAL_LANGUAGE = 'asset-proposal';
export const ASSET_PROPOSALS_MAX_PER_MESSAGE = 2;
