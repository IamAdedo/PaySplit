import { describe, expect, it } from 'vitest';

import { PACKAGE_NAME } from './index';

describe('@paysplit/web', () => {
  it('identifies itself', () => {
    expect(PACKAGE_NAME).toBe('@paysplit/web');
  });
});
