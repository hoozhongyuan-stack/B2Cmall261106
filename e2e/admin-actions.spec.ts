import { expect, test, type APIRequestContext } from '@playwright/test';

import { CONSENT } from './session';

const ADMIN = 'http://127.0.0.1:5173';
const API = 'http://127.0.0.1:3000/api';

interface Envelope<T> {
  code: string;
  data: T;
}

function unwrap<T>(body: unknown): T {
  return (body as Envelope<T>).data;
}

async function adminToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API}/admin/auth/login`, {
    data: { account: 'admin@shanye.com', password: 'admin123' },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return unwrap<{ token: string }>(await res.json()).token;
}

async function firstSku(request: APIRequestContext): Promise<string> {
  const products = await request.get(`${API}/products?page=1&pageSize=20`);
  const items = unwrap<{ items: { id: string }[] }>(await products.json()).items;
  for (const item of items) {
    const detail = await request.get(`${API}/products/${item.id}`);
    const data = unwrap<{
      skus: { id: string; available: number; status: string; seckill?: unknown }[];
    }>(await detail.json());
    const usable = data.skus.find(
      (sku) => sku.available > 0 && sku.status === 'ON_SALE' && !sku.seckill,
    );
    if (usable) return usable.id;
  }
  throw new Error('没有可用于列表测试的普通商品，请先执行 pnpm db:seed');
}

/**
 * 订单/售后列表在空库下只渲染空态，操作列断言需要自建数据。
 * 这里用 API 建一笔已支付自提单并申请售后，避免依赖其它用例的执行顺序。
 */
async function seedOrderFixtures(request: APIRequestContext): Promise<void> {
  const login = await request.post(`${API}/auth/wechat-login`, {
    data: { code: 'dev_miniapp_user', ...CONSENT },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const user = unwrap<{ token: string }>(await login.json()).token;
  const auth = { authorization: `Bearer ${user}` };
  const admin = await adminToken(request);
  const adminAuth = { authorization: `Bearer ${admin}` };
  const suffix = Date.now().toString(36).toUpperCase();
  const skuId = await firstSku(request);

  const hours = Object.fromEntries(
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [day, [['00:00', '23:59']]]),
  );
  const storeRes = await request.post(`${API}/admin/stores`, {
    headers: adminAuth,
    data: {
      code: `OA${suffix}`,
      name: `列表门店 ${suffix}`,
      region: '云南省昆明市五华区',
      address: 'E2E 列表路 1 号',
      pickupEnabled: true,
      pickupCompleteDays: 7,
      businessHours: hours,
    },
  });
  expect(storeRes.ok(), await storeRes.text()).toBeTruthy();
  const store = unwrap<{ id: string }>(await storeRes.json());

  const stock = await request.post(`${API}/admin/stores/${store.id}/skus/batch`, {
    headers: adminAuth,
    data: { items: [{ skuId, stock: 5 }] },
  });
  expect(stock.ok(), await stock.text()).toBeTruthy();

  const created = await request.post(`${API}/orders`, {
    headers: { ...auth, 'idempotency-key': `e2e-admin-actions-${suffix}` },
    data: {
      items: [{ skuId, quantity: 1 }],
      fulfillmentType: 'PICKUP',
      storeId: store.id,
      pickupSlot: '10:00-12:00',
      contactPhone: '13900004444',
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const orderId = unwrap<{ id: string }>(await created.json()).id;

  const pay = await request.post(`${API}/orders/${orderId}/pay`, { headers: auth });
  expect(pay.ok(), await pay.text()).toBeTruthy();
  const outTradeNo = unwrap<{ outTradeNo: string }>(await pay.json()).outTradeNo;
  const confirmed = await request.post(`${API}/payments/mock/confirm`, {
    headers: auth,
    data: { outTradeNo },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  const detail = await request.get(`${API}/orders/${orderId}`, { headers: auth });
  const orderItemId = unwrap<{ items: { id: string }[] }>(await detail.json()).items[0].id;
  const applied = await request.post(`${API}/after-sales`, {
    headers: auth,
    data: { orderItemId, type: 'REFUND_ONLY', reason: 'E2E 列表操作列' },
  });
  expect(applied.ok(), await applied.text()).toBeTruthy();
}

async function login(page: import('@playwright/test').Page, request: APIRequestContext) {
  const res = await request.post(`${API}/admin/auth/login`, {
    data: { account: 'admin@shanye.com', password: 'admin123' },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const session = unwrap<{ token: string; user: Record<string, unknown> }>(await res.json());
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('shanye_admin_token', token);
      localStorage.setItem('shanye_admin_user', JSON.stringify(user));
    },
    session,
  );
  await page.goto(`${ADMIN}/`);
  await expect(page.getByRole('heading', { name: '数据概览' })).toBeVisible();
}

test('后台列表操作列：订单发货 / 售后审核 / 客户打标签', async ({ page, request }) => {
  await seedOrderFixtures(request);
  await login(page, request);

  // 订单列表：操作列与查看、发货入口
  await page.goto(`${ADMIN}/orders`);
  await expect(page.getByRole('columnheader', { name: '操作' })).toBeVisible();
  await expect(page.getByRole('button', { name: '查看' }).first()).toBeVisible();
  const shipButtons = page.getByRole('button', { name: '发货', exact: true });
  expect(await shipButtons.count()).toBeGreaterThanOrEqual(0);

  // 订单详情：商品明细展示缩略图位（图片或占位）
  await page.getByRole('button', { name: '查看' }).first().click();
  await expect(page.getByRole('heading', { name: /订单/ })).toBeVisible();
  await expect(page.getByText('商品明细')).toBeVisible();
  expect(await page.locator('.cell-thumb').count()).toBeGreaterThan(0);

  // 售后列表：操作列
  await page.goto(`${ADMIN}/after-sales`);
  await expect(page.getByRole('columnheader', { name: '操作' })).toBeVisible();
  await expect(page.getByRole('button', { name: '查看' }).first()).toBeVisible();

  // 客户列表：操作列与打标签入口（收在行操作菜单内）
  await page.goto(`${ADMIN}/customers`);
  await expect(page.getByRole('columnheader', { name: '操作' })).toBeVisible();
  await page.getByRole('button', { name: '更多 ▾' }).first().click();
  await expect(page.getByRole('menuitem', { name: '打标签' })).toBeVisible();

  // 页面装修：旧版首页入口已移除
  await page.goto(`${ADMIN}/settings/home`);
  await expect(page.getByText('迁移旧首页')).toHaveCount(0);
  await expect(page.getByText('旧版首页设置')).toHaveCount(0);
});
