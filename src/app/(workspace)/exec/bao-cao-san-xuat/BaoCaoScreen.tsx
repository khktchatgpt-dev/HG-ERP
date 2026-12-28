'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Btn,
  Empty,
  FilterBar,
  Pick,
  ScreenFrame,
  ScreenHeader,
  WorkLanes,
  type Lane,
} from '@/components/kit'
import { CD_DOI_KHOAN } from '@/lib/gd-san-luong'
import type { BcKieu } from '@/lib/gd-bao-cao'
import { soNgay } from '@/lib/gd-san-xuat'
import type { BaoCaoSx } from '@/modules/core/exec/bao-cao-sx.service'
import { CHU_NGAY, ngayGon, so } from '../production/chung'
import { BangCongDoan } from './bang-cong-doan'
import { BangLenh, TheLenhBc } from './bang-lenh'
import { BangDu, BangLech, BangLoi } from './bang-soat'
import { Khung } from './khung'

/**
 * BÁO CÁO TỔNG HỢP SẢN XUẤT — Ban Giám đốc: một tháng hoặc một tuần, năm mục. Luật tính ở
 * `lib/gd-bao-cao`; màn chỉ bày. Dòng nào cũng bấm được xuống lệnh hoặc mã.
 */
type Muc = 'lenh' | 'cong-doan' | 'du' | 'lech' | 'loi'

