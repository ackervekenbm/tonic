// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'shared', include: ['test/**/*.test.ts'] } });
