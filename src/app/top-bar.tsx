import { CaretDown, SlidersHorizontal } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { CONTROL_STRUCTURE_CLASSES, SECONDARY_CONTROL_CLASSES } from '../components/tooltip';
import { DensitySwitch } from '../theme/density-switch';
import { ThemeSwitch } from '../theme/theme-switch';
import { FreshnessStrip } from './freshness-strip';
import { RoleSwitcher } from './role-switcher';
import { ScopeFilters } from './scope-filters';
import { SearchField } from './search-field';
import { SimulationControls } from './simulation-controls';
import { SovereigntyPill } from './sovereignty-pill';

export const TOP_BAR_TEXT = {
  productName: 'Site Intelligence',
  company: 'by Gracious Intelligence',
  panel: 'Filters & status',
} as const;

const PANEL_BUTTON_CLASSES = [
  CONTROL_STRUCTURE_CLASSES,
  SECONDARY_CONTROL_CLASSES,
  'aria-expanded:border-accent',
].join(' ');

export interface TopBarProps {
  readonly badge: ReactNode;
}

export function TopBar({ badge }: TopBarProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <header className="w-full min-w-0 border-b border-hairline bg-ground text-text-primary">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Link
          to="/"
          onClick={() => setIsOpen(false)}
          aria-label={TOP_BAR_TEXT.productName}
          className="me-auto inline-flex min-h-8 min-w-0 flex-col justify-center rounded-control"
        >
          <span className="text-16 font-semibold">{TOP_BAR_TEXT.productName}</span>
          <span className="hidden text-12 text-text-secondary sm:block">{TOP_BAR_TEXT.company}</span>
        </Link>

        <SearchField />
        <button
          type="button"
          className={PANEL_BUTTON_CLASSES}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          {TOP_BAR_TEXT.panel}
          <CaretDown size={12} aria-hidden="true" className={isOpen ? 'rotate-180' : undefined} />
        </button>
        <ThemeSwitch />
        {badge}
        <SimulationControls />
      </div>

      <section
        id={panelId}
        aria-label={TOP_BAR_TEXT.panel}
        hidden={!isOpen}
        className="border-t border-hairline bg-surface-1 px-4 py-3"
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <ScopeFilters />
          <div className="min-w-0 space-y-2">
            <FreshnessStrip inline />
            <SovereigntyPill />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-hairline pt-3">
          <DensitySwitch />
          <RoleSwitcher />
        </div>
      </section>
    </header>
  );
}
