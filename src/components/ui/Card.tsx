import type { HTMLAttributes, ReactNode } from 'react';
import './Card.css';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  accent?: 'none' | 'purple' | 'pink' | 'cyan';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function Card({
  children,
  interactive = false,
  accent = 'none',
  padding = 'md',
  className = '',
  ...rest
}: CardProps) {
  return (
    <div
      className={`ui-card ui-card--pad-${padding} ui-card--accent-${accent} ${
        interactive ? 'ui-card--interactive' : ''
      } ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
