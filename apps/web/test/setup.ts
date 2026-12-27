// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// A page's first lazy import can take longer than the 1 s default while every test file runs at once.
configure({ asyncUtilTimeout: 4000 });

afterEach(cleanup);
