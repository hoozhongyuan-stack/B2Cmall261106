# 工程质量加固任务清单

对应规格：`docs/specs/engineering-quality/spec.md`
状态：P0–P2（T1–T7）已完成并验证；CORS/Swagger/staging 已确认，剩余为服务器侧人工动作（见文末）。

## P0（建议先做）

- [x] T1 E2E 进入 CI 门禁
  - 文件：`.github/workflows/ci.yml`、`playwright.config.ts`、`e2e/admin-actions.spec.ts`
  - 动作：新增独立 `e2e` job（Postgres service、`prepare:types`、空库迁移、seed、Playwright chromium、`pnpm test:e2e`、失败上传 trace）；CI 用 Chromium、本地继续复用 Chrome；分支保护 required checks 增加 `e2e`
  - 验收：本地空库 `migrate reset + seed` 后全量 E2E **32 passed**；`admin-actions` 原先依赖本地残留订单/售后数据，已改为自建夹具（下单+支付+申请售后），并适配客户操作菜单
  - 依赖：无

- [x] T2 前端接入 openapi 生成类型
  - 文件：`packages/api-types/src/index.ts`、`openapi.yaml`、`apps/admin/src/pages/Orders.tsx`、`Products.tsx`、`CirclePosts.tsx`、`apps/miniapp/src/pages/circle/index.tsx`、`apps/miniapp/src/components/CirclePostCard.tsx`
  - 动作：新增 `ApiData<Path, Method>` 与 `DeepRequired` 推导助手；订单/商品/圈子列表行与响应改为由 `paths` 推导；补齐 `AdminOrderListItem.address` 与 `AdminProduct.subtitle` 的契约字段
  - 验收：临时把 `AdminOrderListItem.orderNo`、`CircleFeedPost.content` 改名后，admin typecheck 报 4 处、miniapp 报 2 处错误；还原后 `pnpm typecheck` 全绿
  - 依赖：无

## P1

- [x] T3 扩大覆盖率统计与阈值
  - 文件：`vitest.config.ts`、`apps/api/test/unit/{order,coupon,aftersale}.service.test.ts`、`packages/shared/test/{agreements,popupAd}.test.ts`
  - 动作：覆盖率纳入 `order`/`coupon`/`aftersale` 三个核心服务；shared 改为按目录阈值，服务按文件阈值（order/coupon 分支 100%，aftersale 82%）；补齐 shared 两个 0% 常量文件用例
  - 验收：临时删除 `order.service.ts` 的 `storeName` 分支后 `pnpm test:coverage` **exit=1**（分支 100% → 跌破）；还原后通过。单测由 115 → **135** 用例，shared 行覆盖 98.68%
  - 后续（T4 拆分后补齐）：`order.mapper.ts` / `order.pricing.ts` 纳入统计并各设 100% 阈值，新增 `order.pricing` 单测 9 例，单测总数 **144**，`order.service` 阈值按拆分后实测校准为 8/17/8（分支仍 100%）
  - 依赖：T2 可选

- [x] T4 拆分巨型文件
  - 文件：`order.service.ts`、`order.mapper.ts`、`order.pricing.ts`、`circle-interaction.service.ts`、`circle.mapper.ts`、`Stores.tsx`、`StoreDashboardModal.tsx`
  - 动作：订单响应映射与计价纯函数外移；圈子内容/评论映射外移；门店看板拆为独立展示组件
  - 验收：`pnpm test:contract` **158 passed**；`pnpm typecheck`、`pnpm lint` 全绿；行数 order 1106→945、circle 1187→1116、Stores 1004→889
  - 依赖：T3 建议先行以便回归

- [x] T5 生产配置收敛
  - 文件：`apps/api/src/main.ts`、`scripts/deploy-remote.sh`、`apps/api/.env.example`
  - 动作：生产默认关闭 Swagger（`SWAGGER_ENABLED=true` 可开）；CORS 生产改 `CORS_ORIGINS` 白名单，未配置则拒绝跨域；部署保留 `dist.prev`，健康检查 10 次重试，失败自动回滚并重启
  - 验收：本地 `NODE_ENV=production` 启动实测 `/api/docs` **404**；白名单 Origin 预检 204 且带 ACAO；非白名单预检 404 且无 ACAO
  - 依赖：无

## P2

