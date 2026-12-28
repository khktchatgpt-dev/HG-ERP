'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Btn,
  Empty,
  FilterBar,
  Grid,
  GridBody,
  GridHead,
  GroupRow,
  ScreenFrame,
  ScreenHeader,
  SearchInput,
  Th,
} from '@/components/kit'
import {
  chiaNhom,
  khopLoc,
  khopTim,
  NGAY_NGUNG_GHI,
  NGAY_TOI_HAN,
  soNgay,
  type GdsxLoc,
} from '@/lib/gd-san-xuat'
import type { GdSanXuatBoard } from '@/modules/core/exec/san-xuat.service'
import { CHU_NGAY, ngayGon } from './chung'
import { DongLenh, PHONG, TheLenh } from './dong-lenh'

/**
 * THEO DÕI SẢN XUẤT — Ban Giám đốc, khuôn C (danh sách).
 *
 * Mỗi lệnh đang mở một dòng, xếp theo hạn xuất. Bốn ô đếm đầu trang KIÊM bộ lọc; số
 * trên ô và số dòng cùng ra từ `khopLoc`. Máy tính là bảng, điện thoại là thẻ xếp dọc.
 * Mọi luật tính ở `lib/gd-san-xuat`; màn chỉ bày.
 */
const BO_LOC: { loc: GdsxLoc; ten: string }[] = [
  { loc: 'qua_han', ten: 'Quá hạn' },
  { loc: 'toi_han', ten: `Tới hạn ${NGAY_TOI_HAN} ngày` },
  { loc: 'ngung_ghi', ten: `Ngừng ghi sổ quá ${NGAY_NGUNG_GHI} ngày` },
  { loc: 'don_tre', ten: 'Có đơn mua trễ' },
]

