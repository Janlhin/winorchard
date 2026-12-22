/** An on/off switch like WinUI's ToggleSwitch. The knob slides (styles/motion.css). */
type Props = { label: string; checked: boolean; change: () => void; disabled?: boolean; tooltip?: string };

export function Switch({ label, checked, change, disabled, tooltip }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      title={tooltip}
      onClick={change}
      class={`flex h-5 w-10 shrink-0 items-center rounded-full border px-1 disabled:opacity-40 ${checked ? 'border-accent bg-accent text-on-accent' : 'border-control-line bg-control'}`}
    >
      <span class="motion-knob size-3 rounded-full bg-current" />
    </button>
  );
}
