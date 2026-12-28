'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Btn, ScreenFrame, ScreenHeader, WorkLanes, type Lane } from '@/components/kit'
import { soNgay } from '@/lib/gd-san-xuat'
import { CD_DOI_KHOAN } from '@/lib/gd-san-luong'
import type { SanLuongNgay } from '@/modules/core/exec/san-luong.service'
import { CHU_NGAY, duongTheoNgay, ngayGon } from '../production/chung'
import { BangTuan, TheTuan } from './bang-tuan'

/**
 * SẢN LƯỢNG HẰNG NGÀY — Ban Giám đốc: một tuần, mỗi công đoạn một tab, mỗi nơi làm một
 * dòng; mở ra thấy từng mã rồi từng cụm. Luật tính ở `lib/gd-san-luong`; màn chỉ bày.
 */
export function SanLuongScreen({ d, cdDau }: { d: SanLuongNgay; cdDau: string | null }) {
  const router = useRouter()
  const [cd, setCd] = useState(
    () =>
      (
        d.cot.find((c) => c.code === cdDau) ??
        d.cot.find((c) => c.noi.some((n) => n.tong > 0)) ??
        d.cot[0]
      )?.code ?? '',
  )
  const [mo, setMo] = useState<ReadonlySet<string>>(new Set())
  const c = d.cot.find((x) => x.code === cd)
  const noi = c?.noi ?? []
  const duong = (tuan: string, cong = cd) => `/exec/san-luong?tuan=${tuan}&cd=${cong}`
  const chon = (code: string) => {
    setCd(code)
    // Chỉ ghi địa chỉ, không gọi lại máy chủ: số của mọi công đoạn đã ở màn.
    window.history.replaceState(null, '', duong(d.ngay[0], code))
  }
  const bat = (k: string) => {
    const s = new Set(mo)
    if (!s.delete(k)) s.add(k)
    setMo(s)
  }
  const cachSo = d.ghi_cuoi ? soNgay(d.ghi_cuoi, d.today) : null
  const nghi = d.to_cuoi.filter((t) => t.cd === cd && !noi.some((n) => n.noi === t.ten))
  const lan = !d.co_gia_cong && CD_DOI_KHOAN.includes(cd)
  const tuanChu = `${ngayGon(d.ngay[0], d.today)} đến ${ngayGon(d.ngay[6], d.today)}`

  return (
    <ScreenFrame>
      <ScreenHeader
        compact
        eyebrow="Sản xuất"
        title="Sản lượng hằng ngày"
        facts={[
          d.ghi_cuoi && cachSo != null
            ? {
                label: 'Sổ ghi tới',
                value: <span className={CHU_NGAY}>{ngayGon(d.ghi_cuoi, d.today)}</span>,
                tone: cachSo > 1 ? ('warn' as const) : undefined,
              }
            : { label: 'Sổ xưởng', value: 'chưa có dòng nào', tone: 'warn' as const },
          ...(lan
            ? [
                {
                  label: 'Số của tổ',
                  value: <span className={CHU_NGAY}>gồm cả hàng đội khoán</span>,
                },
              ]
            : []),
        ]}
        actions={
          <>
            <Btn icon="lich" href={duongTheoNgay({})}>
              Theo ngày
            </Btn>
            <Btn
              icon="truoc"
              aria-label="Tuần trước"
              onClick={() => router.push(duong(d.tuan_truoc))}
            >
              Tuần trước
            </Btn>
            <span className="text-k-body font-semibold whitespace-nowrap tabular-nums">
              {tuanChu}
            </span>
            <Btn
              icon="sau"
              disabled={!d.tuan_sau}
              onClick={() => d.tuan_sau && router.push(duong(d.tuan_sau))}
            >
              Tuần sau
            </Btn>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
        <div className="shrink-0 border-b border-[var(--line)] bg-[var(--surface-card)] max-md:[&_[role=tab]]:px-2 [&>[role=tablist]]:overflow-y-hidden">
          <WorkLanes
            lanes={
              d.cot.map((x) => ({
                id: x.code,
                label: x.label,
                rows: x.noi.flatMap((n) => n.ma),
              })) as Lane<unknown>[]
            }
            activeId={cd}
            onPick={chon}
            panelId="san-luong"
          />
        </div>

        <div
          id="san-luong"
          role="tabpanel"
          aria-labelledby={`san-luong-tab-${cd}`}
          className="min-h-0 flex-1 max-md:flex-none"
        >
          <div className="h-full max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
            <BangTuan d={d} noi={noi} nghi={nghi} mo={mo} onBat={bat} />
          </div>
          <div className="px-[var(--gutter)] py-3 md:hidden">
            <TheTuan d={d} noi={noi} nghi={nghi} mo={mo} onBat={bat} />
          </div>
        </div>
      </div>
    </ScreenFrame>
  )
}
