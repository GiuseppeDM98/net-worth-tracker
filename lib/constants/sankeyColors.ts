/**
 * The theme tokens the Sankey paints with, in every theme, read as hex because Nivo takes no CSS colour
 * (doc/guide/grafici.md): the nine slots for its nodes, the card's text for its labels.
 */
export const SANKEY_TOKEN = {
  slot1: '--chart-1', slot2: '--chart-2', slot3: '--chart-3', slot4: '--chart-4', slot5: '--chart-5',
  slot6: '--chart-6', slot7: '--chart-7', slot8: '--chart-8', slot9: '--chart-9', text: '--card-foreground',
} as const;
export type SankeyColorKey = keyof typeof SANKEY_TOKEN;
