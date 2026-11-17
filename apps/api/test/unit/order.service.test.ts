import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrderService } from '../../src/modules/order/order.service';
import type { PrismaService } from '../../src/prisma/prisma.module';

function makeItem(index: number) {
  return {
    id: `item-${index}`,
    skuId: `sku-${index}`,
    title: `商品 ${index}`,
    specText: '500g',
    imageKey: null,
    priceCents: 1000,
    quantity: index,
    subtotalCents: 1000 * index,
    pointsCost: 0,
    isSeckill: false,
  };
}

function makeOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 'order-1',
    orderNo: 'SN202611170001',
    userId: 'user-1',
    status: 'PAID',
    orderType: 'NORMAL',
    pointsUsed: 0,
    fulfillmentType: 'PICKUP',
    storeId: 'store-1',
    pickupCode: '1234',
    pickupAt: null,
    pickupCodeExpiresAt: null,
    deliverySlot: null,
    payDeadlineAt: new Date('2026-11-17T10:00:00Z'),
    paidAt: new Date('2026-11-17T09:01:00Z'),
    shippedAt: null,
    createdAt: new Date('2026-11-17T09:00:00Z'),
    remark: null,
    addressSnapshot: { receiver: '测试', phone: '13900000000' },
    goodsCents: 2000,
    memberDiscountCents: 0,
    couponCents: 0,
    fullReductionCents: 0,
    freightCents: 0,
    payableCents: 2000,
    refundedCents: 0,
    items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4)],
    shipment: null,
    delivery: null,
    payments: [],
    store: { id: 'store-1', name: '测试门店' },
    pickupVerification: null,
    ...overrides,
  };
}

describe('OrderService', () => {
  let prisma: {
    order: { findMany: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn> };
  };
  let service: OrderService;

  beforeEach(() => {
    prisma = { order: { findMany: vi.fn(), findFirst: vi.fn() } };
    service = new OrderService(
      prisma as unknown as PrismaService,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  it('list 透传筛选条件并汇总商品件数', async () => {
    prisma.order.findMany.mockResolvedValue([makeOrder()]);

    const result = await service.list('user-1', 'PAID', 'NORMAL');

    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', status: 'PAID', orderType: 'NORMAL' },
        take: 50,
      }),
    );
    expect(result.items[0]).toMatchObject({
      id: 'order-1',
      itemCount: 10,
      orderType: 'NORMAL',
      pointsUsed: 0,
    });
    expect(result.items[0].items).toHaveLength(3);
  });

  it('list 不传筛选条件时不拼 status/orderType', async () => {
    prisma.order.findMany.mockResolvedValue([]);

    const result = await service.list('user-1');

    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
    expect(result.items).toEqual([]);
  });

  it('view 订单不存在时抛 404', async () => {
    prisma.order.findFirst.mockResolvedValue(null);

    await expect(service.view('missing', 'user-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'missing', userId: 'user-1' } }),
    );
  });

  it('view 输出门店、自提核销、物流与支付信息', async () => {
    prisma.order.findFirst.mockResolvedValue(
      makeOrder({
        shipment: {
          expressName: '顺丰',
          expressCode: 'SF',
          trackingNo: 'SF123',
          shippedAt: new Date('2026-11-17T12:00:00Z'),
        },
        delivery: {
          status: 'DELIVERED',
          courierName: '骑手',
          courierPhone: '13800000000',
          acceptedAt: null,
          deliveredAt: null,
          remark: null,
        },
        payments: [{ provider: 'MOCK', status: 'SUCCESS', outTradeNo: 'T1', paidAt: null }],
        pickupVerification: {
          method: 'CODE',
          verifiedBy: 'staff-1',
          verifiedAt: new Date('2026-11-17T13:00:00Z'),
          note: null,
        },
      }),
    );

    const detail = await service.view('order-1', 'user-1');

    expect(detail).toMatchObject({
      id: 'order-1',
      storeName: '测试门店',
      pickupVerifiedAt: new Date('2026-11-17T13:00:00Z'),
      pickupVerification: { method: 'CODE', verifiedBy: 'staff-1' },
      shipment: { expressName: '顺丰', trackingNo: 'SF123' },
      delivery: { status: 'DELIVERED', courierName: '骑手' },
      payments: [{ provider: 'MOCK', status: 'SUCCESS', outTradeNo: 'T1' }],
      amount: { payableCents: 2000 },
    });
  });

  it('view 无门店与可选取值缺失时返回 null', async () => {
    prisma.order.findFirst.mockResolvedValue(
      makeOrder({ store: null, shipment: null, delivery: null, pickupVerification: null }),
    );

    const detail = await service.view('order-1');

    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'order-1' } }),
    );
    expect(detail).toMatchObject({
      store: null,
      storeName: null,
      pickupVerification: null,
      pickupVerifiedAt: null,
      shipment: null,
      delivery: null,
    });
  });
});
