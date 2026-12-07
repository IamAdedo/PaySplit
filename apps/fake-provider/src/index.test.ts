import { describe, expect, it } from 'vitest';

import { PACKAGE_NAME } from './index';

describe('@paysplit/fake-provider', () => {
  it('identifies itself', () => {
    expect(PACKAGE_NAME).toBe('@paysplit/fake-provider');
  });
});
