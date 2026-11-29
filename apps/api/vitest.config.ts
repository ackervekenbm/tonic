// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'api', include: ['test/**/*.test.ts'] } });
