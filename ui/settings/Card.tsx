/** The Settings page's blocks: a section heading, and WinUI's settings card with its control on the right. */
import type { ComponentChildren } from 'preact';

/** `note` is for what applies to every card in the section. */
export function Heading({ children, note }: { children: ComponentChildren; note?: string }) {
  return (
    <div class="pt-4 pb-1">
      <h2 class="font-semibold">{children}</h2>
      {note && <p class="text-xs text-muted">{note}</p>}
    </div>
  );
}

type CardProps = { title: string; description?: string; children?: ComponentChildren };

export function Card({ title, description, children }: CardProps) {
  return (
    <section class="flex min-h-16 items-center justify-between gap-4 rounded-card border border-line bg-card px-4 py-3">
      <div>
        <p>{title}</p>
        {description && <p class="text-xs text-muted">{description}</p>}
      </div>
      {children && <div class="shrink-0">{children}</div>}
    </section>
  );
}
