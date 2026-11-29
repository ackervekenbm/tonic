// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { generate, generateDegreeId, type DegreeIdParams } from '../src';

const params: DegreeIdParams = { mode: 'major', degrees: ['1', '5'], timbres: ['piano', 'synth'], register: [48, 72] };

describe('kind registry', () => {
  it('degree-id matches generateDegreeId for 100 seeds', () => {
    for (let seed = 0; seed < 100; seed++)
      expect(generate({ id: 'deg-1-5-major', kind: 'degree-id', params }, seed)).toEqual(generateDegreeId('deg-1-5-major', params, seed));
  });
});
