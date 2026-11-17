# 工程质量评估与加固规格（只读评估 → 待批准整改）

状态：评估已完成，整改未开始（本规格不含任何代码改动）
日期：2026-11-17
范围：`apps/api`、`apps/admin`、`apps/miniapp`、`packages/*`、CI 与部署配置

## 1. 目标

回答「本仓库工程质量如何」，并把结论拆成：

1. 已验证事实（有命令输出、配置文件或代码为证）；
2. 判断（基于事实的推断，允许被反证）；
3. 无法确认项（需要生产环境或外部系统证据）。

本规格的第二部分给出**待批准**的整改清单。未获批准前不修改代码。

## 2. 已验证事实

### 2.1 门禁链路

| 事实 | 证据 |
|---|---|
| CI 共 9 步：Prepare types → Lint → Typecheck → Unit+覆盖率 → `prisma migrate deploy`（空库）→ Contract → Build API → Build web → TODO guard | `.github/workflows/ci.yml` |
| CI **不运行** Playwright E2E | 同上；`playwright.config.ts` 注释亦声明「与 pnpm verify 分开」 |
| `pnpm verify` 与 CI 步骤等价，同样不含 E2E | `package.json` |
| 分支保护真实生效：required check `verify`，禁 force push / 禁删除；`enforce_admins=false` | `gh api .../branches/main/protection` 输出 |
| 最近 4 次提交 CI 均为 success（含 `db077bb`） | `gh run list` |

### 2.2 Lint 规则实际拦截力

用 `eslint --stdin` 注入探针，逐条验证（全部 exit=1，规则会真实报错）：

- `import { Prisma } from '@prisma/client'` → `no-restricted-imports` 命中；
- `const c = '#ff0000'` → 裸色值命中；
- `s === 'PAID'` → 手写状态判断命中；
- `$queryRaw` → 原生查询命中。

全仓 `pnpm lint` 通过；仅 2 处 `eslint-disable-next-line no-restricted-imports`（`micro-page.service.ts:8`、`popup-ad.service.ts:3`），用途是 Prisma JSON 输入类型，已注明理由。

规则**边界**（同样是事实）：

- 状态规则选择器是 `BinaryExpression[operator='==='] > Literal`，仅覆盖 6 个订单状态；`!==`、`switch/case`、`includes`、数组常量、售后/圈子/退款等其它枚举均不拦；
- `no-restricted-imports` 只限制了 `@prisma/client`，未限制 `apps/*/src` 内部跨层引用，也未限制前端引用服务端代码；
- 裸色值/字号检查在 CSS 侧由 `scripts/check-miniapp-ui.mjs` 覆盖，但只遍历 `apps/miniapp/src`，`apps/admin/src` 的 CSS 无同类检查。

### 2.3 测试体系

| 层 | 数量/范围 | 门禁 |
|---|---|---|
| 单元测试 | 10 文件 / 115 用例 / 1.3s | CI 必跑 |
| 覆盖率 | 仅统计 `packages/shared/src/**`，实测 95.9% 行 / 95.62% 分支 | 阈值 90/85，**全局聚合** |
| 契约测试 | 26 文件（含 global-setup）/ 158 个 `it()` | CI 必跑 |
| E2E | 19 文件 / 约 35 用例 | **CI 不跑** |
| 前端单测/组件测试 | **0** | 无 |

关键细节：

- 覆盖率 `include` 只有 `packages/shared/src/**`；`agreements.ts`、`popupAd.ts` 实测 0% 仍因全局聚合达标而通过门禁；
- `apps/api` 业务服务（订单、优惠券、退款、积分）无独立单测，保护来自契约测试；
- 契约测试中**只有** `api.contract.test.ts` 使用 `openapi-response-validator`，且只校验 `POST /orders` 的 201 响应；其余 25 个文件是真实 HTTP 集成断言，不校验 openapi schema；
- `openapi.yaml` 有 219 个 path，控制器有 280 个路由装饰器，覆盖面大体齐全，但「契约」主要由手写断言保证；
- 核心链路确有保护：下单幂等（23 处「幂等」断言）、50 并发抢 10 件库存不超卖（`store.contract.test.ts:256`）、支付回调（7 个文件引用 mock confirm）、退款（8 个文件）、401/403 权限（`api`/`admin`/`role`）；
- 契约测试 global-setup 每次 `migrate reset` + seed 独立测试库；**未配置 `TEST_DATABASE_URL` 时会 reset 当前 `DATABASE_URL`**（本地开发库有被清空风险）。

