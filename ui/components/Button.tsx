/**
 * The app's one button, in WinUI's looks: `accent` for the main action on a screen, `standard` for the rest, and
 * `link` (WinUI's HyperlinkButton) for a minor action that shouldn't compete with them.
 * Icon-only buttons need a `label` so screen readers can name them; it also becomes the tooltip.
 */
import type { ComponentChildren } from 'preact';

type Props = {
  children: ComponentChildren;
  onClick?: () => void;
  variant?: 'accent' | 'standard' | 'link';
  disabled?: boolean;
  label?: string;
  tooltip?: string;
  square?: boolean;
  minWidth?: number;
};

const LOOKS = {
  accent: 'bg-accent text-on-accent hover:bg-accent-hover enabled:active:opacity-80 border border-transparent',
  standard: 'bg-control text-text border border-control-line hover:bg-control-hover enabled:active:text-muted',
  link: 'text-accent border border-transparent hover:bg-subtle-hover enabled:active:opacity-80',
};

export function Button(props: Props) {
  const { children, onClick, variant = 'standard', disabled, label, tooltip, square, minWidth } = props;
  const shape = square ? 'w-8 px-0' : 'px-3';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={tooltip ?? label}
      style={minWidth ? { minWidth: `${minWidth}px` } : undefined}
      class={`inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-control text-sm whitespace-nowrap ${shape} ${LOOKS[variant]} disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
