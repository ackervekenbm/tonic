// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

/** Full commit hash, or 'dev' for a local build. */
declare const __BUILD_SHA__: string;
/** ISO-8601 commit time, or '' when unknown. */
declare const __BUILD_TIME__: string;
/** GitHub owner/name. */
declare const __REPO__: string;

declare module '*.po' {
  export const messages: import('@lingui/core').Messages;
}
