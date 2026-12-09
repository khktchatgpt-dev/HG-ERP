'use client'

import { useEffect, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ApiError, api, apiErrorText } from '@/lib/api'
import { LY_DO_GIA, lechGia, nhanLyDoGia, type MaLyDoGia } from '@/lib/kho-sua-gia'
import type { ChiTietGia } from '@/modules/dept/warehouse/gia-tri-ton.service'
import { docSoVn } from '../_erp/o-nhap'
import type { TonRow } from './TonKhoScreen'

const tien = (n: number) => Math.round(n).toLocaleString('vi-VN')
const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * ĐIỀN / SỬA ĐƠN GIÁ trong khung mã (giá trị tồn B2, bản vẽ SWXCvdRe… mục 3).
 *
 *  · Mã CHƯA có giá: ô đỏ mở sẵn — gõ giá là điền cho mọi dòng nhập do Kho ghi
 *    còn thiếu giá (route `dien-gia`, cùng đường với "Điền giá nhiều mã").
 *  · Mã đã có giá: nút "Sửa đơn giá" — chọn dòng nhập do Kho ghi, giá mới, lý do.
 *  · Dòng theo đơn mua / phiếu đảo / tháng đã chốt: không có ô, nói lý do tại chỗ.
 * Quyền: trưởng kho / Kế toán trưởng (server kiểm lại). Mỗi lần đổi vào nhật ký.
 */
