import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CouponService } from '../../src/modules/coupon/coupon.service';
import type { PrismaService } from '../../src/prisma/prisma.module';

function makeCoupon(overrides: Record<string, unknown> = {}) {
  return {
    id: 'coupon-1',
    name: '满 100 减 10',
    type: 'FULL_REDUCTION',
    thresholdCents: 10000,
    faceValueCents: 1000,
    total: 10,
    claimed: 2,
    perLimit: 1,
    startAt: new Date('2026-11-01T00:00:00Z'),
    endAt: new Date('2026-12-01T00:00:00Z'),
    enabled: true,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    ...overrides,
  };
}

describe('CouponService', () => {
  let prisma: {
    coupon: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    couponClaim: {
      groupBy: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let service: CouponService;

  beforeEach(() => {
    prisma = {
      coupon: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
      couponClaim: {
        groupBy: vi.fn(),
        updateMany: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    };
    service = new CouponService(prisma as unknown as PrismaService);
  });

  it('listClaimable 计算剩余量与可领状态', async () => {
    prisma.coupon.findMany.mockResolvedValue([
      makeCoupon({ id: 'sold-out', claimed: 10 }),
      makeCoupon({ id: 'reached-limit' }),
      makeCoupon({ id: 'claimable', perLimit: 2 }),
    ]);
    prisma.couponClaim.groupBy.mockResolvedValue([
      { couponId: 'reached-limit', _count: { _all: 1 } },
      { couponId: 'claimable', _count: { _all: 1 } },
    ]);

    const result = await service.listClaimable('user-1');

    expect(result.items).toMatchObject([
      { id: 'sold-out', remaining: 0, claimedByMe: 0, canClaim: false },
      { id: 'reached-limit', remaining: 8, claimedByMe: 1, canClaim: false },
      { id: 'claimable', remaining: 8, claimedByMe: 1, canClaim: true },
    ]);
  });

  it('listMine 先惰性过期，再按状态筛选并返回计数', async () => {
    const claim = {
      id: 'claim-1',
      couponId: 'coupon-1',
      status: 'UNUSED',
      expiresAt: new Date(Date.now() + 86_400_000),
      usedAt: null,
      coupon: makeCoupon(),
    };
    prisma.couponClaim.updateMany.mockResolvedValue({ count: 0 });
    prisma.couponClaim.findMany.mockResolvedValue([claim]);
    prisma.couponClaim.groupBy.mockResolvedValue([
      { status: 'UNUSED', _count: { _all: 1 } },
    ]);

    const result = await service.listMine('user-1', 'UNUSED');

    expect(prisma.couponClaim.updateMany).toHaveBeenCalled();
    expect(prisma.couponClaim.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', status: 'UNUSED' } }),
    );
    expect(result.counts).toEqual([{ status: 'UNUSED', count: 1 }]);
    expect(result.items[0]).toMatchObject({ id: 'claim-1', name: '满 100 减 10' });
  });

  it('listMine 不传状态时不追加 status 条件', async () => {
    prisma.couponClaim.updateMany.mockResolvedValue({ count: 0 });
    prisma.couponClaim.findMany.mockResolvedValue([]);
    prisma.couponClaim.groupBy.mockResolvedValue([]);

    await service.listMine('user-1');

    expect(prisma.couponClaim.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
  });

  it('releaseForOrder 无占用券时返回 null', async () => {
    prisma.couponClaim.findFirst.mockResolvedValue(null);

    await expect(
      service.releaseForOrder({ couponClaim: prisma.couponClaim } as never, 'order-1'),
    ).resolves.toBeNull();
  });

  it('releaseForOrder 未过期退回 UNUSED，过期置 EXPIRED', async () => {
    prisma.couponClaim.findFirst
      .mockResolvedValueOnce({
        id: 'claim-1',
        status: 'USED',
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .mockResolvedValueOnce({
        id: 'claim-2',
        status: 'USED',
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      });

    await expect(
      service.releaseForOrder({ couponClaim: prisma.couponClaim } as never, 'order-1'),
    ).resolves.toEqual({ claimId: 'claim-1', returned: true });
    expect(prisma.couponClaim.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'UNUSED' }) }),
    );

    await expect(
      service.releaseForOrder({ couponClaim: prisma.couponClaim } as never, 'order-2'),
    ).resolves.toEqual({ claimId: 'claim-2', returned: false });
    expect(prisma.couponClaim.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'EXPIRED' }) }),
    );
  });

  it('toggleAdmin 券不存在时抛 404', async () => {
    prisma.coupon.findUnique.mockResolvedValue(null);

    await expect(service.toggleAdmin('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('toggleAdmin 反转启用状态', async () => {
    prisma.coupon.findUnique.mockResolvedValue(makeCoupon({ enabled: false }));
    prisma.coupon.update.mockResolvedValue(makeCoupon({ enabled: true }));

    await service.toggleAdmin('coupon-1');

    expect(prisma.coupon.update).toHaveBeenCalledWith({
      where: { id: 'coupon-1' },
      data: { enabled: true },
    });
  });
});
