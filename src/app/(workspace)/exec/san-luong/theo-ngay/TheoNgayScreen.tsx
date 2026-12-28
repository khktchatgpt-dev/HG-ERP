'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Btn,
  DateInput,
  Empty,
  FilterBar,
  Pick,
  ScreenFrame,
  ScreenHeader,
} from '@/components/kit'
import { CD_DOI_KHOAN } from '@/lib/gd-san-luong'
import type { TheoNgay } from '@/modules/core/exec/theo-ngay.service'
import { CHU_NGAY, duongTheoNgay, ngayGon } from '../../production/chung'
import { BangNgay, TheNgay } from './bang-ngay'

/**
 * SẢN LƯỢNG THEO NGÀY — Ban Giám đốc: chọn một ngày (hoặc một khoảng), một lệnh, một mã;
 * mỗi mã một dòng, mở ra thấy từng cụm, chi tiết. Luật tính ở `lib/gd-theo-ngay`.
 */
export function TheoNgayScreen({ d }: { d: TheoNgay }) {
  const router = useRouter()
  const [dangTai, chay] = useTransition()
  const [mo, setMo] = useState<ReadonlySet<string>>(new Set())
  const di = (x: Partial<Pick4>) =>
    chay(() =>
      router.push(duongTheoNgay({ tu: d.tu, den: d.den, lenh: d.lenh, ma: d.ma, ...x })),
    )
  const motNgay = (n: string) => di({ tu: n, den: n })
  const bat = (k: string) => {
    const s = new Set(mo)
    if (!s.delete(k)) s.add(k)
    setMo(s)
  }
  const ngay =
    d.tu === d.den
      ? `Ngày ${ngayGon(d.tu, d.today)}`
      : `${ngayGon(d.tu, d.today)} đến ${ngayGon(d.den, d.today)}`
  const tenLenh = d.chon_lenh.find((o) => o.id === d.lenh)?.code

  return (
    <ScreenFrame>
      <ScreenHeader
        compact
        eyebrow="Sản xuất"
        title="Sản lượng theo ngày"
        facts={[
          { label: 'Đang xem', value: <span className={CHU_NGAY}>{ngay}</span> },
          ...(!d.co_gia_cong && d.dong.some((l) => CD_DOI_KHOAN.some((cd) => l.o[cd]))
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
            <Btn
              icon="truoc"
              disabled={!d.truoc || dangTai}
              onClick={() => d.truoc && motNgay(d.truoc)}
            >
              {d.truoc ? ngayGon(d.truoc, d.today) : 'Trước'}
            </Btn>
            <Btn
              icon="sau"
              disabled={!d.sau || dangTai}
              onClick={() => d.sau && motNgay(d.sau)}
            >
              {d.sau ? ngayGon(d.sau, d.today) : 'Sau'}
            </Btn>
            <Btn icon="lich" href={`/exec/san-luong?tuan=${d.den}`}>
              Cả tuần
            </Btn>
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
        <FilterBar>
          <label className="text-k-sm flex items-center gap-1.5">
            Từ
            <DateInput
              label="Từ ngày"
              value={d.tu}
              max={d.today}
              onChange={(v) => v && di({ tu: v, den: v > d.den ? v : d.den })}
            />
          </label>
          <label className="text-k-sm flex items-center gap-1.5">
            đến
            <DateInput
              label="Đến ngày"
              value={d.den}
              max={d.today}
              onChange={(v) => v && di({ den: v, tu: v < d.tu ? v : d.tu })}
            />
          </label>
          {d.tu !== d.den && <Btn onClick={() => motNgay(d.den)}>Chỉ một ngày</Btn>}
          <Pick
            label="Lọc lệnh"
            width={180}
            value={d.lenh}
            onChange={(lenh) => di({ lenh, ma: '' })}
            options={[
              { value: '', label: 'Mọi lệnh' },
              ...d.chon_lenh.map((o) => ({ value: o.id, label: o.code })),
            ]}
          />
          {d.lenh && (
            <Pick
              label="Lọc sản phẩm"
              width={260}
              value={d.ma}
              onChange={(ma) => di({ ma })}
              options={[
                { value: '', label: 'Mọi sản phẩm của lệnh' },
                ...d.chon_ma.map((m) => ({
                  value: m.code,
                  label: `${m.code} · ${m.ten}`,
                })),
              ]}
            />
          )}
          <span className="text-k-sm text-[var(--ink-3)]" role="status">
            {dangTai && 'Đang tải'}
          </span>
        </FilterBar>

        {d.dong.length === 0 ? (
          <Empty
            headline={`${ngay} không có số ghi${d.ma ? ` cho mã ${d.ma}` : tenLenh ? ` cho lệnh ${tenLenh}` : ''}`}
            reason="Thống kê chưa ghi sổ cho kỳ này, hoặc xưởng không làm."
            next={
              d.truoc ? (
                <Btn primary onClick={() => motNgay(d.truoc!)}>
                  {`Xem ngày ${ngayGon(d.truoc, d.today)}, gần nhất có sổ`}
                </Btn>
              ) : (
                <Btn primary onClick={() => di({ lenh: '', ma: '' })}>
                  Xem mọi lệnh
                </Btn>
              )
            }
          />
        ) : (
          <div aria-busy={dangTai} className="min-h-0 flex-1 max-md:flex-none">
            <div className="h-full max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
              <BangNgay d={d} mo={mo} onBat={bat} />
            </div>
            <div className="px-[var(--gutter)] py-3 md:hidden">
              <TheNgay d={d} mo={mo} onBat={bat} />
            </div>
          </div>
        )}
      </div>
    </ScreenFrame>
  )
}

type Pick4 = { tu: string; den: string; lenh: string; ma: string }