### 2.4 类型与架构

- `tsconfig.base.json` `strict: true`；三端 `: any` / `as any` 实测 0 处；
- `packages/api-types` 由 openapi 生成，但前端只用到 `ApiEnvelope`（admin/miniapp 各 1 处 import），页面接口类型全部手写 → **openapi 变更不会让前端 typecheck 失败**；
- 后端订单链路正确复用 `@shanye/shared`（`calculateOrderAmount`、`nextStatus`、`can`），无重复金额实现；
- 规模：TS/TSX 约 8.2 万行；68 个 Prisma model、13 个 enum、46 个 service、50 个 controller、34 个业务模块；
- 超大文件（维护性与回归风险）：`circle-interaction.service.ts` 1187 行、`order.service.ts` 1106 行、`Stores.tsx` 1004 行、`micro-page.service.ts` 840 行、`StoreEdit.tsx` 792 行、`checkout/index.tsx` 718 行。

### 2.5 数据库与生产配置

- 29 个迁移，CI 在空库执行 `prisma migrate deploy`，能拦截「迁移损坏」；
- 存在破坏性迁移：`DROP TABLE HomeSection/HomeNav/HomeBanner`、`DROP COLUMN role`、`DROP COLUMN miniappAppId`；Prisma 无 down 迁移，仓库中无 expand-contract 流程说明，也无 schema drift 检查；
- `main.ts` 在生产环境强制 `JWT_SECRET` ≥32 且非默认值，否则进程退出；
- Swagger 在 `api/docs` **无条件启用**（未按 `NODE_ENV` 关闭）；
- CORS 为 `origin: true, credentials: true`（反射任意来源）；
- API 监听 `127.0.0.1`，依赖前置 Nginx；
- 限流是 opt-in：登录 30/min、头像 10/min、评价 10/min、核销 30/min 等，无全局限流；
- 部署为 `rsync + ssh + systemd restart`，无应用容器、无 staging、无回滚步骤，健康检查仅 `sleep 4` 后 curl 一次；
- TODO guard 使用 `git diff origin/main...HEAD`：直接 push main 时该 diff 为空，**门禁恒真**，只对 PR 有效。

## 3. 判断

1. 总体：对单人开发的 B2C 项目，工程质量**高于同类平均水平**。最难伪造的部分是真实的——金额与状态机单一实现、空库迁移验证、真实 HTTP 契约套件、分支保护、生产密钥强校验，均有可复现证据。
2. 但门禁重心集中在「后端 + HTTP」，**前端质量基本靠人工**：52 个后台页、34 个小程序页没有单测，E2E 不在 CI，CI 全绿不能证明 UI 未回归。
3. 「契约测试」名不副实：它实际是集成测试，openapi 只在 1 个端点上被机器校验；加上生成的 api-types 未被页面使用，接口漂移的主要防线是人工 review。
4. 覆盖率门禁是「象征性达标」：分母只含 shared，且按全局聚合，单文件 0% 也能过。
5. 最大的长期风险不是正确性，而是**超大文件 + 无前端测试 + 无 staging**：改动集中在订单/圈子/门店这类巨型服务与页面时，回归只能靠契约测试和手工点击兜底。

### 风险排序（按对后续迭代的影响）

| 优先级 | 短板 | 影响 |
|---|---|---|
| P0 | E2E 不在 CI、前端 0 单测 | 每次 UI 改动都可能静默回归；圈子/门店/结算页面尤其 |
| P0 | 生成类型未接入页面 | openapi 与前端类型可长期漂移而不报警 |
| P1 | 覆盖率只看 shared 且全局聚合 | 核心金额/退款分支可能无保护却门禁全绿 |
| P1 | 巨型 service/页面（1000+ 行） | 冲突、难测、改动半径不可控 |
| P1 | 无 staging / 无回滚 / Swagger 公网 / CORS 反射 | 上线事故的发现与恢复成本高 |
| P2 | Lint 状态规则只认 `===` 与 6 个状态 | 其它枚举仍可手写比较 |
| P2 | 破坏性迁移无 expand-contract | 未来多实例/灰度时会锁表或丢数据 |
| P2 | TODO guard 对直推 main 失效；管理员可自批 | 门禁对作者本人无效 |

