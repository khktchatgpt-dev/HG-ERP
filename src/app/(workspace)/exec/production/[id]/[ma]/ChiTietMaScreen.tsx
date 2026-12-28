'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Btn,
  Empty,
  Grid,
  GridBody,
  GridHead,
  GridRow,
  Pick,
  ScreenFrame,
  ScreenHeader,
  Td,
  Th,
  WorkLanes,
  type Lane,
} from '@/components/kit'
import type { ChiTietMa } from '@/modules/core/exec/chi-tiet-ma.service'
import { CHU_NGAY, duongMa, duongTheoNgay, Mo, PhanTram, so } from '../../chung'
import { BangCum, TheCum } from './cum-chi-tiet'
import { LanGhi } from './lan-ghi'
import { ThongTin } from './thong-tin'

/**
 * CHI TIẾT MỘT MÃ — Ban Giám đốc: đủ bao nhiêu bộ qua từng công đoạn và cụm nào đang
 * kìm, rồi hai tab Cụm và chi tiết · Từng lần ghi. Bấm một con số ở tab đầu là sang các
 * lần ghi của đúng ô đó. Số và kết luận từ `chiTietMaService` + `lib/gd-chi-tiet-ma`.
 */
type Tab = 'cum' | 'ghi'
export type Loc = { khoa: string; cd: string }

function BangBo({ d }: { d: ChiTietMa }) {
  return (
    <Grid>
      <GridHead>
        <Th>Công đoạn</Th>
        <Th num width={88}>
          Đã đủ
        </Th>
        <Th num width={72}>
          Đủ bộ
        </Th>
        <Th num width={72}>
          Thiếu
        </Th>
        <Th>Kẹt ở</Th>
      </GridHead>
      <GridBody>
        {d.cot.map((c) => {
          const thieu = d.sl_bang - c.bo.bo
          return (
            <GridRow key={c.code}>
              <Td>
                <span className={CHU_NGAY}>{c.label}</span>
              </Td>
              <Td num>
                {c.ghi_cuoi ? (
                  <PhanTram
                    pt={d.sl_bang > 0 ? Math.floor((100 * c.bo.bo) / d.sl_bang) : 0}
                  />
                ) : (
                  <Mo title="Chưa có sổ">–</Mo>
                )}
              </Td>
              <Td num>
                <span className={CHU_NGAY}>{so(c.bo.bo)}</span>
              </Td>
              <Td num>
                <span className={CHU_NGAY}>{thieu > 0 ? so(thieu) : ''}</span>
              </Td>
              <Td>
                <span className={CHU_NGAY}>
                  {thieu > 0 && c.ghi_cuoi ? c.bo.it_nhat : ''}
                </span>
              </Td>
            </GridRow>
          )
        })}
      </GridBody>
    </Grid>
  )
}

export function ChiTietMaScreen({ d }: { d: ChiTietMa }) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('cum')
  const [loc, setLoc] = useState<Loc>({ khoa: '', cd: '' })
  const xem = (l: Loc) => {
    setLoc(l)
    setTab('ghi')
  }
  const lanes = [
    { id: 'cum', label: 'Cụm và chi tiết', rows: d.nhom.flatMap((n) => [...(n.cum ? [n.cum] : []), ...n.ct]) },
    { id: 'ghi', label: 'Từng lần ghi', rows: d.ghi },
  ] as Lane<unknown>[] // prettier-ignore

  return (
    <ScreenFrame>
      <ScreenHeader
        compact
        eyebrow={d.lsx.code}
        title={d.code}
        facts={[
          { label: 'Tên', value: <span className={CHU_NGAY}>{d.ten}</span> },
          {
            label: 'Đặt',
            value: (
              <span className={CHU_NGAY}>
                {so(d.sl)} {d.don_vi}
                {d.so_dong > 1 && `, gộp ${d.so_dong} dòng của lệnh`}
              </span>
            ),
          },
        ]}
        actions={
          <>
            <Btn icon="quayLai" href={`/exec/production/${d.lsx.id}`}>
              Tiến độ lệnh
            </Btn>
            <Btn icon="lich" href={duongTheoNgay({ lenh: d.lsx.id, ma: d.code })}>
              Theo ngày
            </Btn>
            {d.ho_so && <Btn href={`/thu-vien/${d.ho_so}`}>Hồ sơ sản phẩm</Btn>}
            {d.ma_khac.length > 1 && (
              <Pick
                label="Xem mã khác của lệnh"
                width={250}
                value={d.code}
                onChange={(v) => router.push(duongMa(d.lsx.id, v))}
                options={d.ma_khac.map((m) => ({
                  value: m.code,
                  label: `${m.code} · ${m.ten}`,
                }))}
              />
            )}
          </>
        }
      />

      {d.co_bang === 0 ? (
        <>
          <ThongTin d={d} />
          <Empty
            headline="Mã này chưa có bảng chi tiết"
            reason="Phòng Kỹ thuật chưa khai cụm và chi tiết của mã trong lệnh này, nên Thống kê chưa ghi được sổ công đoạn cho nó."
            next={
              <Btn icon="quayLai" primary href={`/exec/production/${d.lsx.id}`}>
                Về tiến độ lệnh
              </Btn>
            }
          />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
          <div className="flex shrink-0 border-b border-[var(--line)] bg-[var(--surface-card)] max-md:flex-col">
            <div className="min-w-0 flex-1">
              <ThongTin d={d} />
            </div>
            <div className="shrink-0 border-[var(--line)] max-md:border-t md:w-[500px] md:border-l">
              <BangBo d={d} />
            </div>
          </div>

          <div className="shrink-0 border-b border-[var(--line)] bg-[var(--surface-card)] [&>[role=tablist]]:overflow-y-hidden">
            <WorkLanes
              lanes={lanes}
              activeId={tab}
              onPick={(id) => setTab(id as Tab)}
              panelId="chi-tiet-ma"
            />
          </div>

          <div
            id="chi-tiet-ma"
            role="tabpanel"
            aria-labelledby={`chi-tiet-ma-tab-${tab}`}
            className="flex min-h-0 flex-1 flex-col max-md:flex-none"
          >
            {tab === 'cum' ? (
              <>
                <div className="min-h-0 flex-1 max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
                  <BangCum d={d} onXem={xem} />
                </div>
                <div className="px-[var(--gutter)] py-3 md:hidden">
                  <TheCum d={d} onXem={xem} />
                </div>
              </>
            ) : (
              <LanGhi d={d} loc={loc} onLoc={setLoc} />
            )}
          </div>

          {d.co_bang < d.so_dong && (
            <p className="text-k-sm shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-[var(--gutter)] py-1.5 text-[var(--ink-2)]">
              Còn {d.so_dong - d.co_bang}/{d.so_dong} dòng của mã chưa có bảng chi tiết,
              chưa tính vào số bộ.
            </p>
          )}
        </div>
      )}
    </ScreenFrame>
  )
}
