'use client'

import '../ton-ma.css'
import { useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ApiError, api, apiErrorText } from '@/lib/api'
import { docDanGia } from '@/lib/kho-sua-gia'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  Rong,
  ThanhLoc,
  ThanhTT,
} from '../../_erp/khung'
import { docSoVn } from '../../_erp/o-nhap'

export type MaThieuGia = {
  material_id: string
  code: string
  name: string
  unit: string
  group_name: string | null
  qty_ok: number
}

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const tien = (n: number) => Math.round(n).toLocaleString('vi-VN')

/**
 * ĐIỀN GIÁ NHIỀU MÃ (giá trị tồn B2, bản vẽ SWXCvdRe… mục 3, khuôn F gọn):
 * lưới mã có tồn mà chưa có giá — gõ Đơn giá từng dòng (Enter xuống dòng) hoặc
 * "Dán từ Excel" (Mã · Đơn giá). Ô trống = giữ nguyên. Lưu điền giá cho MỌI dòng
 * nhập do Kho ghi còn thiếu giá của mã đó, ghi nhật ký lý do "Bổ sung giá còn thiếu".
 */
export function DienGiaScreen({
  rows,
  coTheSua,
}: {
  rows: MaThieuGia[]
  coTheSua: boolean
}) {
  const router = useRouter()
  const [chu, setChu] = useState<Record<string, string>>({})
  const [moDan, setMoDan] = useState(false)
  const [dan, setDan] = useState('')
  const [baoDan, setBaoDan] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [bao, setBao] = useState<string | null>(null)
  const oRef = useRef<Record<string, HTMLInputElement | null>>({})

  const giaCua = (id: string) => {
    const t = chu[id]?.trim()
    return t ? docSoVn(t) : null
  }
  const daGo = rows.filter((r) => (giaCua(r.material_id) ?? 0) > 0)
  const sai = rows.filter(
    (r) => chu[r.material_id]?.trim() && !((giaCua(r.material_id) ?? 0) > 0),
  )
  const tong = daGo.reduce((s, r) => s + r.qty_ok * (giaCua(r.material_id) ?? 0), 0)
  const conTrong = rows.length - daGo.length - sai.length

  const toi = (id: string) => {
    oRef.current[id]?.focus()
    oRef.current[id]?.select()
  }
  const chan = !coTheSua
    ? 'Trưởng kho hoặc Kế toán trưởng mới lưu được giá.'
    : sai.length > 0
      ? `${sai.length} ô giá không đọc được — bấm để tới ô đó`
      : daGo.length === 0
        ? 'Chưa gõ giá mã nào'
        : null

  const phimO = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      const sau = rows[i + 1]
      if (sau) toi(sau.material_id)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const truoc = rows[i - 1]
      if (truoc) toi(truoc.material_id)
    }
  }

  const apDan = () => {
    const r = docDanGia(
      dan,
      rows.map((x) => x.code),
    )
    const theoMa = new Map(rows.map((x) => [x.code, x.material_id]))
    const moi = { ...chu }
    for (const [ma, g] of r.gia) moi[theoMa.get(ma)!] = g.toLocaleString('vi-VN')
    setChu(moi)
    setBaoDan(
      `Đã điền ${r.gia.size} mã` +
        (r.khongKhop.length
          ? ` · ${r.khongKhop.length} dòng không khớp mã trong danh sách (bỏ qua)`
          : ''),
    )
    if (r.gia.size > 0) {
      setMoDan(false)
      setDan('')
    }
  }

  const luu = async () => {
    if (chan) {
      if (sai[0]) toi(sai[0].material_id)
      return
    }
    setBusy(true)
    setLoi(null)
    try {
      const kq = await api<{ ma: number; dong: number; bo_qua: string[] }>(
        '/api/dept/warehouse/stock/dien-gia',
        {
          method: 'POST',
          body: {
            items: daGo.map((r) => ({
              material_id: r.material_id,
              gia: giaCua(r.material_id),
            })),
          },
        },
      )
      setBao(
        `Đã điền giá ${kq.ma} mã (${kq.dong} dòng nhập)` +
          (kq.bo_qua.length
            ? ` · ${kq.bo_qua.length} mã không còn dòng nào thiếu giá`
            : ''),
      )
      setChu({})
      router.refresh()
    } catch (e) {
      setLoi(e instanceof ApiError ? apiErrorText(e, 'Chưa lưu được') : 'Chưa lưu được')
    } finally {
      setBusy(false)
    }
  }

  return (
    <KhoKhung label="Điền giá nhiều mã">
      <DauTrang
        crumb={
          <>
            <Link href="/warehouse/ton">Tồn kho</Link> ›{' '}
            <Link href="/warehouse/ton?ro=chua_gia">Chưa có giá</Link> ›
          </>
        }
        title="Điền giá nhiều mã"
        ctx={
          <>
            <b>{fmt(rows.length)}</b> mã có tồn mà chưa có đơn giá
          </>
        }
        actions={
          <ApNhom>
            <ApNut primary onClick={chan ? undefined : () => void luu()} why={chan}>
              {busy ? 'Đang lưu…' : `Lưu ${daGo.length} mã`}
            </ApNut>
            <ApNut onClick={() => setMoDan((m) => !m)}>Dán từ Excel</ApNut>
          </ApNhom>
        }
      />
      <ThanhLoc>
        <span className="kh-mut">
          Đơn giá chưa VAT, theo ĐVT của mã · Enter xuống dòng · ô để trống thì giữ nguyên
          · lưu xong ghi nhật ký “Bổ sung giá còn thiếu”
        </span>
      </ThanhLoc>
      {moDan && (
        <div className="tm-dan">
          <label htmlFor="dan-gia">
            Dán hai cột từ Excel: <b>Mã</b> và <b>Đơn giá</b> (cột khác có cũng được)
          </label>
          <textarea
            id="dan-gia"
            rows={5}
            value={dan}
            onChange={(e) => setDan(e.target.value)}
            placeholder={'BB-0123\t85.000\nDIN0040\t1.250.000'}
          />
          <div>
            <button type="button" className="kh-btn p" onClick={apDan}>
              Điền vào lưới
            </button>{' '}
            <button type="button" className="kh-btn" onClick={() => setMoDan(false)}>
              Đóng
            </button>
          </div>
        </div>
      )}
      {(bao || baoDan || loi) && (
        <p
          className={loi ? 'tm-bao kh-stop' : 'tm-bao kh-ok'}
          role={loi ? 'alert' : 'status'}
        >
          {loi ? `Chưa lưu được: ${loi}` : (bao ?? baoDan)}
        </p>
      )}
      {rows.length === 0 ? (
        <Rong
          tieuDe="Mọi mã có tồn đều đã có giá"
          lyDo="Không còn mã nào chưa có đơn giá — giá trị tồn đã tính đủ."
          tiep={
            <Link href="/warehouse/ton" className="kh-btn">
              Về Tồn kho
            </Link>
          }
        />
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Mã chưa có giá">
            <colgroup>
              <col style={{ width: 110 }} />
              <col />
              <col style={{ width: 190 }} />
              <col style={{ width: 64 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 130 }} />
              <col style={{ width: 140 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên vật tư</th>
                <th>Nhóm</th>
                <th>ĐVT</th>
                <th className="r">Dùng được</th>
                <th className="r">Đơn giá</th>
                <th className="r">Giá trị</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const g = giaCua(r.material_id)
                const hong = !!chu[r.material_id]?.trim() && !((g ?? 0) > 0)
                return (
                  <tr key={r.material_id} className="d">
                    <td className="kh-ma">{r.code}</td>
                    <td title={r.name}>{r.name}</td>
                    <td className="kh-mut" title={r.group_name ?? ''}>
                      {r.group_name ?? '—'}
                    </td>
                    <td className="kh-mut">{r.unit}</td>
                    <td className="r kh-num">{fmt(r.qty_ok)}</td>
                    <td className="r">
                      <input
                        ref={(el) => {
                          oRef.current[r.material_id] = el
                        }}
                        className={['kh-o num tm-o-gia', hong ? 'need' : '']
                          .filter(Boolean)
                          .join(' ')}
                        value={chu[r.material_id] ?? ''}
                        onChange={(e) =>
                          setChu({ ...chu, [r.material_id]: e.target.value })
                        }
                        onKeyDown={(e) => phimO(e, i)}
                        onFocus={(e) => e.currentTarget.select()}
                        inputMode="decimal"
                        autoComplete="off"
                        disabled={!coTheSua}
                        aria-label={`Đơn giá ${r.code}`}
                      />
                    </td>
                    <td className="r kh-num">
                      {g && g > 0 ? (
                        tien(g * r.qty_ok)
                      ) : (
                        <span className="kh-empty">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>
                  {daGo.length} / {rows.length} mã đã gõ giá · {conTrong} ô trống giữ
                  nguyên
                  {sai.length > 0 && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        className="kh-lnk kh-stop"
                        onClick={() => toi(sai[0].material_id)}
                      >
                        {sai.length} ô không đọc được ›
                      </button>
                    </>
                  )}
                </td>
                <td className="r kh-num">{tong > 0 ? tien(tong) : ''}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <ThanhTT
        left="Giá theo đơn mua không sửa ở đây — Cung ứng sửa trên đơn"
        right={
          <>
            <b>{rows.length}</b> mã
          </>
        }
      />
    </KhoKhung>
  )
}
