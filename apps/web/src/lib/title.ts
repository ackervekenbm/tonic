// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useEffect } from 'react';

/** The tab's title for this page: "Degrees 2 and 4 · Tonic", or "Tonic" alone until there is one. */
export function useTitle(title: string | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} · Tonic` : 'Tonic';
  }, [title]);
}
