'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Btn,
  Empty,
  ScreenFrame,
  ScreenHeader,
  Tag,
  WorkLanes,
  type Lane,
} from '@/components/kit'
import { LSX_STATUS } from '@/lib/lsx-status'
import type { LsxStatus } from '@/modules/dept/production/production.schema'
import type { TienDoLenh } from '@/modules/core/exec/tien-do-lenh.service'
import { CHU_NGAY, ConLai, duongTheoNgay, ngayGon, so, Vuong } from '../chung'
import { BangDon, TheDon } from './don-mua'
import { BangGiaCong, TheGiaCong } from './gia-cong'
import { BangMa, TheMa } from './san-pham'

/**
 * TIẾN ĐỘ MỘT LỆNH — Ban Giám đốc: hạn và chỗ vướng ở đầu, rồi ba tab
 * Theo sản phẩm · Gia công · Đơn mua chờ về. Máy tính là bảng, điện thoại là thẻ.
 * Số và kết luận từ `tienDoLenhService` + `lib/gd-tien-do-lenh`; màn chỉ bày.
 */
type Tab = 'sp' | 'gc' | 'po'

export function TienDoScreen({ lenh }: { lenh: TienDoLenh }) {
  const [tab, setTab] = useState<Tab>('sp')
  const lanes = [
    { id: 'sp', label: 'Sản phẩm', rows: lenh.ma },
    { id: 'gc', label: 'Gia công', rows: lenh.gia_cong },
    { id: 'po', label: 'Đơn mua', rows: lenh.don },
  ] as Lane<unknown>[]
  const dangMo = lenh.status === 'approved' || lenh.status === 'in_progress'
  const oGc = lenh.gia_cong
    .filter((g) => g.o_diem > 0)
    .reduce<Record<string, number>>(
      (a, g) => ({ ...a, [g.don_vi]: (a[g.don_vi] ?? 0) + g.o_diem }),
      {},
    )
  const rong = lanes.find((l) => l.id === tab)!.rows.length === 0

  return (
    <ScreenFrame>
      <ScreenHeader
        compact
        eyebrow="Tiến độ lệnh"
        title={lenh.code}
        status={
          !dangMo && (
            <Tag>{LSX_STATUS[lenh.status as LsxStatus]?.label ?? lenh.status}</Tag>
          )
        }
        facts={[
          ...(lenh.khach && !lenh.code.toLowerCase().includes(lenh.khach.toLowerCase())
            ? [{ label: 'Khách', value: <span className={CHU_NGAY}>{lenh.khach}</span> }]
            : []),
          {
            label: 'Hạn xuất',
            value: (
              <>
                <span className={CHU_NGAY}>
                  {lenh.han ? ngayGon(lenh.han, lenh.today) : 'chưa có'}
                </span>
                {dangMo && lenh.han && (
                  <>
                    {' '}
                    <ConLai con={lenh.con} />
                  </>
                )}
              </>
            ),
          },
          ...Object.entries(oGc).map(([dv, n]) => ({
            label: 'Ở gia công',
            value: `${so(n)} ${dv}`,
          })),
        ]}
        actions={
          <>
            <Btn icon="quayLai" href="/exec/production">
              Danh sách
            </Btn>
            <Btn icon="lich" href={duongTheoNgay({ lenh: lenh.id })}>
              Theo ngày
            </Btn>
            <Btn icon="lenh" href={`/exec/lsx/${lenh.id}`}>
              Hồ sơ lệnh
            </Btn>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
        {(lenh.vuong.length > 0 || lenh.chua_co_so.length > 0) && (
          <div className="text-k-body flex shrink-0 flex-wrap gap-x-5 gap-y-0.5 border-b border-[var(--line)] bg-[var(--surface-raised)] px-[var(--gutter)] py-1.5">
            <Vuong ds={lenh.vuong} />
            {lenh.chua_co_so.length > 0 && (
              <span>
                <span className="text-[var(--ink-3)]">Chưa ghi sổ:</span>{' '}
                {lenh.chua_co_so.join(', ')}
              </span>
            )}
          </div>
        )}

        <div className="shrink-0 border-b border-[var(--line)] bg-[var(--surface-card)] max-md:[&_[role=tab]]:px-2.5 [&>[role=tablist]]:overflow-y-hidden">
          <WorkLanes
            lanes={lanes}
            activeId={tab}
            onPick={(id) => setTab(id as Tab)}
            panelId="tien-do"
          />
        </div>

        <div
          id="tien-do"
          role="tabpanel"
          aria-labelledby={`tien-do-tab-${tab}`}
          className="min-h-0 flex-1 max-md:flex-none"
        >
          {rong ? (
            <Trong tab={tab} />
          ) : (
            <>
              <div className="h-full max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
                {tab === 'sp' && <BangMa lenh={lenh} />}
                {tab === 'gc' && <BangGiaCong lenh={lenh} />}
                {tab === 'po' && <BangDon lenh={lenh} />}
              </div>
              <div className="px-[var(--gutter)] py-3 md:hidden">
                {tab === 'sp' && <TheMa lenh={lenh} />}
                {tab === 'gc' && <TheGiaCong lenh={lenh} />}
                {tab === 'po' && <TheDon lenh={lenh} />}
              </div>
            </>
          )}
        </div>
      </div>
    </ScreenFrame>
  )
}

function Trong({ tab }: { tab: Tab }) {
  if (tab === 'gc')
    return (
      <Empty
        headline="Chưa có phiếu gia công"
        reason="Hàng đội khoán làm đang nằm trong số Hàn, Nguội của tổ."
        next={<Link className="text-[var(--act-text)] hover:underline" href="/exec/production">Về danh sách lệnh</Link>} // prettier-ignore
      />
    )
  return (
    <Empty
      headline={tab === 'po' ? 'Không còn đơn mua nào chờ về' : 'Lệnh chưa có sản phẩm'}
      reason={
        tab === 'po'
          ? 'Mọi đơn mua của lệnh đã về đủ, hoặc lệnh chưa có đơn nào ngoài bản nháp.'
          : 'Bán hàng chưa đưa dòng sản phẩm nào vào lệnh này.'
      }
      next={<Link className="text-[var(--act-text)] hover:underline" href="/exec/production">Về danh sách lệnh</Link>} // prettier-ignore
    />
  )
}