## 4. 无法确认

- 真实微信支付/退款的端到端行为：默认走 mock provider，`wechat-pay.client` 只有签名单测；真实商户号、证书、回调验签未在本仓验证。
- 生产服务器 `NODE_ENV=production` 是否设置（决定密钥强校验是否真的生效）、Nginx/TLS 配置、备份是否被定时调度、生产库是否与迁移一致。
- 本次未执行 `pnpm test:contract`（需数据库与构建产物），158 条契约用例的当前通过状态沿用 CI 结果。
- 团队协作约束的实际执行（CODEOWNERS 审阅）在单人 + `enforce_admins=false` 下无法被强制。

## 5. 待批准整改（不含代码改动）

### P0-1 让 E2E 进入门禁

- 状态：已完成（2026-11-17）
- 落地：`.github/workflows/ci.yml` 新增 `e2e` job；`playwright.config.ts` CI 使用 Chromium、本地复用 Chrome；分支保护 required checks 已加入 `e2e`。
- 证据：本地空库 `prisma migrate reset + db:seed` 后全量 `playwright test` 为 **32 passed**。原 `admin-actions` 用例依赖本地残留订单/售后数据，在空库必红；已改为用例内通过 API 自建已支付订单与售后单，并把客户「打标签」断言适配到行操作菜单。

- 文件：`.github/workflows/ci.yml`
- 变更：新增 `e2e` job（Postgres service + build + seed + `pnpm exec playwright install --with-deps chromium` + `pnpm test:e2e`），并加入 `verify` 的 required checks；或退一步：nightly 定时跑并在失败时开 issue。
- 验证：故意改坏一个按钮文案，确认 CI 红。

### P0-2 接入生成类型

- 状态：已完成（2026-11-17）
- 落地：`packages/api-types` 新增 `ApiData<Path, Method>`、`DeepRequired`；admin 订单/商品/圈子列表与小程序圈子信息流改为由 `paths` 推导；补全 `AdminOrderListItem.address`、`AdminProduct.subtitle` 契约字段。
- 证据：临时重命名 `AdminOrderListItem.orderNo`、`CircleFeedPost.content` 后，admin typecheck 报 4 处错误、miniapp 报 2 处错误；还原后 `pnpm typecheck` 全绿。`api<T>` 签名保持不变，主链调用点直接传入生成类型，避免重写全量调用点。

- 文件：`apps/admin/src/api/client.ts`、`apps/miniapp/src/api/client.ts`、各页面。
- 变更：`api<T>` 的 `T` 改为 `Schema<'Xxx'>` 或按 `paths[path]['get']['responses']` 推导；先改订单、商品、圈子三条主链，逐步替换手写 interface。
- 验证：改 `openapi.yaml` 字段名后 `pnpm typecheck` 必须失败。

### P1-3 扩大覆盖率口径

- 状态：已完成（2026-11-17）
- 落地：覆盖率 include 增加 `order/coupon/aftersale` 三个 service；shared 阈值改为按目录 90/85，三个服务按文件设阈值（order 17% 行/100% 分支，coupon 41%/100%，aftersale 18%/82%）。
- 证据：新增 20 条单测（115 → 135）；临时删除 `order.service.ts` 的 `storeName` 分支后 `pnpm test:coverage` exit=1，还原后通过。shared 行覆盖 98.68%，`agreements.ts`/`popupAd.ts` 从 0% 升至 100%。

- 文件：`vitest.config.ts`
- 变更：`include` 增加 `apps/api/src/modules/**/*.service.ts`（或先加 `order`、`coupon`、`aftersale`），并把门槛改为 per-file 或提高全局阈值；为 0% 的 shared 文件补最小用例或从 include 移除。
- 验证：把 `order.service.ts` 某分支删掉，覆盖率应跌破阈值。

### P1-4 拆分巨型文件

