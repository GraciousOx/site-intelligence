import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DENSITY_LABELS, THEME_LABELS } from '../theme/theme-provider';
import { AppProviders, useShellStore } from './providers';
import { FRESHNESS_STRIP_TEXT } from './freshness-strip';
import { ROLE_SWITCHER_LABEL, ROLE_SWITCHER_NOTE } from './role-switcher';
import { SCOPE_FILTERS_TEXT } from './scope-filters';
import { SEARCH_FIELD_TEXT } from './search-field';
import { DECLARED_POSTURE_LABEL } from './sovereignty-pill';
import { TOP_BAR_TEXT, TopBar } from './top-bar';

interface ServiceProviderStubProps {
  readonly children?: unknown;
}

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

function badge(): ReactElement {
  return <span data-testid={BADGE_MARKER} />;
}

function precedes(first: Element, second: Element): boolean {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function renderBar(): void {
  render(
    <MemoryRouter>
      <AppProviders>
        <TopBar badge={badge()} />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useShellStore.getState().resetShell();
});

describe('TopBar — the landmark', () => {
  it('keeps one banner landmark and the product identity without adding a page heading', () => {
    renderBar();

    const banner = screen.getByRole('banner');

    expect(banner.tagName).toBe('HEADER');

    expect(screen.getAllByRole('banner')).toHaveLength(1);

    expect(within(banner).queryAllByRole('heading')).toStrictEqual([]);
    expect(screen.getByText(TOP_BAR_TEXT.productName).tagName).toBe('SPAN');
    expect(screen.getByText(TOP_BAR_TEXT.company).tagName).toBe('SPAN');
    expect(screen.getByText(TOP_BAR_TEXT.productName).closest('p')?.textContent).toBe(
      `${TOP_BAR_TEXT.productName}${TOP_BAR_TEXT.company}`,
    );
  });
});

describe('TopBar — the positions and their order', () => {
  it('renders the nine positions in the order the module arranges them', () => {
    renderBar();

    const banner = screen.getByRole('banner');
    const identity = within(banner).getByText(TOP_BAR_TEXT.productName);
    const search = within(banner).getByRole('combobox', { name: SEARCH_FIELD_TEXT.label });
    const freshness = within(banner).getByRole('group', { name: FRESHNESS_STRIP_TEXT.group });
    const marker = within(banner).getByTestId(BADGE_MARKER);
    const theme = within(banner).getByRole('button', { name: /switch colour theme/i });
    const persona = within(banner).getByRole('button', { name: ROLE_SWITCHER_LABEL });
    expect(precedes(identity, search)).toBe(true);
    expect(precedes(search, freshness)).toBe(true);
    expect(precedes(freshness, marker)).toBe(true);
    expect(precedes(marker, theme)).toBe(true);
    expect(precedes(theme, persona)).toBe(true);
  });

  it('stands the simulation popover after the badge it was opened from', () => {
    useShellStore.getState().setSimulationOpen(true);
    renderBar();

    const marker = screen.getByTestId(BADGE_MARKER);
    const dialog = screen.getByRole('dialog');
    const theme = screen.getByRole('button', { name: /switch colour theme/i });
    expect(precedes(marker, dialog)).toBe(true);
    expect(precedes(dialog, theme)).toBe(true);
  });

  it('places the caller’s badge once, and renders no badge of its own', () => {
    renderBar();

    const placed = screen.getAllByTestId(BADGE_MARKER);

    expect(placed).toHaveLength(1);
    expect(screen.getByRole('banner').contains(placed[0] ?? null)).toBe(true);

    expect(screen.queryAllByText(/simulated data/iu)).toStrictEqual([]);
  });
});

describe('TopBar — the children it composes', () => {
  it('composes the real scope filters, freshness strip, search field and sovereignty pill', () => {
    renderBar();

    const filters = screen.getByRole('group', { name: SCOPE_FILTERS_TEXT.group });

    expect(within(filters).getByLabelText(SCOPE_FILTERS_TEXT.plantLabel)).toBeInTheDocument();
    expect(within(filters).getByLabelText(SCOPE_FILTERS_TEXT.productLabel)).toBeInTheDocument();

    const strip = screen.getByRole('group', { name: FRESHNESS_STRIP_TEXT.group });

    expect(strip.textContent).toBe(FRESHNESS_STRIP_TEXT.reading);

    const search = screen.getByRole('combobox', { name: SEARCH_FIELD_TEXT.label });

    expect(search.getAttribute('aria-describedby')).not.toBeNull();
    expect(screen.getByText(SEARCH_FIELD_TEXT.hint).id).toBe(
      search.getAttribute('aria-describedby'),
    );

    expect(screen.getByText(DECLARED_POSTURE_LABEL)).toBeInTheDocument();
  });

  it('composes the real presentation switches and the role switcher, with its demonstration note', () => {
    renderBar();

    expect(
      screen.getByRole('button', { name: new RegExp(THEME_LABELS.paper) }),
    ).toBeInTheDocument();

    const densityInEffect = document.documentElement.dataset.density;
    const offeredDensity = densityInEffect === 'compact' ? 'comfortable' : 'compact';

    expect(['compact', 'comfortable']).toContain(densityInEffect);
    expect(
      screen.getByRole('button', { name: new RegExp(DENSITY_LABELS[offeredDensity]) }),
    ).toBeInTheDocument();

    expect(screen.getByText(THEME_LABELS.command)).toBeInTheDocument();

    const persona = screen.getByRole('button', { name: ROLE_SWITCHER_LABEL });
    expect(persona).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(ROLE_SWITCHER_NOTE)).not.toBeInTheDocument();
    fireEvent.click(persona);
    expect(persona).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(ROLE_SWITCHER_NOTE)).toBeInTheDocument();
    fireEvent.keyDown(persona, { key: 'Escape' });
    expect(persona).toHaveAttribute('aria-expanded', 'false');
    expect(persona).toHaveFocus();
  });
});