- [x] T6 补齐静态规则
  - 文件：`eslint.config.mjs`、`scripts/check-miniapp-ui.mjs`、`apps/admin/src/styles/global.css`、`apps/admin/src/pages/{Orders,OrderDetail,AfterSales,AfterSaleDetail,CirclePosts}.tsx`、`apps/api/src/modules/{delivery/delivery.service,payment/payment.service,pickup/pickup.service,notification/notification.service,aftersale/aftersale.service}.ts`
  - 动作：状态比较覆盖 `!==`/`switch`/`includes`，值集合收敛为 shared 的 `ORDER_STATUS` + `AFTER_SALE_STATUS`；历史手写状态字面量逐处替换为枚举成员；CSS 检查纳入 `apps/admin/src`（后台为桌面端字号体系，只查裸色值），修掉 admin 两处裸色值；新增前端↔服务端跨层 import 限制（同时匹配 `apps/api/**` 与相对路径 `**/api/src/**`）；ESLint 忽略 `playwright-report/**`、`test-results/**`
  - 验收：`eslint --stdin` 四类探针均报错（`!==` / `switch` / `includes` / admin→api、api→admin、miniapp→api 相对路径 / `@prisma/client`）；admin CSS 探针（`#ffffff`）使 `check-miniapp-ui` exit=1；`pnpm lint`、`pnpm typecheck` 全绿
  - 遗留：圈子内容审核状态（`PENDING/PUBLISHED/REJECTED/HIDDEN`）尚无 shared 枚举，`CirclePosts` 暂以局部常量 `POST_STATUS_REJECTED` 收敛，后续如需前后端共用再抽 `CIRCLE_POST_STATUS`
  - 依赖：无

- [x] T7 迁移与门禁健壮性
  - 文件：`.github/workflows/ci.yml`、`scripts/check-migrations.mjs`（新增）、`apps/api/test/contract/global-setup.ts`
  - 动作：CI 增加 `prisma migrate diff --from-migrations --to-schema-datamodel --shadow-database-url --exit-code` 漂移检查（自带 `shanye_shadow` 建库）；新增破坏性迁移守卫脚本，删表/删列/改类型/重命名必须写 `-- destructive-change:` 与 `-- backup:`，只查相对基线新增或修改的迁移；TODO guard 基线改为 `github.event.pull_request.base.sha || github.event.before`（直推 main 用 push 前 commit，缺失时回退 `HEAD^`），checkout 改 `fetch-depth: 0`；契约测试缺少 `TEST_DATABASE_URL` 时直接抛错，不再静默跳过 reset
  - 验收：本地 `migrate diff` 对当前仓库输出 **No difference detected**（exit=0）；临时给 schema 加 `DriftProbe` 模型后 **exit=2**；临时新增含 `DROP TABLE` 的迁移，守卫 **exit=1** 并列出缺失注释，补上 `-- destructive-change` / `-- backup` 后 exit=0
  - 依赖：无

## 执行顺序建议

1. T1 + T2（补齐最上游的两处盲区）
2. T3 → T4（先有回归网，再动结构）
3. T5 + T6 + T7（运维与规则收口）

## 已确认（2026-11-17）与剩余人工动作

已按确认结论落地：

- 生产 `CORS_ORIGINS="https://car.aition.art"`：代码仍只读环境变量（`.env.example` 补充预发示例），多值写法 `a,b` 保留
- 生产 Swagger 默认关闭，`SWAGGER_ENABLED=true` 才挂载（仅内网查文档时显式开启）
- staging 独立环境：`scripts/deploy-remote.sh` 已参数化为 `DEPLOY_ENV/HOST/DIR/API_BASE/SERVICE/PORT`，新增 `pnpm deploy:staging`（`aition-staging` / `/opt/shanye-staging` / `shanye-api-staging` / 端口 3102 / `https://staging.car.aition.art`）与 `apps/api/.env.staging.example`（独立库 `shanye_staging`）

需要人工在服务器或外部平台完成的动作：

1. 生产服务器 `apps/api/.env` 增加 `CORS_ORIGINS="https://car.aition.art"`，确认未设置 `SWAGGER_ENABLED=true`
2. 创建 staging 数据库（如 `shanye_staging`）与独立账号，复制 `.env.staging.example` 为 staging 服务器上的 `apps/api/.env` 并填真实密码/JWT
3. 开通 `staging.car.aition.art` 的 DNS、证书与 nginx 反代（指向 `127.0.0.1:3102`）
4. 新建 systemd 单元 `shanye-api-staging`（端口 3102、工作目录 `/opt/shanye-staging`）
5. 本机 `~/.ssh/config` 增加 `aition-staging` 主机别名（可与生产同机不同目录/端口）
6. staging 首次部署前执行一次 `pnpm db:backup`（若需从生产导数据）并确认 `pnpm deploy:staging` 健康检查通过


每个任务完成后需回写本清单勾选状态，并在 `spec.md` 对应小节记录实际验证证据。
