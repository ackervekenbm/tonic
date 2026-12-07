// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { defineConfig } from 'vitest/config';

// Each test boots its own database; a worker's first PGlite boot also loads its WASM, which took over 5 s on a busy CI
// runner (#140).
export default defineConfig({ test: { name: 'api', include: ['test/**/*.test.ts'], testTimeout: 30_000 } });
