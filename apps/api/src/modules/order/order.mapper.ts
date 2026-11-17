/**
 * 订单响应映射：纯数据转换，不访问数据库。
 * 提取自 OrderService，便于单测与复用（列表/详情/后台导出）。
 */

export interface OrderListRow {
  id: string;
  orderNo: string;
  status: string;
  orderType: string;
  pointsUsed: number;
  payableCents: number;
  createdAt: Date;
  payDeadlineAt: Date;
  items: {
    title: string;
    specText: string;
    imageKey: string | null;
    quantity: number;
    priceCents: number;
  }[];
}

export interface OrderDetailRow {
  id: string;
  orderNo: string;
  status: string;
  orderType: string;
  pointsUsed: number;
  fulfillmentType: string;
  storeId: string | null;
  pickupCode: string | null;
  pickupAt: Date | null;
  pickupCodeExpiresAt: Date | null;
  deliverySlot: string | null;
  payDeadlineAt: Date;
  paidAt: Date | null;
  shippedAt: Date | null;
  createdAt: Date;
  remark: string | null;
  addressSnapshot: unknown;
  goodsCents: number;
  memberDiscountCents: number;
  couponCents: number;
  fullReductionCents: number;
  freightCents: number;
  payableCents: number;
  refundedCents: number;
  items: {
    id: string;
    skuId: string;
    title: string;
    specText: string;
    imageKey: string | null;
    priceCents: number;
    quantity: number;
    subtotalCents: number;
    pointsCost: number;
    isSeckill: boolean;
  }[];
  shipment: {
    expressName: string;
    expressCode: string;
    trackingNo: string;
    shippedAt: Date | null;
  } | null;
  delivery: {
    status: string;
    courierName: string | null;
    courierPhone: string | null;
    acceptedAt: Date | null;
    deliveredAt: Date | null;
    remark: string | null;
  } | null;
  payments: { provider: string; status: string; outTradeNo: string; paidAt: Date | null }[];
  store: {
    id: string;
    name: string;
    phone: string | null;
    region: string;
    address: string;
    businessHours: unknown;
  } | null;
  pickupVerification: {
    method: string;
    verifiedBy: string | null;
    verifiedAt: Date;
    note: string | null;
  } | null;
}

export function toOrderListItem(order: OrderListRow) {
  return {
    id: order.id,
    orderNo: order.orderNo,
    status: order.status,
    orderType: order.orderType,
    pointsUsed: order.pointsUsed,
    payableCents: order.payableCents,
    createdAt: order.createdAt,
    payDeadlineAt: order.payDeadlineAt,
    itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
    items: order.items.slice(0, 3).map((i) => ({
      title: i.title,
      specText: i.specText,
      imageKey: i.imageKey,
      quantity: i.quantity,
      priceCents: i.priceCents,
    })),
  };
}

export function toOrderDetail(order: OrderDetailRow) {
  return {
    id: order.id,
    orderNo: order.orderNo,
    status: order.status,
    orderType: order.orderType,
    pointsUsed: order.pointsUsed,
    fulfillmentType: order.fulfillmentType,
    storeId: order.storeId,
    storeName: order.store?.name ?? null,
    store: order.store,
    pickupCode: order.pickupCode,
    pickupAt: order.pickupAt,
    pickupCodeExpiresAt: order.pickupCodeExpiresAt,
    deliverySlot: order.deliverySlot,
    pickupVerifiedAt: order.pickupVerification?.verifiedAt ?? null,
    pickupVerification: order.pickupVerification
      ? {
          method: order.pickupVerification.method,
          verifiedBy: order.pickupVerification.verifiedBy,
          verifiedAt: order.pickupVerification.verifiedAt,
          note: order.pickupVerification.note,
        }
      : null,
    payDeadlineAt: order.payDeadlineAt,
    paidAt: order.paidAt,
    shippedAt: order.shippedAt,
    createdAt: order.createdAt,
    remark: order.remark,
    address: order.addressSnapshot,
    amount: {
      goodsCents: order.goodsCents,
      memberDiscountCents: order.memberDiscountCents,
      couponCents: order.couponCents,
      fullReductionCents: order.fullReductionCents,
      freightCents: order.freightCents,
      payableCents: order.payableCents,
      refundedCents: order.refundedCents,
    },
    items: order.items.map((i) => ({
      id: i.id,
      skuId: i.skuId,
      title: i.title,
      specText: i.specText,
      imageKey: i.imageKey,
      priceCents: i.priceCents,
      quantity: i.quantity,
      subtotalCents: i.subtotalCents,
      pointsCost: i.pointsCost,
      isSeckill: i.isSeckill,
    })),
    shipment: order.shipment
      ? {
          expressName: order.shipment.expressName,
          expressCode: order.shipment.expressCode,
          trackingNo: order.shipment.trackingNo,
          shippedAt: order.shipment.shippedAt,
        }
      : null,
    delivery: order.delivery
      ? {
          status: order.delivery.status,
          courierName: order.delivery.courierName,
          courierPhone: order.delivery.courierPhone,
          acceptedAt: order.delivery.acceptedAt,
          deliveredAt: order.delivery.deliveredAt,
          remark: order.delivery.remark,
        }
      : null,
    payments: order.payments.map((p) => ({
      provider: p.provider,
      status: p.status,
      outTradeNo: p.outTradeNo,
      paidAt: p.paidAt,
    })),
  };
}
