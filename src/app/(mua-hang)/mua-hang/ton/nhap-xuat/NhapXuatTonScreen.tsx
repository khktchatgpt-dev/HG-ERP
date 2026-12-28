'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { downloadCsv } from '@/lib/csv'
import {
  coPhatSinh,
  congNhom,
  daHet,
  tongTheoNhom,
  type DongNxtMua,
  type TongNhom,
} from '@/lib/nxt-cung-ung'
import { khop } from '../../_erp/chon-nhom'
import {
  ChipLoc,
  ChonLoc,
  DauTrang,
  HangLoc,
  INPUT,
  NUM,
  Nut,
  TD,
  TF,
  TH,
  ThanhDuoi,
  Trang,
} from '../../_erp/ui'
import { TheTon } from '../the-ton'

type Xem = 'nhom' | 'ma'
type Loc = 'ps' | 'ton' | 'het' | 've' | 'all'
const LOC: { id: Loc; label: string; test: (r: DongNxtMua) => boolean }[] = [
  { id: 'ps', label: 'Có nhập xuất', test: coPhatSinh },
  { id: 'ton', label: 'Còn tồn', test: (r) => r.cuoi > 0 },
  { id: 'het', label: 'Đã dùng hết', test: daHet },
  { id: 've', label: 'Đang về', test: (r) => r.ve > 0 },
  { id: 'all', label: 'Tất cả', test: () => true },
]
const MOI_NHOM = '*'
const MOT_LUOT = 200

const sl = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const tien = (n: number) => Math.round(n).toLocaleString('vi-VN')
const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('/')

/** Các tháng từ `dau` tới `cuoi`, mới trước. */
function dsThang(dau: string, cuoi: string): string[] {
  const out: string[] = []
  let [y, m] = cuoi.split('-').map(Number)
  for (let i = 0; i < 60; i++) {
    const k = `${y}-${String(m).padStart(2, '0')}`
    if (k < dau) break
    out.push(k)
    m--
    if (m === 0) {
      m = 12
      y--
    }
  }
  return out
}

/**
 * NHẬP XUẤT TỒN CỦA CUNG ỨNG (28/12/2026) — hai mức trên một sổ: theo NHÓM (cộng tiền,
 * đếm mã) rồi bấm nhóm xuống từng MÃ (số lượng + hàng đang về). Số lượng không cộng qua
 * các mã vì mỗi mã một đơn vị tính.
 */
