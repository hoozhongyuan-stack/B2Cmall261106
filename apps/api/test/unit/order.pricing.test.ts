import { describe, expect, it } from 'vitest';

import {
  buildFreight,
  deliveryFeeFor,
  deliveryStoreView,
  pickFullReduction,
} from '../../src/modules/order/order.pricing';
import type { FulfillmentStore } from '../../src/modules/store/store-inventory.service';

const store: FulfillmentStore = {
  id: 'store-1',
  name: '测试门店',
  phone: null,
  region: '上海市浦东新区',
  address: '世纪大道 1 号',
  businessHours: null,
  pickupCompleteDays: 3,
  deliveryEnabled: true,
  deliveryFeeCents: 500,
  freeDeliveryThresholdCents: 5000,
  deliverySlots: ['09:00-10:00'],
  deliveryCutoff: '20:00',
  maxOrdersPerSlot: 10,
};

describe('pickFullReduction', () => {
  const candidate = (thresholdCents: number, discountCents: number, endAt: string) => ({
    id: `act-${thresholdCents}-${discountCents}`,
    name: '满减',
    thresholdCents,
    discountCents,
    endAt: new Date(endAt),
  });

  it('只保留达门槛的档位，取优惠金额最大', () => {
    const result = pickFullReduction(
      [candidate(1000, 100, '2026-12-01T00:00:00Z'), candidate(2000, 300, '2026-12-01T00:00:00Z')],
      2500,
    );

    expect(result?.discountCents).toBe(300);
  });

  it('优惠金额相同时取更早结束的活动', () => {
    const result = pickFullReduction(
      [candidate(1000, 200, '2026-12-10T00:00:00Z'), candidate(1000, 200, '2026-12-01T00:00:00Z')],
      1000,
    );

    expect(result?.endAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('都不达门槛时返回 null', () => {
    expect(pickFullReduction([candidate(3000, 500, '2026-12-01T00:00:00Z')], 2000)).toBeNull();
  });
});

describe('deliveryFeeFor', () => {
  const amount = (goodsCents: number, memberDiscountCents: number) => ({
    goodsCents,
    memberDiscountCents,
    couponCents: 0,
    fullReductionCents: 0,
    freightCents: 0,
    payableCents: goodsCents - memberDiscountCents,
  });

  it('会员折扣后金额达到免配送门槛时为 0', () => {
    expect(deliveryFeeFor(store, amount(6000, 1000))).toBe(0);
  });

  it('未达门槛时按门店固定配送费收取', () => {
    expect(deliveryFeeFor(store, amount(3000, 0))).toBe(500);
  });
});

describe('deliveryStoreView', () => {
  it('透传门店配送字段，缺失时段返回空数组', () => {
    expect(deliveryStoreView(store)).toMatchObject({
      id: 'store-1',
      deliverySlots: ['09:00-10:00'],
      maxOrdersPerSlot: 10,
    });
    expect(deliveryStoreView({ ...store, deliverySlots: null }).deliverySlots).toEqual([]);
  });
});

describe('buildFreight', () => {
  const config = { freeThresholdCents: 9900, flatFreightCents: 800 };
  const exceptions = [{ regionName: '新疆 / 西藏', freightCents: 2000 }];

  it('命中例外地区时使用例外运费，且标记 isExceptionRegion', () => {
    expect(buildFreight(config, '西藏拉萨市', exceptions).flatCents).toBe(2000);
    expect(buildFreight(config, '西藏拉萨市', exceptions).isExceptionRegion).toBe(true);
  });

  it('会员包邮时非例外地区运费为 0', () => {
    expect(buildFreight(config, '上海市', exceptions, true).flatCents).toBe(0);
  });

  it('普通地区默认使用固定运费', () => {
    expect(buildFreight(config, undefined, exceptions)).toMatchObject({
      flatCents: 800,
      isExceptionRegion: false,
      region: undefined,
    });
  });
});
