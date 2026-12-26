/**
 * The labels of the five on-demand tabs are written twice (each tab's own panel, and the fallback that
 * stands in for it): the two must agree, or the panel changes its accessible name when the code lands.
 */
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageTabPanelId } from '@/components/layout/PageTabBar';
import { SettingsTabFallback } from '@/components/settings/tabs/lazySettingsTabs';
import { SETTINGS_TABS_LAYOUT_ID } from '@/components/settings/tabs/shared';
import { Tabs } from '@/components/ui/tabs';

// `shared.tsx` reaches the Firebase client through chartService; unmocked, the import never settles.
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const TABS = [
  ['generale', 'GeneraleTab'],
  ['spese', 'SpeseTab'],
  ['dividendi', 'DividendiTab'],
  ['condivisione', 'CondivisioneTab'],
  ['aspetto', 'AspettoTab'],
] as const;

afterEach(cleanup);

describe('the fallback of an Impostazioni tab', () => {
  it.each(TABS)('the page gives «%s» its own fallback', (tab, file) => {
    const page = readFileSync('app/dashboard/settings/page.tsx', 'utf8');
    expect(page).toMatch(new RegExp(`<Lazy${file}\\s+fallback=\\{<SettingsTabFallback tab="${tab}" />\\}`));
  });

  it.each(TABS)('«%s» names its panel as the tab itself does', (tab, file) => {
    const source = readFileSync(`components/settings/tabs/${file}.tsx`, 'utf8');
    const label = source.match(new RegExp(`<SettingsTabPanel tab="${tab}" label="([^"]+)"`))?.[1];
    expect(label).toBeDefined();
    render(
      <Tabs value={tab}>
        <SettingsTabFallback tab={tab} />
      </Tabs>,
    );
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-label')).toBe(label);
    expect(panel.id).toBe(pageTabPanelId(SETTINGS_TABS_LAYOUT_ID, tab));
    // Nothing in it to reach, and a focus left there would fall to the page when the code lands.
    expect(panel.getAttribute('tabindex')).toBe('-1');
  });
});