export function NhapXuatTonScreen({
  rows,
  ky,
  tu,
  den,
  thangDau,
  thangNay,
}: {
  rows: DongNxtMua[]
  ky: string
  tu: string
  den: string
  thangDau: string
  thangNay: string
}) {
  const router = useRouterBao()
  const [dangChay, batDau] = useTransition()
  const [xem, setXem] = useState<Xem>('nhom')
  const [nhom, setNhom] = useState(MOI_NHOM)
  const [loc, setLoc] = useState<Loc>('ps')
  const [q, setQ] = useState('')
  const [hien, setHien] = useState(MOT_LUOT)

  const cacNhom = useMemo(() => tongTheoNhom(rows), [rows])
  const tong = useMemo(() => congNhom('', rows), [rows])
  const timCo = q.trim() !== ''
  const trongNhom = useMemo(
    () =>
      rows.filter(
        (r) =>
          (nhom === MOI_NHOM || r.nhom === nhom) &&
          (!q.trim() || khop(q, r.code, r.name, r.nhom)),
      ),
    [rows, nhom, q],
  )
  const kept = trongNhom.filter(LOC.find((l) => l.id === loc)!.test)
  // Gõ tìm là đi tìm một mã → sang bảng theo mã, khỏi phải bấm thêm.
  const bang: Xem = timCo ? 'ma' : xem

  const moNhom = (n: string, l: Loc = 'ps') => {
    setNhom(n)
    setLoc(l)
    setHien(MOT_LUOT)
    setXem('ma')
  }

  const xuat = () =>
    bang === 'nhom'
      ? downloadCsv(`nhap-xuat-ton-theo-nhom-${ky}.csv`, cacNhom, [
          { key: 'nhom', header: 'Nhóm vật tư' },
          { key: 'soMa', header: 'Số mã' },
          { key: 'gtDau', header: 'Tồn đầu (đ)', get: (r) => Math.round(r.gtDau) },
          { key: 'gtNhap', header: 'Nhập (đ)', get: (r) => Math.round(r.gtNhap) },
          { key: 'gtKiemKe', header: 'Trong đó kiểm kê (đ)', get: (r) => Math.round(r.gtKiemKe) }, // prettier-ignore
          { key: 'gtXuat', header: 'Xuất (đ)', get: (r) => Math.round(r.gtXuat) },
          { key: 'gtCuoi', header: 'Tồn cuối (đ)', get: (r) => Math.round(r.gtCuoi) },
          { key: 'maTon', header: 'Mã còn tồn' },
          { key: 'maHet', header: 'Mã đã dùng hết' },
          { key: 'maVe', header: 'Mã đang về' },
          { key: 'thieuGia', header: 'Mã chưa có giá' },
        ])
      : downloadCsv(`nhap-xuat-ton-${ky}.csv`, kept, [
          { key: 'nhom', header: 'Nhóm vật tư' },
          { key: 'code', header: 'Mã' },
          { key: 'name', header: 'Tên vật tư' },
          { key: 'unit', header: 'ĐVT' },
          { key: 'dau', header: 'Tồn đầu' },
          { key: 'nhap', header: 'Nhập' },
          { key: 'kiemKe', header: 'Trong đó kiểm kê' },
          { key: 'xuat', header: 'Xuất' },
          { key: 'cuoi', header: 'Tồn cuối' },
          { key: 've', header: 'Đang về' },
          { key: 'po', header: 'Đơn mua', get: (r) => r.po?.code ?? '' },
          { key: 'eta', header: 'Hẹn về', get: (r) => (r.eta ? dmy(r.eta) : '') },
          { key: 'gtCuoi', header: 'Giá trị tồn (đ)', get: (r) => (r.gtCuoi == null ? '' : Math.round(r.gtCuoi)) }, // prettier-ignore
        ])

  return (
    <Trang>
      <DauTrang
        eyebrow="Mua hàng"
        title="Tồn kho"
        actions={
          <>
            <Nut onClick={xuat}>Xuất Excel</Nut>
            <Nut chinh href="/mua-hang/don/moi">
              + Đơn mua mới
            </Nut>
          </>
        }
        facts={[
          { k: 'Kỳ', v: `${dmy(tu)} – ${dmy(den)}` },
          { k: 'Tồn đầu kỳ', v: `${tien(tong.gtDau)} đ` },
          { k: 'Nhập', v: <>{tien(tong.gtNhap)} đ<TienKiemKe n={tong.gtKiemKe} dv /></> }, // prettier-ignore
          { k: 'Xuất', v: `${tien(tong.gtXuat)} đ` },
          { k: 'Tồn cuối kỳ', v: `${tien(tong.gtCuoi)} đ` },
          ...(tong.thieuGia > 0
            ? [{ k: 'Chưa gồm', v: `${tong.thieuGia} mã chưa có giá`, tone: 'warn' as const }] // prettier-ignore
            : []),
        ]}
      />
      <TheTon dang="ky" />
      <HangLoc>
        <ChonLoc
          label="Kỳ"
          value={ky}
          onChange={(v) => batDau(() => router.push(`/mua-hang/ton/nhap-xuat?ky=${v}`))}
          options={[
            ...dsThang(thangDau, ky !== 'nam' && ky > thangNay ? ky : thangNay).map(
              (t) => ({ value: t, label: `Tháng ${t.slice(5)}/${t.slice(0, 4)}` }),
            ),
            { value: 'nam', label: `Từ đầu năm ${thangNay.slice(0, 4)}` },
          ]}
        />
        <ChipLoc on={bang === 'nhom'} onClick={() => (setXem('nhom'), setQ(''))}>
          Theo nhóm
        </ChipLoc>
        <ChipLoc on={bang === 'ma'} onClick={() => setXem('ma')}>
          Theo mã
        </ChipLoc>
        <span className="w-[240px]">
          <input
            aria-label="Tìm vật tư"
            className={`${INPUT} py-[4px]`}
            value={q}
            placeholder="Tìm mã, tên vật tư…"
            onChange={(e) => {
              // Bắt đầu tìm từ bảng nhóm thì tìm trên mọi mã, không vướng bộ lọc cũ.
              if (bang === 'nhom') {
                setNhom(MOI_NHOM)
                setLoc('all')
                setXem('ma')
              }
              setQ(e.target.value)
              setHien(MOT_LUOT)
            }}
          />
        </span>
        {bang === 'ma' && (
          <>
            <ChonLoc
              label="Nhóm"
              value={nhom}
              onChange={(v) => (setNhom(v), setHien(MOT_LUOT))}
              options={[
                { value: MOI_NHOM, label: 'tất cả' },
                ...cacNhom.map((g) => ({ value: g.nhom, label: g.nhom })),
              ]}
            />
            {LOC.map((l) => (
              <ChipLoc
                key={l.id}
                on={loc === l.id}
                count={trongNhom.filter(l.test).length}
                onClick={() => (setLoc(l.id), setHien(MOT_LUOT))}
              >
                {l.label}
              </ChipLoc>
            ))}
          </>
        )}
      </HangLoc>

      <div
        className={`min-h-0 flex-1 overflow-auto bg-[var(--surface-card)] ${dangChay ? 'opacity-50' : ''}`}
        aria-busy={dangChay}
      >
        {bang === 'nhom' ? (
          <BangNhom ds={cacNhom} tong={tong} onMo={moNhom} />
        ) : (
          <BangMa rows={kept.slice(0, hien)} />
        )}
        {bang === 'ma' && kept.length > hien && (
          <div className="p-3 text-center">
            <Nut onClick={() => setHien((n) => n + MOT_LUOT)}>
              Hiện thêm {Math.min(MOT_LUOT, kept.length - hien)} mã
            </Nut>
          </div>
        )}
      </div>
      <ThanhDuoi
        left={
          <span>
            {bang === 'nhom'
              ? 'Bấm tên nhóm để xem số lượng từng mã'
              : 'Đang về là số hiện nay, chỉ tính đơn đã duyệt'}
          </span>
        }
        right={
          bang === 'nhom'
            ? `${cacNhom.length} nhóm · ${rows.length.toLocaleString('vi-VN')} mã`
            : `${Math.min(hien, kept.length).toLocaleString('vi-VN')} / ${kept.length.toLocaleString('vi-VN')} mã`
        }
      />
    </Trang>
  )
}

