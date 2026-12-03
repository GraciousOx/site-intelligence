import type { ReactElement, ReactNode } from 'react';

import { DensitySwitch } from '../theme/density-switch';
import { ThemeSwitch } from '../theme/theme-switch';
import { FreshnessStrip } from './freshness-strip';
import { RoleSwitcher } from './role-switcher';
import { ScopeFilters } from './scope-filters';
import { SearchField } from './search-field';
import { SimulationControls } from './simulation-controls';
import { SovereigntyPill } from './sovereignty-pill';
import './top-bar.css';

export const TOP_BAR_TEXT = {
  productName: 'Site Intelligence',
  company: 'by Gracious Intelligence',
} as const;

function Wordmark(): ReactElement {
  return (
    <div className="shell-wordmark">
      <svg className="shell-brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M20 4 34 12v16l-14 8-14-8V12L20 4Z" />
        <path d="m6 12 14 8 14-8M20 20v16M13 8l14 24M27 8 13 32" />
        <circle cx="20" cy="20" r="4" />
      </svg>
      <p>
        <span className="shell-wordmark-name">{TOP_BAR_TEXT.productName}</span>
        <span className="shell-wordmark-company">{TOP_BAR_TEXT.company}</span>
      </p>
    </div>
  );
}

export interface TopBarProps {
  readonly badge: ReactNode;
}

/** Separate everyday scope controls from the demo's secondary controls. */
export function TopBar({ badge }: TopBarProps): ReactElement {
  return (
    <header className="app-topbar">
      <div className="app-topbar-primary">
        <Wordmark />
        <div className="shell-scope"><ScopeFilters /></div>
        <div className="shell-search"><SearchField /></div>
      </div>
      <div className="app-topbar-secondary">
        <FreshnessStrip compact />
        <div className="shell-posture"><SovereigntyPill /></div>
        <div className="shell-demo-badge">{badge}<SimulationControls /></div>
        <div className="shell-presentation"><ThemeSwitch /><DensitySwitch /></div>
        <RoleSwitcher compact />
      </div>
    </header>
  );
}
