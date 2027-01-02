/**
 * The routes of the shell and the emblem each one wears (DESIGN.md → The Costume Rule): the eleven items and
 * Impostazioni name the twelve pages, each once, so no two routes share a mark and no page is left without one.
 *
 * Seen red (2027-01-02) with two items given one id, and with Rendimenti's and Storico's ids swapped.
 */
import { describe, expect, it } from 'vitest';
import {
  analysisNav,
  assistantNavItem,
  planningNav,
  primaryNav,
  secondaryHrefs,
  settingsNavItem,
} from '@/lib/constants/navigation';
import type { EmblemPage } from '@/lib/constants/themeCostume';

// A record, not a list: `tsc` fails here when `EmblemPage` gains or loses an id.
const PAGES: Record<EmblemPage, true> = {
  panoramica: true,
  patrimonio: true,
  cashflow: true,
  analisi: true,
  rendimenti: true,
  allocazione: true,
  storico: true,
  previdenza: true,
  fire: true,
  'hall-of-fame': true,
  assistente: true,
  impostazioni: true,
};

const ITEMS = [...primaryNav, ...analysisNav, ...planningNav, assistantNavItem, settingsNavItem];

describe('the shell’s routes', () => {
  it('names the twelve pages’ emblems, each once', () => {
    expect(ITEMS.map((item) => item.emblem).sort()).toEqual(Object.keys(PAGES).sort());
  });

  it('gives each route its own page’s emblem', () => {
    expect(Object.fromEntries(ITEMS.map((item) => [item.href, item.emblem]))).toEqual({
      '/dashboard': 'panoramica',
      '/dashboard/assets': 'patrimonio',
      '/dashboard/cashflow': 'cashflow',
      '/dashboard/analisi': 'analisi',
      '/dashboard/performance': 'rendimenti',
      '/dashboard/history': 'storico',
      '/dashboard/hall-of-fame': 'hall-of-fame',
      '/dashboard/allocation': 'allocazione',
      '/dashboard/fire-simulations': 'fire',
      '/dashboard/pension': 'previdenza',
      '/dashboard/assistant': 'assistente',
      '/dashboard/settings': 'impostazioni',
    });
  });

  it('counts Impostazioni among the routes «Altro» stands for', () => {
    expect(settingsNavItem.href).toBe('/dashboard/settings');
    expect(secondaryHrefs).toContain(settingsNavItem.href);
  });
});