export function BaoCaoScreen({ d, mucDau }: { d: BaoCaoSx; mucDau: string | null }) {
  const router = useRouter()
  const [dangTai, chay] = useTransition()
  const [loc, setLoc] = useState('')
  const lanes = [
    { id: 'lenh', label: 'Theo lệnh', rows: d.lenh },
    { id: 'cong-doan', label: 'Theo công đoạn', rows: d.cong_doan },
    { id: 'du', label: 'Hàng dư', rows: d.du },
    { id: 'lech', label: 'Sổ lệch', rows: d.lech },
    { id: 'loi', label: 'Hàng lỗi', rows: d.loi },
  ]
  const [muc, setMuc] = useState<Muc>(
    () => (lanes.find((l) => l.id === mucDau)?.id ?? 'lenh') as Muc,
  )
  const duong = (kieu: BcKieu, ngay: string, m: Muc = muc) =>
    `/exec/bao-cao-san-xuat?kieu=${kieu}&ngay=${ngay}&muc=${m}`
  const di = (kieu: BcKieu, ngay: string) => chay(() => router.push(duong(kieu, ngay)))
  const doiMuc = (m: string) => {
    setMuc(m as Muc)
    // Chỉ ghi địa chỉ, không gọi lại máy chủ: số của mọi mục đã ở màn.
    window.history.replaceState(null, '', duong(d.ky.kieu, d.ky.tu, m as Muc))
  }
  const thang = d.ky.kieu === 'thang'
  const tenKy = thang
    ? `Tháng ${Number(d.ky.tu.slice(5, 7))}/${d.ky.tu.slice(0, 4)}`
    : `${ngayGon(d.ky.tu, d.today)} đến ${ngayGon(d.ky.den, d.today)}`
  const cach = d.ghi_cuoi ? soNgay(d.ghi_cuoi, d.today) : null
  const khoan =
    muc === 'cong-doan' &&
    !d.co_gia_cong &&
    d.cot.some((c) => CD_DOI_KHOAN.includes(c.code))

  const soat = muc === 'du' || muc === 'lech'
  const nguon = muc === 'du' ? d.du : d.lech
  const lenhSoat = [...new Map(nguon.map((x) => [x.lsx.id, x.lsx.code]))].sort((a, b) =>
    a[1].localeCompare(b[1], 'vi'),
  )
  const locDung = lenhSoat.some(([id]) => id === loc) ? loc : ''
  const khop = <T extends { lsx: { id: string } }>(xs: T[]) =>
    locDung ? xs.filter((x) => x.lsx.id === locDung) : xs

  return (
    <ScreenFrame>
      <ScreenHeader
        compact
        eyebrow="Sản xuất"
        title="Báo cáo sản xuất"
        facts={[
          ...(d.ghi_cuoi && cach != null
            ? [
                {
                  label: 'Sổ ghi tới',
                  value: <span className={CHU_NGAY}>{ngayGon(d.ghi_cuoi, d.today)}</span>,
                  tone: cach > 1 ? ('warn' as const) : undefined,
                },
              ]
            : []),
          ...(muc === 'lenh'
            ? [
                {
                  label: 'Có làm trong kỳ',
                  value: (
                    <span className={CHU_NGAY}>
                      {d.lenh.filter((l) => l.co_lam).length} trong {d.lenh.length} lệnh
                    </span>
                  ),
                },
                {
                  label: 'Quá hạn',
                  value: d.lenh.filter((l) => l.con != null && l.con < 0).length,
                  tone: 'stop' as const,
                },
              ]
            : []),
          ...(khoan
            ? [
                {
                  label: 'Hàn, Nguội',
                  value: <span className={CHU_NGAY}>gồm cả hàng đội khoán</span>,
                },
              ]
            : []),
        ]}
        actions={
          <>
            <Pick
              label="Kỳ báo cáo"
              width={110}
              value={d.ky.kieu}
              disabled={dangTai}
              onChange={(k) =>
                di(
                  k as BcKieu,
                  // Từ tháng sang tuần: mở tuần cuối có sổ trong tháng đó.
                  d.ghi_cuoi && d.ghi_cuoi >= d.ky.tu && d.ghi_cuoi <= d.ky.den
                    ? d.ghi_cuoi
                    : d.ky.den <= d.today
                      ? d.ky.den
                      : d.ky.tu,
                )
              }
              options={[
                { value: 'thang', label: 'Tháng' },
                { value: 'tuan', label: 'Tuần' },
              ]}
            />
            <Btn
              icon="truoc"
              disabled={dangTai}
              onClick={() => di(d.ky.kieu, d.ky.truoc.tu)}
            >
              Kỳ trước
            </Btn>
            <span className="text-k-body font-semibold whitespace-nowrap tabular-nums">
              {tenKy}
            </span>
            <Btn
              icon="sau"
              disabled={!d.ky.sau || dangTai}
              onClick={() => d.ky.sau && di(d.ky.kieu, d.ky.sau)}
            >
              Kỳ sau
            </Btn>
          </>
        }
      />
      <div
        className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto"
        aria-busy={dangTai}
      >
        <div className="shrink-0 border-b border-[var(--line)] bg-[var(--surface-card)] max-md:[&_[role=tab]]:px-2 [&>[role=tablist]]:overflow-y-hidden">
          <WorkLanes
            lanes={lanes as Lane<unknown>[]}
            activeId={muc}
            onPick={doiMuc}
            panelId="bao-cao"
          />
        </div>
        <div
          id="bao-cao"
          role="tabpanel"
          aria-labelledby={`bao-cao-tab-${muc}`}
          className="flex min-h-0 flex-1 flex-col max-md:flex-none"
        >
          {soat && nguon.length > 0 && (
            <FilterBar>
              <Pick
                label="Lọc lệnh"
                width={190}
                value={locDung}
                onChange={setLoc}
                options={[
                  { value: '', label: 'Mọi lệnh' },
                  ...lenhSoat.map(([value, label]) => ({ value, label })),
                ]}
              />
              <span className="text-k-body tabular-nums">
                {muc === 'du'
                  ? `${so(khop(d.du).length)} chỗ ghi nhiều hơn số cần, tính tới hết kỳ`
                  : `${so(khop(d.lech).length)} chỗ công đoạn sau ghi nhiều hơn công đoạn trước, tính tới hết kỳ`}
              </span>
            </FilterBar>
          )}
          {muc === 'lenh' && (
            <>
              <Khung>
                <BangLenh d={d} />
              </Khung>
              <div className="px-[var(--gutter)] py-3 md:hidden">
                <TheLenhBc d={d} />
              </div>
            </>
          )}
          {muc === 'cong-doan' &&
            (d.cong_doan.length ? (
              <BangCongDoan d={d} />
            ) : (
              <Empty
                headline="Kỳ này và kỳ trước chưa có số ghi"
                reason="Thống kê chưa ghi sổ cho hai kỳ này."
                next={
                  <Btn primary onClick={() => di(d.ky.kieu, d.ghi_cuoi ?? d.today)}>
                    Xem kỳ gần nhất có sổ
                  </Btn>
                }
              />
            ))}
          {muc === 'du' &&
            (d.du.length ? (
              <BangDu ds={khop(d.du)} />
            ) : (
              <Khong
                cau="Không có chỗ nào ghi dư"
                vi="Tới hết kỳ, mọi cụm và chi tiết đều ghi trong số cần."
                ve={() => doiMuc('lenh')}
              />
            ))}
          {muc === 'lech' &&
            (d.lech.length ? (
              <BangLech ds={khop(d.lech)} />
            ) : (
              <Khong
                cau="Sổ các công đoạn khớp thứ tự"
                vi="Tới hết kỳ, không công đoạn sau nào ghi nhiều hơn công đoạn trước."
                ve={() => doiMuc('lenh')}
              />
            ))}
          {muc === 'loi' &&
            (d.loi.length ? (
              <BangLoi d={d} />
            ) : (
              <Khong
                cau="Chưa có số hàng lỗi trong kỳ"
                vi={
                  d.so_lan_ghi
                    ? `Cả ${so(d.so_lan_ghi)} lần ghi sổ trong kỳ đều để trống ô lỗi. Đây là xưởng chưa ghi, không phải không có hàng lỗi.`
                    : 'Kỳ này chưa có lần ghi sổ nào.'
                }
                ve={() => doiMuc('lenh')}
              />
            ))}
        </div>
      </div>
    </ScreenFrame>
  )
}

const Khong = ({ cau, vi, ve }: { cau: string; vi: string; ve: () => void }) => (
  <Empty headline={cau} reason={vi} next={<Btn onClick={ve}>Về mục Theo lệnh</Btn>} />
)
