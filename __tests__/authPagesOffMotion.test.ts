/**
 * Accesso and Registrazione open without `framer-motion`: their entrance is CSS, and the two pages are
 * the first thing a visitor downloads.
 */
import { describe, expect, it } from 'vitest';
import { staticRouteTo } from './staticImportGraph';

describe('the auth pages and framer-motion', () => {
  it.each(['app/login/page.tsx', 'app/register/page.tsx'])('%s reaches no static import of it', (page) => {
    expect(staticRouteTo('framer-motion', page)).toBeNull();
  });
});
