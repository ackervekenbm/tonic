// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

/** The standard secondary button. */
export const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

/** A ref: focus on mount (React's autoFocus skips links and headings). Stable, so it runs once. */
export const focusOnMount = (el: HTMLElement | null) => el?.focus();

/** Whether an event landed on something with a key or tap action of its own. */
export const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
