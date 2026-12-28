import type { ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Grid, GridBody, GridHead, GridRow, GroupRow, Td, Th } from '@/components/kit'
import type { SoGop } from '@/lib/dem-gop-dot'
import { chiaNhomMa, phanTram, type TdlDongMa } from '@/lib/gd-tien-do-lenh'
import { cn } from '@/lib/utils'
import type { TienDoLenh } from '@/modules/core/exec/tien-do-lenh.service'
import { AnhNho, CHU_NGAY, duongMa, Mo, PhanTram, so, Soat } from '../chung'

/** Tab THEO SẢN PHẨM: dòng đầu là cả lệnh, rồi mỗi mã một dòng. */

const soCo = (us: readonly SoGop[] | undefined) =>
  (us ?? []).filter((u) => u.needed > 0 || u.done > 0)

export function Pt({ us }: { us: readonly SoGop[] }) {
  if (!soCo(us).length) return null
  const pt = phanTram(us)
  return pt == null ? <Mo title="Chưa có sổ">–</Mo> : <PhanTram pt={pt} />
}

/** Còn phải làm; nhiều đơn vị thì mỗi đơn vị một dòng. */
export function Con({ us }: { us: readonly SoGop[] }) {
  const con = soCo(us).filter((u) => u.needed > u.xong)
  return (
    <span className={CHU_NGAY}>
      {con.map((u) => (
        <span key={u.level + u.unit} className="block whitespace-nowrap">
          {so(u.needed - u.xong)} <span className="text-[var(--ink-3)]">{u.unit}</span>
        </span>
      ))}
    </span>
  )
}

const CanSoat = ({ m }: { m: TdlDongMa }) =>
  m.tt.soat.length > 0 && <Soat>{m.tt.soat.join('; ')}</Soat>

export function BangMa({ lenh }: { lenh: TienDoLenh }) {
  const router = useRouter()
  const o = (ve: (code: string) => ReactNode): ReactNode =>
    lenh.cot.map((c, i) => (
      <Td key={c.code} num sep={i === 0}>
        {ve(c.code)}
      </Td>
    ))
  const caLenh = (code: string) => lenh.cot.find((c) => c.code === code)?.so ?? []
  const dam = (t: string) => <b className={cn(CHU_NGAY, 'font-semibold')}>{t}</b>
  return (
    <Grid minWidth={730 + lenh.cot.length * 98} size="md">
      <GridHead>
        <Th width={158}>Mã SP</Th>
        <Th>Tên</Th>
        <Th num width={80}>
          Đặt
        </Th>
        {lenh.cot.map((c, i) => (
          <Th key={c.code} num sep={i === 0} width={98}>
            {c.label}
          </Th>
        ))}
        <Th sep width={150}>
          Còn thiếu ở
        </Th>
        <Th width={150}>Cần soát</Th>
      </GridHead>
      <GridBody>
        <GridRow>
          <Td colSpan={3}>{dam('Cả lệnh, đã làm')}</Td>
          {o((code) => (
            <Pt us={caLenh(code)} />
          ))}
          <Td sep />
          <Td />
        </GridRow>
        <GridRow>
          <Td colSpan={3}>{dam('Cả lệnh, còn phải làm')}</Td>
          {o((code) => (
            <Con us={caLenh(code)} />
          ))}
          <Td sep />
          <Td />
        </GridRow>
      </GridBody>
      {chiaNhomMa(lenh.ma).map((n) => (
        <GridBody key={n.ten}>
          <GroupRow name={n.ten} meta={`${n.ma.length} mã`} cols={5 + lenh.cot.length} />
          {n.ma.map((m) => (
            <GridRow key={m.code} onClick={() => router.push(duongMa(lenh.id, m.code))}>
              <Td>
                <span className="flex items-center gap-2">
                  <AnhNho src={lenh.anh[m.code]} co={26} />
                  <Link
                    href={duongMa(lenh.id, m.code)}
                    className={cn(CHU_NGAY, 'text-[var(--act-text)] hover:underline')}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {m.code}
                  </Link>
                </span>
              </Td>
              <Td>
                <span className={cn(CHU_NGAY, 'block whitespace-normal')}>{m.ten}</span>
              </Td>
              <Td num>
                <span className={CHU_NGAY}>
                  {so(m.sl)} {m.don_vi}
                </span>
              </Td>
              {o((code) => (
                <Pt us={m.cd[code] ?? []} />
              ))}
              <Td sep>
                <span className={cn(CHU_NGAY, 'block whitespace-normal')}>
                  {m.tt.nhom === 'dang_lam' && m.tt.text}
                </span>
              </Td>
              <Td>
                <span className="block whitespace-normal">
                  <CanSoat m={m} />
                </span>
              </Td>
            </GridRow>
          ))}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheMa({ lenh }: { lenh: TienDoLenh }) {
  return (
    <div className="flex flex-col gap-4">
      <table className="text-k-body w-full bg-[var(--surface-card)]">
        <thead>
          <tr>
            <th className="text-left">Cả lệnh</th>
            <th className="text-right">Đã làm</th>
            <th className="text-right">Còn</th>
          </tr>
        </thead>
        <tbody>
          {lenh.cot.map((c) => (
            <tr key={c.code}>
              <td>{c.label}</td>
              <td className="text-right">
                <Pt us={c.so} />
              </td>
              <td className="text-right">
                <Con us={c.so} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {chiaNhomMa(lenh.ma).map((n) => (
        <section key={n.ten}>
          <h2 className="text-k-body mb-1.5 flex justify-between font-semibold">
            {n.ten}
            <span className="text-k-sm font-normal text-[var(--ink-3)]">
              {n.ma.length} mã
            </span>
          </h2>
          <ul className="divide-y divide-[var(--hair)] border border-[var(--line)] bg-[var(--surface-card)]">
            {n.ma.map((m) => (
              <li key={m.code} className="text-k-body px-3 py-2.5">
                <div className="flex items-start gap-2.5">
                  <AnhNho src={lenh.anh[m.code]} co={36} />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={duongMa(lenh.id, m.code)}
                      className="font-semibold break-words text-[var(--act-text)] hover:underline"
                    >
                      {m.code}
                    </Link>
                    <div className="text-[var(--ink-2)]">{m.ten}</div>
                  </div>
                  <span className="shrink-0">
                    {so(m.sl)} {m.don_vi}
                  </span>
                </div>
                {m.co_bang > 0 && (
                  <div className="mt-1.5 grid grid-cols-4 gap-2">
                    {lenh.cot.map((c) => (
                      <div key={c.code} className="flex min-w-0 flex-col items-start">
                        <span className="text-k-sm text-[var(--ink-3)]">{c.label}</span>
                        <Pt us={m.cd[c.code] ?? []} />
                      </div>
                    ))}
                  </div>
                )}
                <CanSoat m={m} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
