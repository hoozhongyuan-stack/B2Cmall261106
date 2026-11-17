/** 订单计价相关的纯函数：不访问数据库，便于单测与复用 */
import { calculateDeliveryFee, type OrderAmount } from '@shanye/shared';

import type { FullReductionMatch } from '../promotion/promotion.service';
import type { FulfillmentStore } from '../store/store-inventory.service';

export function pickFullReduction(
  candidates: FullReductionMatch[],
  normalAfterCouponCents: number,
): FullReductionMatch | null {
  const eligible = candidates
    .filter((item) => normalAfterCouponCents >= item.thresholdCents)
    .sort((a, b) => b.discountCents - a.discountCents || a.endAt.getTime() - b.endAt.getTime());
  return eligible[0] ?? null;
}

/** 配送费按会员折扣后商品金额判断满额免配送；会员包邮不参与 */
export function deliveryFeeFor(store: FulfillmentStore, amount: OrderAmount): number {
  return calculateDeliveryFee({
    goodsCents: amount.goodsCents - amount.memberDiscountCents,
    fixedFeeCents: store.deliveryFeeCents,
    freeThresholdCents: store.freeDeliveryThresholdCents,
  });
}

export function deliveryStoreView(store: FulfillmentStore) {
  return {
    id: store.id,
    name: store.name,
    phone: store.phone,
    region: store.region,
    address: store.address,
    deliverySlots: (store.deliverySlots as string[] | null) ?? [],
    deliveryCutoff: store.deliveryCutoff,
    maxOrdersPerSlot: store.maxOrdersPerSlot,
  };
}

export function buildFreight(
  config: { freeThresholdCents: number; flatFreightCents: number },
  region: string | undefined,
  exceptions: { regionName: string; freightCents: number }[],
  freeShipping = false,
) {
  // 地区例外优先于满额包邮：例外区域名可能写成「新疆 / 西藏」，按片段匹配
  const hit = region
    ? exceptions.find((e) =>
        e.regionName
          .split('/')
          .map((part) => part.trim())
          .filter(Boolean)
          .some((part) => region.includes(part)),
      )
    : undefined;

  return {
    freeThresholdCents: config.freeThresholdCents,
    // 会员卡包邮：非例外地区运费为 0；例外地区仍按例外运费
    flatCents: hit ? hit.freightCents : freeShipping ? 0 : config.flatFreightCents,
    isExceptionRegion: Boolean(hit),
    region,
  };
}
