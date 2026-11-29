// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { defineConfig } from 'tsup';

// @tonic/shared ships TS source, so it must be bundled rather than left external.
export default defineConfig({ entry: ['src/server.ts', 'src/cli.ts'], format: 'esm', target: 'node22', clean: true, noExternal: ['@tonic/shared'] });
