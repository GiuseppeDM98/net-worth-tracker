/**
 * The eyebrow every tile, every hero and the compact page header share. `tile-eyebrow` is the costume's
 * hook (its heading face, globals.css → Theme costume); the colour is a costume token with today's ink as
 * its fallback, a utility, so a caller's colour (`text-destructive`, the AI accent) still wins through `cn()`.
 */
export const TILE_EYEBROW_CLASS =
  'tile-eyebrow text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--costume-eyebrow-color,var(--muted-foreground))]';
