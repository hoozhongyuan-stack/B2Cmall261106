import { describe, expect, it } from 'vitest';

import {
  AGREEMENT_CONSENT_TYPE,
  AGREEMENT_TITLES,
  AGREEMENT_VERSIONS,
} from '../src/agreements';

describe('协议常量', () => {
  it('前后端共用同一版本号', () => {
    expect(AGREEMENT_VERSIONS.terms).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(AGREEMENT_VERSIONS.privacy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('留痕编码与标题覆盖全部协议类型', () => {
    expect(AGREEMENT_CONSENT_TYPE).toEqual({
      terms: 'USER_AGREEMENT',
      privacy: 'PRIVACY',
    });
    expect(AGREEMENT_TITLES).toEqual({ terms: '用户协议', privacy: '隐私政策' });
  });
});
