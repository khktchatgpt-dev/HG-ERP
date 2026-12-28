import { useState } from 'react'
import { Grid, GridBody, GridHead, GridRow, GroupRow, Td, Th } from '@/components/kit'
import { congBo, type BcO } from '@/lib/gd-bao-cao'
import { cn } from '@/lib/utils'
import type { BaoCaoSx, BcLenh } from '@/modules/core/exec/bao-cao-sx.service'
import { CHU_NGAY, ConLai, Mo, ngayGon, NutMo, so } from '../production/chung'
import { LkLenh, LkMa } from './khung'

/** Mục THEO LỆNH: mỗi lệnh một dòng, mở ra từng sản phẩm; số bộ ra thêm và còn thiếu. */

const nhomCua = (d: BaoCaoSx) =>
  [
    { ten: 'Có làm trong kỳ', ds: d.lenh.filter((l) => l.co_lam) },
    { ten: 'Không có số ghi trong kỳ', ds: d.lenh.filter((l) => !l.co_lam) },
  ].filter((n) => n.ds.length > 0)

function useMo() {
  const [mo, setMo] = useState<ReadonlySet<string>>(new Set())
  const bat = (k: string) => {
    const s = new Set(mo)
    if (!s.delete(k)) s.add(k)
    setMo(s)
  }
  return { mo, bat }
}

const Con = ({ o }: { o: BcO }) =>
  o.con == null ? (
    <Mo title="Chưa có bảng chi tiết hoặc không đi qua công đoạn này">–</Mo>
  ) : o.con === 0 ? (
    <span className={cn(CHU_NGAY, 'text-[var(--done)]')}>Đủ</span>
  ) : (
    <span className={CHU_NGAY}>{so(o.con)}</span>
  )

const thieuBang = (sl: number, chua: number) =>
  chua <= 0
    ? null
    : chua >= sl
      ? 'Chưa có bảng chi tiết'
      : `${so(chua)} chưa có bảng chi tiết`

const Han = ({ l }: { l: BcLenh }) =>
  l.xong ? (
    <span className={cn(CHU_NGAY, 'text-[var(--done)]')}>Đã xong</span>
  ) : (
    <ConLai con={l.con} />
  )