/** Dòng phụ dưới số Nhập: phần do kiểm kê, không phải hàng mua. */
function TienKiemKe({ n, dv }: { n: number; dv?: boolean }) {
  if (Math.round(n) === 0) return null
  return (
    <span className="block text-[11.5px] font-normal text-[var(--ink-2)]">
      {dv ? 'trong đó kiểm kê' : 'kiểm kê'} {tien(n)}
      {dv && ' đ'}
    </span>
  )
}

const PHAI = `${TH} text-right`

function BangNhom({
  ds,
  tong,
  onMo,
}: {
  ds: TongNhom[]
  tong: TongNhom
  onMo: (nhom: string, loc?: Loc) => void
}) {
  const oMa = (g: TongNhom, n: number, loc: Loc) =>
    n > 0 && (
      <button
        type="button"
        className="font-semibold text-[var(--act)] hover:underline"
        onClick={() => onMo(g.nhom, loc)}
      >
        {sl(n)}
      </button>
    )
  return (
    <table
      className="w-full min-w-[900px] border-separate border-spacing-0"
      aria-label="Nhập xuất tồn theo nhóm vật tư"
    >
      <thead>
        <tr>
          <th className={TH}>Nhóm vật tư</th>
          <th className={PHAI}>Tồn đầu (đ)</th>
          <th className={PHAI}>Nhập (đ)</th>
          <th className={PHAI}>Xuất (đ)</th>
          <th className={PHAI}>Tồn cuối (đ)</th>
          <th className={PHAI} title="Số mã còn tồn cuối kỳ">
            Mã còn
          </th>
          <th className={PHAI} title="Số mã có xuất trong kỳ và cuối kỳ không còn">
            Mã hết
          </th>
          <th className={PHAI} title="Số mã đang có đơn đã duyệt chưa về">
            Mã về
          </th>
          <th
            className={PHAI}
            title="Số mã chưa có giá — tiền của nhóm chưa gồm các mã này"
          >
            Chưa giá
          </th>
        </tr>
      </thead>
      <tbody>
        {ds.map((g) => (
          <tr key={g.nhom} className="hover:bg-[var(--surface-hover)]">
            <td className={TD}>
              <button
                type="button"
                className="text-left font-semibold text-[var(--act)] hover:underline"
                onClick={() => onMo(g.nhom, g.maNhap + g.maXuat > 0 ? 'ps' : 'all')}
              >
                {g.nhom}
              </button>
            </td>
            <td className={`${TD} ${NUM}`}>{g.gtDau ? tien(g.gtDau) : ''}</td>
            <td className={`${TD} ${NUM}`}>
              {g.gtNhap ? tien(g.gtNhap) : ''}
              <TienKiemKe n={g.gtKiemKe} />
            </td>
            <td className={`${TD} ${NUM}`}>{g.gtXuat ? tien(g.gtXuat) : ''}</td>
            <td className={`${TD} ${NUM} font-bold`}>{g.gtCuoi ? tien(g.gtCuoi) : ''}</td>
            <td className={`${TD} ${NUM}`}>{oMa(g, g.maTon, 'ton')}</td>
            <td className={`${TD} ${NUM}`}>{oMa(g, g.maHet, 'het')}</td>
            <td className={`${TD} ${NUM}`}>{oMa(g, g.maVe, 've')}</td>
            <td className={`${TD} ${NUM} text-[var(--warn)]`}>{g.thieuGia || ''}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td className={TF}>Cộng {ds.length} nhóm</td>
          <td className={`${TF} ${NUM}`}>{tien(tong.gtDau)}</td>
          <td className={`${TF} ${NUM}`}>
            {tien(tong.gtNhap)}
            <TienKiemKe n={tong.gtKiemKe} />
          </td>
          <td className={`${TF} ${NUM}`}>{tien(tong.gtXuat)}</td>
          <td className={`${TF} ${NUM}`}>{tien(tong.gtCuoi)}</td>
          <td className={`${TF} ${NUM}`}>{sl(tong.maTon)}</td>
          <td className={`${TF} ${NUM}`}>{sl(tong.maHet)}</td>
          <td className={`${TF} ${NUM}`}>{sl(tong.maVe)}</td>
          <td className={`${TF} ${NUM}`}>{tong.thieuGia || ''}</td>
        </tr>
      </tfoot>
    </table>
  )
}

function BangMa({ rows }: { rows: DongNxtMua[] }) {
  return (
    <table
      className="w-full min-w-[900px] border-separate border-spacing-0"
      aria-label="Nhập xuất tồn theo mã vật tư"
    >
      <thead>
        <tr>
          <th className={TH}>Mã</th>
          <th className={TH}>Tên vật tư</th>
          <th className={TH}>ĐVT</th>
          <th className={PHAI}>Tồn đầu</th>
          <th className={PHAI}>Nhập</th>
          <th className={PHAI}>Xuất</th>
          <th className={PHAI}>Tồn cuối</th>
          <th className={PHAI}>Đang về</th>
          <th className={TH}>Đơn mua · hẹn về</th>
          <th className={PHAI}>Giá trị tồn (đ)</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={10} className="px-4 py-8 text-center">
              <b>Không có mã nào khớp bộ lọc</b>
              <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                Chọn “Tất cả” hoặc đổi nhóm, đổi kỳ để thấy thêm.
              </div>
            </td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-[var(--surface-hover)]">
            <td className={`${TD} whitespace-nowrap`}>
              <Link
                href={`/mua-hang/vat-tu/${r.id}`}
                className="font-mono font-semibold text-[var(--act)] hover:underline"
              >
                {r.code}
              </Link>
            </td>
            <td className={TD}>{r.name}</td>
            <td className={TD}>{r.unit}</td>
            <td className={`${TD} ${NUM}`}>{r.dau ? sl(r.dau) : ''}</td>
            <td className={`${TD} ${NUM}`}>
              {r.nhap ? sl(r.nhap) : ''}
              {r.kiemKe !== 0 && (
                <span className="block text-[11.5px] text-[var(--ink-2)]">
                  kiểm kê {sl(r.kiemKe)}
                </span>
              )}
            </td>
            <td className={`${TD} ${NUM}`}>{r.xuat ? sl(r.xuat) : ''}</td>
            <td
              className={`${TD} ${NUM} font-bold ${r.cuoi < 0 || daHet(r) ? 'text-[var(--stop)]' : ''}`}
            >
              {sl(r.cuoi)}
            </td>
            <td className={`${TD} ${NUM}`}>{r.ve ? sl(r.ve) : ''}</td>
            <td className={`${TD} whitespace-nowrap`}>
              {r.po && (
                <>
                  <Link
                    href={`/mua-hang/don/${r.po.id}`}
                    className="font-mono text-[var(--act)] hover:underline"
                  >
                    {r.po.code}
                  </Link>
                  {r.po.soDon > 1 && ` +${r.po.soDon - 1}`} ·{' '}
                  {r.eta ? dmy(r.eta) : 'chưa hẹn'}
                </>
              )}
            </td>
            <td className={`${TD} ${NUM}`}>
              {r.gtCuoi != null
                ? r.gtCuoi
                  ? tien(r.gtCuoi)
                  : ''
                : r.cuoi !== 0 && <span className="text-[var(--warn)]">chưa có giá</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
