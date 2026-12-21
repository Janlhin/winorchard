/**
 * The app's one button, in the two looks Windows uses: `accent` for the main action on a screen, `standard` for
 * the rest. Icon-only buttons need a `label` so screen readers can name them.
 */
import type { ComponentChildren } from 'preact';

type Props = {
  children: ComponentChildren;
  onClick?: () => void;
  variant?: 'accent' | 'standard';
  disabled?: boolean;
  label?: string;
  square?: boolean;
};

const LOOKS = {
  accent: 'bg-accent text-on-accent hover:bg-accent-hover',
  standard: 'bg-surface text-text border border-line hover:bg-surface-hover',
};

export function Button({ children, onClick, variant = 'standard', disabled, label, square }: Props) {
  const shape = square ? 'w-8 px-0' : 'px-3';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      class={`inline-flex h-8 items-center justify-center gap-2 rounded-control text-sm ${shape} ${LOOKS[variant]} disabled:pointer-events-none disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