export function SuaGia({
  row,
  coTheSua,
  onXong,
}: {
  row: TonRow
  coTheSua: boolean
  onXong: (cau: string) => void
}) {
  const router = useRouter()
  const [d, setD] = useState<ChiTietGia | null>(null)
  const [loiTai, setLoiTai] = useState<string | null>(null)
  const [lan, setLan] = useState(0)
  const chuaGia = row.don_gia == null && row.qty_ok > 0
  const [mo, setMo] = useState(chuaGia && coTheSua)
  const [chon, setChon] = useState<string | null>(null)
  const [chu, setChu] = useState('')
  const [lyDo, setLyDo] = useState<MaLyDoGia>(chuaGia ? 'bo_sung' : 'nham')
  const [ghiChu, setGhiChu] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [daThu, setDaThu] = useState(false)

  useEffect(() => {
    let huy = false
    api<ChiTietGia>(`/api/dept/warehouse/stock/${row.material_id}/gia`)
      .then((x) => !huy && setD(x))
      .catch((e) => !huy && setLoiTai(apiErrorText(e, 'Không tải được giá của mã')))
    return () => {
      huy = true
    }
  }, [row.material_id, lan])

  if (loiTai) return <p className="kh-mut tm-gia-ghi">{loiTai}</p>
  if (!d) return null

  const suaDuoc = d.dong.filter((x) => x.vi_sao == null && x.qty > 0)
  const dongChon =
    suaDuoc.find((x) => x.id === (chon ?? d.mac_dinh)) ?? suaDuoc[0] ?? null
  // Không dòng nào sửa được: nói vì sao (dòng mới nhất) — thường là "giá theo đơn mua".
  const viSao = suaDuoc.length === 0 ? (d.dong[0]?.vi_sao ?? null) : null

  const gia = chu.trim() === '' ? null : docSoVn(chu)
  const thamChieu = chuaGia ? null : (dongChon?.unit_cost ?? row.don_gia)
  const canhBao = gia ? lechGia(gia, thamChieu) : null
  const chan =
    gia == null || gia <= 0
      ? 'Gõ đơn giá (lớn hơn 0)'
      : lyDo === 'khac' && !ghiChu.trim()
        ? 'Lý do "Khác" cần ghi chú'
        : !chuaGia && !dongChon
          ? 'Chọn dòng nhập cần sửa'
          : null

  const ghi = async () => {
    setDaThu(true)
    if (chan || busy || gia == null) return
    setBusy(true)
    setLoi(null)
    try {
      if (chuaGia) {
        const kq = await api<{ dong: number }>('/api/dept/warehouse/stock/dien-gia', {
          method: 'POST',
          body: { items: [{ material_id: row.material_id, gia }] },
        })
        if (kq.dong === 0) throw new Error('Không còn dòng nhập nào thiếu giá để điền.')
        onXong(`Đã điền giá ${tien(gia)} đ cho ${row.code} (${kq.dong} dòng nhập).`)
      } else if (dongChon) {
        await api(`/api/dept/warehouse/stock/${row.material_id}/gia`, {
          method: 'POST',
          body: {
            movement_id: dongChon.id,
            gia_cu: dongChon.unit_cost,
            gia_moi: gia,
            ly_do: lyDo,
            ghi_chu: ghiChu.trim() || null,
          },
        })
        onXong(`Đã sửa giá ${row.code} ở ${dongChon.doc_code ?? 'dòng nhập'}: ${dongChon.unit_cost == null ? 'trống' : tien(dongChon.unit_cost)} → ${tien(gia)} đ.`) // prettier-ignore
      }
      setMo(false)
      setChu('')
      setGhiChu('')
      setDaThu(false)
      setLan((n) => n + 1)
      router.refresh()
    } catch (e) {
      setLoi(
        e instanceof ApiError
          ? apiErrorText(e, 'Chưa lưu được giá')
          : e instanceof Error
            ? e.message
            : 'Chưa lưu được giá',
      )
    } finally {
      setBusy(false)
    }
  }
  const phim = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Escape' && !chuaGia) setMo(false)
  }

  return (
    <div className="tm-gia">
      {viSao ? (
        <p className="tm-gia-ghi">{viSao}</p>
      ) : !coTheSua ? (
        <p className="tm-gia-ghi kh-mut">
          Trưởng kho hoặc Kế toán trưởng điền / sửa giá.
        </p>
      ) : !mo ? (
        <button type="button" className="kh-btn" onClick={() => setMo(true)}>
          Sửa đơn giá
        </button>
      ) : (
        <form
          className="tm-cn"
          aria-label={`${chuaGia ? 'Điền' : 'Sửa'} đơn giá ${row.code}`}
          onKeyDown={phim}
          onSubmit={(e) => {
            e.preventDefault()
            void ghi()
          }}
        >
          <div className="h">
            <b>{chuaGia ? 'Điền đơn giá' : 'Sửa đơn giá'}</b>
            {!chuaGia && (
              <button type="button" className="kh-lnk" onClick={() => setMo(false)}>
                Đóng
              </button>
            )}
          </div>
          {chuaGia ? (
            <p className="kh-mut" style={{ margin: 0 }}>
              Điền cho {suaDuoc.filter((x) => x.unit_cost == null).length} dòng nhập còn
              thiếu giá ({suaDuoc[0]?.doc_code ?? '—'}…).
            </p>
          ) : (
            <label className="o">
              <span>Dòng nhập</span>
              <select
                className="kh-o"
                value={dongChon?.id ?? ''}
                onChange={(e) => setChon(e.target.value)}
                aria-label={`Dòng nhập cần sửa giá ${row.code}`}
              >
                {suaDuoc.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.doc_code ?? '—'} · {dm(x.ngay)} · {fmt(x.qty)} ·{' '}
                    {x.unit_cost == null ? 'chưa giá' : tien(x.unit_cost)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="o">
            <span>
              Đơn giá mới (đ / {row.unit}, chưa VAT)
              {dongChon?.unit_cost != null &&
                !chuaGia &&
                ` · đang ${tien(dongChon.unit_cost)}`}
            </span>
            <input
              className={['kh-o num', daThu && (gia == null || gia <= 0) ? 'need' : '']
                .filter(Boolean)
                .join(' ')}
              value={chu}
              onChange={(e) => setChu(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              placeholder="gõ giá"
              aria-label={`Đơn giá mới ${row.code}`}
            />
          </label>
          {gia != null && gia > 0 && (
            <div className="cn">
              Giá trị {chuaGia ? 'thêm' : 'theo giá mới'} ≈{' '}
              <b className="kh-num">{tien(gia * row.qty_ok)}</b> đ
              {canhBao && <span className="kh-warn"> · {canhBao}</span>}
            </div>
          )}
          <label className="o">
            <span>Lý do</span>
            <select
              className="kh-o"
              value={lyDo}
              onChange={(e) => setLyDo(e.target.value as MaLyDoGia)}
              aria-label={`Lý do sửa giá ${row.code}`}
            >
              {LY_DO_GIA.map((x) => (
                <option key={x.ma} value={x.ma}>
                  {x.nhan}
                </option>
              ))}
            </select>
          </label>
          <label className="o">
            <span>Ghi chú</span>
            <input
              className="kh-o"
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder={
                lyDo === 'khac' ? 'bắt buộc khi lý do "Khác"' : 'vd. số hoá đơn'
              }
              aria-label={`Ghi chú sửa giá ${row.code}`}
            />
          </label>
          {(loi || (daThu && chan)) && (
            <p className="chan kh-stop" role="alert">
              {loi ? `Chưa lưu được: ${loi}` : chan}
            </p>
          )}
          <button type="submit" className="kh-btn p" aria-disabled={busy || undefined}>
            {busy ? 'Đang lưu…' : 'Lưu giá'}
          </button>
        </form>
      )}

      {d.nhat_ky.length > 0 && (
        <div className="tm-gia-ls">
          <span className="kh-mut">Lịch sử giá</span>
          {d.nhat_ky.slice(0, 4).map((n) => (
            <span key={n.id}>
              {dm(n.changed_at.slice(0, 10))} ·{' '}
              {n.old_cost == null ? 'trống' : tien(n.old_cost)} →{' '}
              <b className="kh-num">{tien(n.new_cost)}</b> · {nhanLyDoGia(n.reason)}
              {n.changed_by && <span className="kh-mut"> · {n.changed_by}</span>}
            </span>
          ))}
        </div>
      )}
      {!coTheSua && chuaGia && (
        <Link href="/warehouse/ton?ro=chua_gia" className="kh-lnk">
          Xem các mã chưa có giá
        </Link>
      )}
    </div>
  )
}
