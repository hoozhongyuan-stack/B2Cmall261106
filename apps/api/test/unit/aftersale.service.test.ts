import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AfterSaleService } from '../../src/modules/aftersale/aftersale.service';
import type { PrismaService } from '../../src/prisma/prisma.module';

function makeRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'as-1',
    afterSaleNo: 'AS202611170001',
    type: 'REFUND_ONLY',
    reason: '不想要了',
    description: null,
    evidenceJson: null,
    refundCents: 1000,
    status: 'APPLIED',
    rejectReason: null,
    buyerTrackingNo: null,
    createdAt: new Date('2026-11-17T09:00:00Z'),
    finishedAt: null,
    orderId: 'order-1',
    previousOrderStatus: 'PAID',
    order: { orderNo: 'SN202611170001', payableCents: 2000 },
    orderItem: { title: '普洱', specText: '500g', priceCents: 1000, quantity: 1 },
    refund: null,
    ...overrides,
  };
}

describe('AfterSaleService', () => {
  let prisma: {
    afterSale: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let service: AfterSaleService;

  beforeEach(() => {
    prisma = { afterSale: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() } };
    service = new AfterSaleService(
      prisma as unknown as PrismaService,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  it('listMine 映射订单、商品与退款信息', async () => {
    prisma.afterSale.findMany.mockResolvedValue([
      makeRecord({
        refund: {
          refundNo: 'RF1',
          status: 'SUCCESS',
          channelStatus: 'SUCCESS',
          refundedAt: new Date('2026-11-17T10:00:00Z'),
        },
      }),
      makeRecord({ id: 'as-2', order: null, orderItem: null, evidenceJson: ['a.jpg'] }),
    ]);

    const result = await service.listMine('user-1');

    expect(result.items[0]).toMatchObject({
      id: 'as-1',
      orderNo: 'SN202611170001',
      item: { title: '普洱', quantity: 1 },
      refund: { refundNo: 'RF1', status: 'SUCCESS' },
      evidence: [],
    });
    expect(result.items[1]).toMatchObject({
      id: 'as-2',
      orderNo: undefined,
      item: null,
      refund: null,
      evidence: ['a.jpg'],
    });
  });

  it('viewMine 售后单不存在时抛 404', async () => {
    prisma.afterSale.findFirst.mockResolvedValue(null);

    await expect(service.viewMine('user-1', 'missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('shipBack 状态不允许寄回时抛 409', async () => {
    prisma.afterSale.findFirst.mockResolvedValue(makeRecord({ status: 'REJECTED' }));

    await expect(service.shipBack('user-1', 'as-1', 'SF123')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('shipBack 待寄回状态写入快递单号', async () => {
    prisma.afterSale.findFirst.mockResolvedValue(makeRecord({ status: 'WAIT_BUYER_SHIP' }));
    prisma.afterSale.update.mockResolvedValue(makeRecord({ status: 'WAIT_SELLER_RECEIVE' }));

    await service.shipBack('user-1', 'as-1', 'SF123');

    expect(prisma.afterSale.update).toHaveBeenCalledWith({
      where: { id: 'as-1' },
      data: { status: 'WAIT_SELLER_RECEIVE', buyerTrackingNo: 'SF123' },
    });
  });
});
