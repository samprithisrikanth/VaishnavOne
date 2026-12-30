import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import './WorkspaceWelcome.css';

type WorkspaceWelcomeProps = {
  workspace: string;
  dateLabel: string;
  greeting: string;
  details?: string;
  children?: ReactNode;
};

export function WorkspaceWelcome({ workspace, dateLabel, greeting, details, children }: WorkspaceWelcomeProps) {
  return (
    <header className="workspace-welcome">
      <div className="workspace-welcome__content">
        <div className="workspace-welcome__brand">
          <span className="workspace-welcome__crest">
            <img src="/sdnb-college-logo.png" alt="SDNB Vaishnav College crest" width={42} height={42} />
          </span>
          <span>
            <strong>VaishnavOne</strong>
            <span className="workspace-welcome__role">{workspace}</span>
          </span>
        </div>
        <div className="workspace-welcome__greeting">
          <p className="workspace-welcome__date"><CalendarDays size={15} aria-hidden="true" />{dateLabel}</p>
          <h1>{greeting}</h1>
          {details && <p className="workspace-welcome__details">{details}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