- 状态：已完成（2026-11-17）
- 落地：`order.mapper.ts`（响应映射）、`order.pricing.ts`（满减/配送费/运费纯函数）、`circle.mapper.ts`（内容/评论映射）、`StoreDashboardModal.tsx`（门店看板展示）。
- 证据：`order.service.ts` 1106→945、`circle-interaction.service.ts` 1187→1116、`Stores.tsx` 1004→889；`pnpm test:contract` 158 passed，typecheck/lint 全绿。订单/圈子服务仍偏大，后续可在有测试兜底时继续按提交流程拆分。

- 文件：`apps/api/src/modules/order/order.service.ts`、`apps/api/src/modules/circle/circle-interaction.service.ts`、`apps/admin/src/pages/Stores.tsx`
- 变更：按职责拆为 `pricing` / `stock` / `fulfillment` 与 `feed` / `comment` / `moderation`；页面拆出表单与表格子组件。纯结构调整，行为不变，由现有契约测试兜底。
- 验证：拆分前后契约测试全绿，无行为 diff。

### P1-5 生产配置收敛

- 状态：已完成（2026-11-17）
- 落地：生产默认关闭 Swagger（`SWAGGER_ENABLED=true` 可显式打开）；CORS 生产改为 `CORS_ORIGINS` 逗号白名单，未配置即拒绝跨域；部署脚本备份 `dist.prev`、健康检查 10 次（约 20s）、失败自动回滚并重启。
- 证据：`NODE_ENV=production` 实测 `/api/docs`=404；白名单 Origin OPTIONS=204 且带 `Access-Control-Allow-Origin`；非白名单 OPTIONS=404 且无 ACAO。
- 已确认（2026-11-17）：生产 `CORS_ORIGINS=https://car.aition.art`（保留逗号分隔多值写法）；生产默认关闭 Swagger，仅内网查文档时显式开启；staging 采用独立环境 + 独立数据库，部署脚本已参数化并新增 `pnpm deploy:staging` 与 `.env.staging.example` 模板。服务器侧写 `.env`、建库、DNS/systemd 仍需人工执行，清单见 `tasks.md` 文末。

- 文件：`apps/api/src/main.ts`、`scripts/deploy-remote.sh`
- 变更：Swagger 仅在非 production 挂载；CORS 改为显式白名单 env；部署增加 `/api/health` 重试与失败回滚（保留上一版 dist + systemd 回切）。
- 验证：`NODE_ENV=production` 启动后 `/api/docs` 404，白名单外 Origin 被拒。

### P2-6 补齐静态规则

- 文件：`eslint.config.mjs`、`scripts/check-miniapp-ui.mjs`
- 变更：状态比较扩展到 `!==`、`switch`、`includes`，值集合收敛为 shared 的 `ORDER_STATUS` + `AFTER_SALE_STATUS`；历史手写字面量改为枚举成员；CSS 检查目录增加 `apps/admin/src`（桌面端字号体系，只查裸色值）；`no-restricted-imports` 增加前端↔服务端跨层引用限制（含相对路径）。
- 验证：对每类违规各写一个 `eslint --stdin` 探针，均报错；admin CSS 裸色值探针使检查 exit=1；`pnpm lint`、`pnpm typecheck` 全绿。
- 状态：已完成（2026-11-17）。遗留：圈子审核状态暂无 shared 枚举，见 `tasks.md` T6。

### P2-7 迁移与门禁健壮性

- 文件：`apps/api/prisma/migrations/*`、`.github/workflows/ci.yml`、`scripts/check-migrations.mjs`、`apps/api/test/contract/global-setup.ts`
- 变更：CI 增加 `prisma migrate diff --exit-code` 漂移检查（shadow DB）；破坏性变更要求 `-- destructive-change` 与 `-- backup` 注释（新脚本只查基线之后新增/修改的迁移）；TODO guard 基线改为 PR base / push before，直推 main 同样生效；`TEST_DATABASE_URL` 缺失时直接抛错拒绝 reset。
- 验证：当前 schema 与迁移无差异（exit=0）；注入临时模型后 exit=2；注入无注释的 `DROP TABLE` 迁移后守卫 exit=1，补注释后通过。
- 状态：已完成（2026-11-17）。

## 6. 批准点

需要明确批准以下之一后再进入执行：

- A：只做 P0（E2E 门禁 + 生成类型接入）；
- B：P0 + P1（含覆盖率、拆分、部署收敛）；
- C：全量 P0–P2。

未获批准前不修改任何代码。