export function TheoDoiScreen({
  board,
  locDau,
}: {
  board: GdSanXuatBoard
  locDau: GdsxLoc | null
}) {
  const router = useRouter()
  const [loc, setLoc] = useState<GdsxLoc | null>(locDau)
  const [tim, setTim] = useState('')

  const doiLoc = (k: GdsxLoc | null) => {
    setLoc(k)
    // Chỉ ghi địa chỉ, không gọi lại máy chủ: dữ liệu đã đủ ở màn.
    window.history.replaceState(null, '', k ? `?loc=${k}` : window.location.pathname)
  }

  const hien = board.dong.filter((d) => (!loc || khopLoc(d, loc)) && khopTim(d, tim))
  const nhom = chiaNhom(hien)
  const cachSo = board.ghi_gan_nhat ? soNgay(board.ghi_gan_nhat, board.today) : null
  const soCot = 6 + board.cot.length + (board.co_gia_cong ? 1 : 0)
  const mo = (id: string) => router.push(`/exec/production/${id}`)

  return (
    <ScreenFrame>
      <div className="contents max-md:[&_header_button]:min-h-8">
        <ScreenHeader
          compact
          eyebrow="Sản xuất"
          title="Lệnh đang mở"
          facts={[
            board.ghi_gan_nhat && cachSo != null
              ? {
                  label: 'Sổ ghi tới',
                  value: (
                    <span className={CHU_NGAY}>
                      {ngayGon(board.ghi_gan_nhat, board.today)}
                    </span>
                  ),
                  tone: cachSo > 1 ? 'warn' : undefined,
                }
              : { label: 'Sổ xưởng', value: 'chưa có dòng nào', tone: 'warn' },
            ...BO_LOC.map((o) => ({
              label: o.ten,
              value: board.dong.filter((d) => khopLoc(d, o.loc)).length,
              tone: o.loc === 'qua_han' ? ('stop' as const) : undefined,
              on: loc === o.loc,
              onClick: () => doiLoc(loc === o.loc ? null : o.loc),
            })),
          ]}
          actions={
            <>
              {board.mo_so_cong_doan && (
                <Btn icon="so" href="/thongke/so-cong-doan">
                  Sổ công đoạn
                </Btn>
              )}
              <Btn icon="lenh" href="/exec/production/so-lenh">
                Mọi lệnh
              </Btn>
              {board.cho_duyet > 0 && (
                <Btn icon="duyet" primary href="/exec/approvals?loai=lsx">
                  Duyệt {board.cho_duyet} lệnh chờ
                </Btn>
              )}
            </>
          }
        />
      </div>

      {/* Điện thoại: cả phần dưới đầu trang cuộn chung, để ô tìm không chiếm chỗ của thẻ. */}
      <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
        <FilterBar dense>
          <SearchInput
            value={tim}
            onChange={setTim}
            placeholder="Tìm mã lệnh, khách"
            label="Tìm lệnh hoặc khách"
            width={240}
          />
          <span className="text-k-sm text-[var(--ink-3)]" role="status">
            {hien.length < board.dong.length
              ? `${hien.length} trong ${board.dong.length} lệnh`
              : `${board.dong.length} lệnh`}
          </span>
        </FilterBar>

        {hien.length === 0 ? (
          <div className="min-h-0 flex-1">
            {board.dong.length === 0 ? (
              <Empty
                headline="Không có lệnh nào đang mở"
                reason="Trang này chỉ bày lệnh đã duyệt và đang làm. Lệnh nháp, chờ duyệt hoặc đã xong nằm ở Mọi lệnh."
                next={
                  <Btn icon="lenh" primary href="/exec/production/so-lenh">
                    Xem mọi lệnh
                  </Btn>
                }
              />
            ) : (
              <Empty
                headline="Không lệnh nào khớp"
                reason="Bộ lọc hoặc ô tìm đang thu hẹp danh sách."
                next={
                  <Btn
                    icon="boLoc"
                    primary
                    onClick={() => {
                      doiLoc(null)
                      setTim('')
                    }}
                  >
                    Xem tất cả
                  </Btn>
                }
              />
            )}
          </div>
        ) : (
          <>
            {/* Vùng cuộn là chính khung lưới, nên hàng tiêu đề cột mới dính được. */}
            <div className="min-h-0 flex-1 max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
              <Grid minWidth={1040 + (board.cot.length - 4) * 84} size="md">
                <GridHead
                  groups={
                    <>
                      <Th rows={2} width={158}>
                        Lệnh
                      </Th>
                      <Th rows={2} num width={78}>
                        Hạn xuất
                      </Th>
                      <Th rows={2} width={104}>
                        Còn lại
                      </Th>
                      <Th group sep span={board.cot.length}>
                        Đã làm
                      </Th>
                      {board.co_gia_cong && (
                        <Th rows={2} num width={110}>
                          Ở gia công
                        </Th>
                      )}
                      <Th group sep span={PHONG.length}>
                        Đang vướng ở phòng
                      </Th>
                    </>
                  }
                >
                  {board.cot.map((c, i) => (
                    <Th key={c.code} num width={84} sep={i === 0}>
                      {c.label}
                    </Th>
                  ))}
                  {PHONG.map((p, i) => (
                    <Th key={p} sep={i === 0}>
                      {p}
                    </Th>
                  ))}
                </GridHead>
                {nhom.map((n) => (
                  <GridBody key={n.ten}>
                    <GroupRow name={n.ten} meta={`${n.dong.length} lệnh`} cols={soCot} />
                    {n.dong.map((d) => (
                      <DongLenh key={d.id} d={d} board={board} onMo={() => mo(d.id)} />
                    ))}
                  </GridBody>
                ))}
              </Grid>
            </div>

            <div className="flex flex-col gap-4 px-[var(--gutter)] py-3 md:hidden">
              {nhom.map((n) => (
                <section key={n.ten}>
                  <h2 className="text-k-body mb-1.5 flex justify-between font-semibold">
                    {n.ten}
                    <span className="text-k-sm font-normal text-[var(--ink-3)]">
                      {n.dong.length} lệnh
                    </span>
                  </h2>
                  <ul className="divide-y divide-[var(--hair)] border border-[var(--line)] bg-[var(--surface-card)]">
                    {n.dong.map((d) => (
                      <li key={d.id}>
                        <TheLenh d={d} board={board} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </ScreenFrame>
  )
}
