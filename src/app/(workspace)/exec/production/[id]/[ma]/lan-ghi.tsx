import { useState } from 'react'
import Link from 'next/link'
import {
  Btn,
  FilterBar,
  Grid,
  GridBody,
  GridHead,
  GridRow,
  Pick,
  Td,
  Th,
} from '@/components/kit'
import { locLanGhi, tongLanGhi, type CtmLanGhi } from '@/lib/gd-chi-tiet-ma'
import type { ChiTietMa } from '@/modules/core/exec/chi-tiet-ma.service'
import { CHU_NGAY, ngayGon, so } from '../../chung'
import type { Loc } from './ChiTietMaScreen'

/** Tab TỪNG LẦN GHI: mỗi dòng sổ của mã, mới nhất trước, lọc theo cụm và công đoạn. */
const MOI_LUOT = 100

export function LanGhi({
  d,
  loc,
  onLoc,
}: {
  d: ChiTietMa
  loc: Loc
  onLoc: (l: Loc) => void
}) {
  const [hien, setHien] = useState(MOI_LUOT)
  const doi = (l: Loc) => {
    setHien(MOI_LUOT)
    onLoc(l)
  }
  const ds = locLanGhi(d.ghi, loc.khoa, loc.cd)
  const nhan = new Map(d.cot.map((c) => [c.code, c.label]))
  const coLoi = d.ghi.some((x) => x.loi > 0 || x.sua > 0)
  const bay = ds.slice(0, hien)
  const phieu = (x: CtmLanGhi) =>
    !x.phieu ? null : d.mo_phieu ? (
      <Link
        href={`/thongke/phieu/${encodeURIComponent(x.phieu)}`}
        className="text-[var(--act-text)] hover:underline"
      >
        {x.phieu}
      </Link>
    ) : (
      x.phieu
    )
  const loi = (x: CtmLanGhi) =>
    [x.loi > 0 && `lỗi ${so(x.loi)}`, x.sua > 0 && `sửa ${so(x.sua)}`]
      .filter(Boolean)
      .join(', ')
  const bu = (x: CtmLanGhi) => (x.nhap_bu ? `Nhập bù ${ngayGon(x.nhap_bu, d.today)}` : '')

  return (
    <>
      <FilterBar>
        <Pick
          label="Lọc cụm, chi tiết"
          width={230}
          value={loc.khoa}
          onChange={(khoa) => doi({ ...loc, khoa })}
          options={[
            { value: '', label: 'Mọi cụm, chi tiết' },
            ...d.nhom.flatMap((n) => [
              ...(n.cum ? [{ value: n.cum.khoa, label: n.cum.ten }] : []),
              ...n.ct.map((h) => ({ value: h.khoa, label: `– ${h.ten} (${n.ten})` })),
            ]),
          ]}
        />
        <Pick
          label="Lọc công đoạn"
          width={140}
          value={loc.cd}
          onChange={(cd) => doi({ ...loc, cd })}
          options={[
            { value: '', label: 'Mọi công đoạn' },
            ...d.cot.map((c) => ({ value: c.code, label: c.label })),
          ]}
        />
        {(loc.khoa || loc.cd) && (
          <Btn onClick={() => doi({ khoa: '', cd: '' })}>Bỏ lọc</Btn>
        )}
        <span className="text-k-body tabular-nums">
          {ds.length} lần ghi
          {(loc.khoa || loc.cd) &&
            ds.length > 0 &&
            `, tổng ${tongLanGhi(ds)
              .map((t) => `${so(t.qty)} ${t.don_vi}`)
              .join(' và ')}`}
          {!coLoi && d.ghi.length > 0 && (
            <span className="text-[var(--ink-3)]">
              . Chưa lần nào ghi lỗi hay sửa lại
            </span>
          )}
        </span>
      </FilterBar>

      {ds.length === 0 ? (
        <p className="text-k-body px-[var(--gutter)] py-6 text-[var(--ink-2)]">
          {d.ghi.length ? 'Không có lần ghi nào khớp bộ lọc.' : 'Mã này chưa có sổ nào.'}
        </p>
      ) : (
        <>
          <div className="min-h-0 flex-1 max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
            <Grid minWidth={860 + (coLoi ? 120 : 0)} size="md">
              <GridHead>
                <Th num width={76}>
                  Ngày làm
                </Th>
                <Th width={96}>Công đoạn</Th>
                <Th>Cụm, chi tiết</Th>
                <Th num width={120}>
                  Số lượng
                </Th>
                {coLoi && <Th width={120}>Lỗi, sửa lại</Th>}
                <Th width={170}>Tổ</Th>
                <Th width={140}>Phiếu</Th>
                <Th width={120}>Ghi chú</Th>
              </GridHead>
              <GridBody>
                {bay.map((x) => (
                  <GridRow key={x.id}>
                    <Td num>{ngayGon(x.ngay, d.today)}</Td>
                    <Td>
                      <span className={CHU_NGAY}>{nhan.get(x.cd) ?? x.cd}</span>
                    </Td>
                    <Td>
                      <span className={CHU_NGAY}>{x.ten}</span>
                    </Td>
                    <Td num>
                      <span className={CHU_NGAY}>
                        {so(x.qty)} {x.don_vi}
                      </span>
                    </Td>
                    {coLoi && (
                      <Td tone="warn">
                        <span className={CHU_NGAY}>{loi(x)}</span>
                      </Td>
                    )}
                    <Td>
                      <span className={CHU_NGAY}>{x.to}</span>
                    </Td>
                    <Td>{phieu(x)}</Td>
                    <Td>
                      <span className={CHU_NGAY}>{bu(x)}</span>
                    </Td>
                  </GridRow>
                ))}
              </GridBody>
            </Grid>
          </div>
          <ul className="px-[var(--gutter)] md:hidden">
            {bay.map((x) => (
              <li key={x.id} className="border-b border-[var(--line)] py-2.5">
                <div className="text-k-body flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words">{x.ten}</span>
                  <b className="shrink-0 font-semibold tabular-nums">
                    {so(x.qty)} {x.don_vi}
                  </b>
                </div>
                <div className="text-k-sm text-[var(--ink-2)]">
                  {[ngayGon(x.ngay, d.today), nhan.get(x.cd) ?? x.cd, x.to, loi(x), bu(x)]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div className="text-k-sm">{phieu(x)}</div>
              </li>
            ))}
          </ul>
          {ds.length > hien && (
            <div className="shrink-0 border-t border-[var(--line)] px-[var(--gutter)] py-2">
              <Btn onClick={() => setHien(hien + MOI_LUOT)}>
                {`Xem thêm (còn ${so(ds.length - hien)} lần ghi)`}
              </Btn>
            </div>
          )}
        </>
      )}
    </>
  )
}
