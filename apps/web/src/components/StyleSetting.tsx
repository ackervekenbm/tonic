// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { useState, type CSSProperties } from 'react';
import { getStyle, setStyle, STYLES, type StyleId } from '../lib/theme';

/** In Settings, and on Today for a new learner (`welcome`), so the styles are found. */
export function StyleSetting({ welcome = false }: { welcome?: boolean }) {
  const { t } = useLingui();
  const [value, setValue] = useState(getStyle);
  const labels: Record<StyleId, string> = { lime: t`Lime`, vinyl: t`Vinyl`, midnight: t`Midnight` };
  return (
    <fieldset>
      <legend className="mb-3 font-medium">
        {welcome ? <Trans>Pick a style</Trans> : <Trans>Style</Trans>}
      </legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {STYLES.map((s) => (
          <label
            key={s.id}
            className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl p-4 ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] has-[:checked]:ring-2 has-[:checked]:ring-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="style"
              value={s.id}
              checked={value === s.id}
              onChange={() => {
                setStyle(s.id);
                setValue(s.id);
              }}
              className="sr-only"
            />
            <span
              aria-hidden
              className="swatch"
              style={{ '--light': s.ground[0], '--dark': s.ground[1], '--on-light': s.accent[0], '--on-dark': s.accent[1] } as CSSProperties}
            />
            <span className="font-medium">{labels[s.id]}</span>
          </label>
        ))}
      </div>
      {welcome && (
        <p className="mt-3 text-sm text-muted">
          <Trans>You can change it later in Settings, under Profile.</Trans>
        </p>
      )}
    </fieldset>
  );
}
