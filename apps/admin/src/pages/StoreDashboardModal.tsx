import { money } from '../api/client';
import { Button, Card, Modal, Stat } from '../components/ui';

export interface StoreDashboard {
  store: { id: string; name: string; status: string };
  range: { start: string; end: string };
  today: {
    paidOrders: number;
    gmvCents: number;
    refundOrders: number;
    refundCents: number;
  };
  pending: { pickupOrders: number; deliveryOrders: number };
  delivery: {
    avgAcceptMinutes: number | null;
    avgDeliverMinutes: number | null;
    overdueCount: number;
  };
  stock: {
    warningCount: number;
    warnings: {
      skuId: string;
      code: string;
      title: string;
      available: number;
      safetyStock: number;
    }[];
  };
}

interface Props {
  open: boolean;
  storeName?: string;
  loading: boolean;
  dashboard: StoreDashboard | null;
  onClose: () => void;
}

/** 门店看板：纯展示，数据由门店列表页按需拉取 */
export function StoreDashboardModal({ open, storeName, loading, dashboard, onClose }: Props) {
  return (
    <Modal
      open={open}
      wide
      title={`门店看板${storeName ? ` · ${storeName}` : ''}`}
      onClose={onClose}
      footer={
        <Button variant="plain" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {loading && <div className="table-loading">加载中…</div>}
      {!loading && dashboard && (
        <>
          <div className="grid grid-3">
            <Stat label="今日支付订单" value={dashboard.today.paidOrders} />
            <Stat label="今日营业额" value={money(dashboard.today.gmvCents)} tone="brand" />
            <Stat
              label="今日退款"
              value={money(dashboard.today.refundCents)}
              hint={`${dashboard.today.refundOrders} 笔`}
              tone="warn"
            />
            <Stat label="待自提" value={dashboard.pending.pickupOrders} />
            <Stat label="待配送" value={dashboard.pending.deliveryOrders} />
            <Stat
              label="平均接单时长"
              value={
                dashboard.delivery.avgAcceptMinutes === null
                  ? '—'
                  : `${dashboard.delivery.avgAcceptMinutes} 分钟`
              }
              hint="今日已接单配送单"
            />
            <Stat
              label="平均送达时长"
              value={
                dashboard.delivery.avgDeliverMinutes === null
                  ? '—'
                  : `${dashboard.delivery.avgDeliverMinutes} 分钟`
              }
              hint="接单到送达"
            />
            <Stat
              label="超时配送单"
              value={dashboard.delivery.overdueCount}
              tone={dashboard.delivery.overdueCount > 0 ? 'warn' : 'ok'}
              hint="待接单超 15 分钟 / 配送中超 60 分钟"
            />
            <Stat
              label="库存预警"
              value={dashboard.stock.warningCount}
              tone={dashboard.stock.warningCount > 0 ? 'warn' : 'ok'}
            />
          </div>
          <Card title="库存预警">
            {!dashboard.stock.warnings.length ? (
              <div className="empty">暂无库存预警</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>商品 / SKU</th>
                      <th style={{ textAlign: 'right' }}>可售</th>
                      <th style={{ textAlign: 'right' }}>安全库存</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.stock.warnings.map((warning) => (
                      <tr key={warning.skuId}>
                        <td>
                          <div>{warning.title}</div>
                          <div className="small muted mono">{warning.code}</div>
                        </td>
                        <td style={{ textAlign: 'right' }} className="mono">
                          {warning.available}
                        </td>
                        <td style={{ textAlign: 'right' }} className="mono">
                          {warning.safetyStock}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </Modal>
  );
}
