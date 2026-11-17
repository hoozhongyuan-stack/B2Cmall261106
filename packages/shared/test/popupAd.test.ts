import { describe, expect, it } from 'vitest';

import { POPUP_AD_LIMITS, POPUP_AD_SEEN_KEY } from '../src/popupAd';

describe('弹窗广告常量', () => {
  it('限制值与图片规格保持一致', () => {
    expect(POPUP_AD_LIMITS.maxActive).toBe(10);
    expect(POPUP_AD_LIMITS.maxAds).toBe(50);
    expect(POPUP_AD_LIMITS.imageRatio).toBe('3:4');
    expect(POPUP_AD_LIMITS.maxImageBytes).toBe(5 * 1024 * 1024);
  });

  it('本地已看记录使用稳定存储键', () => {
    expect(POPUP_AD_SEEN_KEY).toBe('shanye_popup_seen');
  });
});
