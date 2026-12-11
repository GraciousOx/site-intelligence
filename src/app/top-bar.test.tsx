import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppProviders, useShellStore } from './providers';
import { FRESHNESS_STRIP_TEXT } from './freshness-strip';
import { ROLE_SWITCHER_LABEL, ROLE_SWITCHER_NOTE } from './role-switcher';
import { SCOPE_FILTERS_TEXT } from './scope-filters';
import { SEARCH_FIELD_TEXT } from './search-field';
import { DECLARED_POSTURE_LABEL } from './sovereignty-pill';
import { TOP_BAR_TEXT, TopBar } from './top-bar';

/* ---------------------------------------------------------------------------------------------
 * The service boundary, replaced — rule P-2
 * ------------------------------------------------------------------------------------------- */

/** The one prop the pass-through provider receives. */
interface ServiceProviderStubProps {
  /** The provider tree's children, rendered as they are. */
  readonly children?: unknown;
}

/**
 * Replaces the provider module the bar's children read through.
 *
 * The port answers every member it is asked for with a promise that never settles, so each child
 * renders its busy state and no figure, record or persona is produced anywhere in this suite.
 */
vi.mock('../services/service-provider', () => {
  const pending = (): Promise<never> => new Promise<never>(() => undefined);

  return {
    ServiceProvider: ({ children }: ServiceProviderStubProps) => children,
    useService: () =>
      new Proxy(
        {},
        {
          get: (_target, property) => (typeof property === 'string' ? pending : undefined),
        },
      ),
    useActiveUser: () => null,
    useDemonstration: () => null,
    ACTIVE_USER_QUERY_KEY: ['getActiveUser'],
  };
});

const BADGE_MARKER = 'the-badge-the-shell-built';

function renderBar(): void {
  render(
    <MemoryRouter>
      <AppProviders>
        <TopBar badge={<span data-testid={BADGE_MARKER} />} />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useShellStore.getState().resetShell();
});

describe('TopBar', () => {
  it('links the wordmark to the landing page and keeps search and the badge visible', () => {
    renderBar();

    const banner = screen.getByRole('banner');
    expect(within(banner).queryByRole('heading')).not.toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: TOP_BAR_TEXT.productName })).toHaveAttribute('href', '/');
    expect(within(banner).getByRole('combobox', { name: SEARCH_FIELD_TEXT.label })).toHaveAccessibleDescription(SEARCH_FIELD_TEXT.hint);
    expect(within(banner).getAllByTestId(BADGE_MARKER)).toHaveLength(1);
  });

  it('reveals scope, system status and workspace preferences only when expanded', async () => {
    const user = userEvent.setup();
    renderBar();

    const trigger = screen.getByRole('button', { name: TOP_BAR_TEXT.panel });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: SCOPE_FILTERS_TEXT.group })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: FRESHNESS_STRIP_TEXT.group })).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: TOP_BAR_TEXT.panel });
    expect(panel.id).toBe(trigger.getAttribute('aria-controls'));
    const scope = within(panel).getByRole('group', { name: SCOPE_FILTERS_TEXT.group });
    expect(within(scope).getByLabelText(SCOPE_FILTERS_TEXT.plantLabel)).toBeVisible();
    expect(within(scope).getByLabelText(SCOPE_FILTERS_TEXT.productLabel)).toBeVisible();
    expect(within(panel).getByRole('group', { name: FRESHNESS_STRIP_TEXT.group })).toBeVisible();
    expect(within(panel).getByText(DECLARED_POSTURE_LABEL)).toBeVisible();
    expect(within(panel).getByText(ROLE_SWITCHER_LABEL)).toBeVisible();
    expect(within(panel).getByText(ROLE_SWITCHER_NOTE)).toBeVisible();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(panel).not.toBeVisible();
  });
});
