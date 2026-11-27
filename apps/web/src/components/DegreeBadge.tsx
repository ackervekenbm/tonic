import { useLingui } from '@lingui/react/macro';

const sizes = { sm: 'size-7 text-sm rounded-lg', md: 'size-10 text-lg rounded-xl', lg: 'size-16 text-3xl rounded-2xl' };

/** A scale degree: its fixed colour, always with the number (colour is never the only signal). */
export function DegreeBadge({ degree, size = 'md' }: { degree: 1 | 2 | 3 | 4 | 5 | 6 | 7; size?: keyof typeof sizes }) {
  const { t } = useLingui();
  return (
    <span
      role="img"
      aria-label={t`Degree ${degree}`}
      className={`inline-grid shrink-0 place-items-center font-semibold tabular-nums leading-none text-on-degree ${sizes[size]}`}
      style={{ backgroundColor: `var(--degree-${degree})` }}
    >
      {degree}
    </span>
  );
}