export function BangLenh({ d }: { d: BaoCaoSx }) {
  const { mo, bat } = useMo()
  const o = (os: Record<string, BcO>, dam = false) =>
    d.cot.flatMap((c) => {
      const x = os[c.code] ?? { ky: null, con: null }
      return [
        <Td key={`${c.code}-ky`} num sep>
          <span className={cn(CHU_NGAY, dam && 'font-semibold')}>
            {x.ky ? so(x.ky) : null}
          </span>
        </Td>,
        <Td key={`${c.code}-con`} num>
          <span className={cn(dam && 'font-semibold')}>
            <Con o={x} />
          </span>
        </Td>,
      ]
    })
  return (
    <Grid minWidth={496 + d.cot.length * 148} size="md">
      <GridHead
        groups={
          <>
            <Th rows={2}>Lệnh, sản phẩm</Th>
            <Th rows={2} num width={76}>
              Đặt
            </Th>
            <Th rows={2} num width={78}>
              Hạn xuất
            </Th>
            <Th rows={2} width={108}>
              Còn lại
            </Th>
            {d.cot.map((c) => (
              <Th key={c.code} group sep span={2}>
                {`${c.label} (bộ)`}
              </Th>
            ))}
          </>
        }
      >
        {d.cot.flatMap((c) => [
          <Th key={`${c.code}-ky`} num sep width={68}>
            Kỳ này
          </Th>,
          <Th key={`${c.code}-con`} num width={80}>
            Còn thiếu
          </Th>,
        ])}
      </GridHead>
      <GridBody>
        <GridRow>
          <Td>
            <b className={cn(CHU_NGAY, 'font-semibold')}>Cả xưởng</b>
          </Td>
          <Td num>
            <b className={cn(CHU_NGAY, 'font-semibold')}>
              {so(d.lenh.reduce((a, l) => a + l.sl, 0))}
            </b>
          </Td>
          <Td colSpan={2} />
          {o(congBo(d.lenh.map((l) => l.o)), true)}
        </GridRow>
      </GridBody>
      {nhomCua(d).map((n) => (
        <GridBody key={n.ten}>
          <GroupRow
            name={n.ten}
            meta={`${n.ds.length} lệnh`}
            cols={4 + d.cot.length * 2}
          />
          {n.ds.flatMap((l) => {
            const on = mo.has(l.id)
            const thieu = thieuBang(l.sl, l.chua_bang)
            return [
              <GridRow key={l.id}>
                <Td>
                  <span className="flex items-center gap-1">
                    <NutMo
                      mo={on}
                      ten={l.code}
                      con="từng sản phẩm"
                      onBat={() => bat(l.id)}
                    />
                    <span className={cn(CHU_NGAY, 'min-w-0 whitespace-normal')}>
                      <LkLenh id={l.id} code={l.code} dam />
                      {thieu && (
                        <span className="text-k-sm block text-[var(--ink-3)]">
                          {thieu}
                        </span>
                      )}
                    </span>
                  </span>
                </Td>
                <Td num>
                  <span className={CHU_NGAY}>{so(l.sl)}</span>
                </Td>
                <Td num>
                  <span className={CHU_NGAY}>
                    {l.han ? ngayGon(l.han, d.today) : null}
                  </span>
                </Td>
                <Td>
                  <Han l={l} />
                </Td>
                {o(l.o)}
              </GridRow>,
              ...(on
                ? l.ma.map((m) => (
                    <GridRow key={`${l.id}|${m.ma}`}>
                      <Td>
                        <span className={cn(CHU_NGAY, 'block pl-8 whitespace-normal')}>
                          <LkMa id={l.id} ma={m.ma} />{' '}
                          <span className="text-[var(--ink-2)]">{m.ten}</span>
                        </span>
                      </Td>
                      <Td num>
                        <span className={CHU_NGAY}>{so(m.sl)}</span>
                      </Td>
                      <Td colSpan={2}>
                        <span className={cn(CHU_NGAY, 'text-k-sm whitespace-normal')}>
                          {thieuBang(m.sl, m.chua_bang)}
                        </span>
                      </Td>
                      {o(m.o)}
                    </GridRow>
                  ))
                : []),
            ]
          })}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheLenhBc({ d }: { d: BaoCaoSx }) {
  const { mo, bat } = useMo()
  const bang = (os: Record<string, BcO>) => {
    const co = d.cot.filter((c) => os[c.code]?.con != null)
    return co.length === 0 ? null : (
      <table className="text-k-body mt-1.5 w-full tabular-nums">
        <thead>
          <tr className="text-k-sm text-[var(--ink-3)]">
            <th className="text-left font-normal">Bộ</th>
            <th className="text-right font-normal">Kỳ này</th>
            <th className="text-right font-normal">Còn thiếu</th>
          </tr>
        </thead>
        <tbody>
          {co.map((c) => (
            <tr key={c.code}>
              <td>{c.label}</td>
              <td className="text-right">{so(os[c.code].ky ?? 0)}</td>
              <td className="text-right">
                <Con o={os[c.code]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <section className="text-k-body border border-[var(--line)] bg-[var(--surface-card)] px-3 py-2.5">
        <h2 className="font-semibold">Cả xưởng</h2>
        {bang(congBo(d.lenh.map((l) => l.o)))}
      </section>
      {nhomCua(d).map((n) => (
        <section key={n.ten}>
          <h2 className="text-k-body mb-1.5 flex justify-between font-semibold">
            {n.ten}
            <span className="font-normal">{n.ds.length} lệnh</span>
          </h2>
          <ul className="divide-y divide-[var(--hair)] border border-[var(--line)] bg-[var(--surface-card)]">
            {n.ds.map((l) => (
              <li key={l.id} className="text-k-body px-3 py-2.5">
                <div className="flex items-start gap-1">
                  <NutMo
                    mo={mo.has(l.id)}
                    ten={l.code}
                    con="từng sản phẩm"
                    onBat={() => bat(l.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <LkLenh id={l.id} code={l.code} dam />
                    <span className="block text-[var(--ink-2)]">
                      {[`đặt ${so(l.sl)}`, thieuBang(l.sl, l.chua_bang)?.toLowerCase()]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <Han l={l} />
                    {l.han && <span className="block">{ngayGon(l.han, d.today)}</span>}
                  </span>
                </div>
                {bang(l.o)}
                {mo.has(l.id) &&
                  l.ma.map((m) => (
                    <div
                      key={m.ma}
                      className="mt-2 border-t border-[var(--hair)] pt-2 pl-4"
                    >
                      <LkMa id={l.id} ma={m.ma} />{' '}
                      <span className="text-[var(--ink-2)]">
                        {m.ten}, đặt {so(m.sl)}
                      </span>
                      {bang(m.o)}
                      {m.chua_bang > 0 && <div>{thieuBang(m.sl, m.chua_bang)}</div>}
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
