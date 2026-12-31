/**
 * The button radius class, a module of its own: `components/ui/button.tsx` is on every page, the access pages included,
 * and a bundler keeps a module whole — from `themeCostume.ts`, which re-exports it, the class brought the costume's paints
 * to a page that wears none (+0,9 KB gz on /login, 2026-12-31).
 */
/** `rounded-md` unless a costume shapes its buttons and its sidebar rows. Same computed value as today. */
export const COSTUME_BUTTON_RADIUS_CLASS = 'rounded-[var(--costume-control-button-radius,calc(var(--radius)_-_2px))]';
