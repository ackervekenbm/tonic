// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans } from '@lingui/react/macro';
import { useEffect, useState } from 'react';

/** Shown until `useProgress` is `loaded`: empty for the first half second, so a quick load doesn't flash. */
export function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(timer);
  }, []);
  // m-auto: centred on the full-screen pages (a flex column), at the start of the line elsewhere. min-h-6: the text moves nothing.
  return (
    <p role="status" className="m-auto min-h-6 text-muted">
      {slow && <Trans>Loading…</Trans>}
    </p>
  );
}
