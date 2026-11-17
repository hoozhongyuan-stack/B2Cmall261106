import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/test/**/*.test.ts', 'apps/api/test/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: [
        'packages/shared/src/**/*.ts',
        'apps/api/src/modules/order/order.service.ts',
        'apps/api/src/modules/order/order.mapper.ts',
        'apps/api/src/modules/order/order.pricing.ts',
        'apps/api/src/modules/coupon/coupon.service.ts',
        'apps/api/src/modules/aftersale/aftersale.service.ts',
      ],
      thresholds: {
        'packages/shared/src/**/*.ts': {
          lines: 90,
          functions: 90,
          statements: 90,
          branches: 85,
        },
        // 核心服务按文件设阈值：新增未覆盖分支会立即跌破，防止「全局聚合达标」
        // T4 把映射/计价抽成纯函数后，order.service 只剩编排逻辑（list/view 已覆盖）
        'apps/api/src/modules/order/order.service.ts': {
          lines: 8,
          functions: 17,
          statements: 8,
          branches: 100,
        },
        'apps/api/src/modules/order/order.mapper.ts': {
          lines: 100,
          functions: 100,
          statements: 100,
          branches: 100,
        },
        'apps/api/src/modules/order/order.pricing.ts': {
          lines: 100,
          functions: 100,
          statements: 100,
          branches: 100,
        },
        'apps/api/src/modules/coupon/coupon.service.ts': {
          lines: 41,
          functions: 48,
          statements: 41,
          branches: 100,
        },
        'apps/api/src/modules/aftersale/aftersale.service.ts': {
          lines: 18,
          functions: 35,
          statements: 18,
          branches: 82,
        },
      },
      reporter: ['text', 'lcov'],
    },
  },
});
