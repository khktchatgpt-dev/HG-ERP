'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, apiErrorText } from '@/lib/api'
import { NHOM_KHUNG } from '@/lib/khung-ve-ho-so'
import type { KhungVeHoSoKq } from '@/modules/dept/production/khung-ve-ho-so.service'
import type { DinhHinhCtx } from './useDinhHinh'

/** Bản xem trước máy chủ trả về + người xem có được ghi vào hồ sơ không. */
export type KhungXem = KhungVeHoSoKq & { duocGhi: boolean }

type DangMo = { lineId: string; productId: string; ma: string; donVi: string }

/**
 * KHUNG của bảng chi tiết → định mức hồ sơ SP, cho MÃ ĐANG MỞ trên màn Bảng chi tiết
 * (Phần 4 · bước 3, 24/12/2026). Lối vào đứng cạnh ô "Khởi tạo hồ sơ SP" và lo đúng
 * phần ô đó không lo: hồ sơ ĐÃ có định mức sản xuất (`has_profile`) nhưng khung khác
 * bản xưởng đang làm. Mã chưa có định mức vẫn đi ô Khởi tạo — không mở hai cửa cho một việc.
 *
 * Máy chủ so bảng ĐÃ LƯU, không so bản đang gõ → còn thay đổi chưa lưu thì lối vào nói
 * "lưu bảng trước". Mỗi lượt một mã; ghi đúng bản đã xem (`phien`) + các dòng đã tick bỏ.
 */
export function useKhungHoSo(d: DinhHinhCtx) {
  const router = useRouter()
  const { p } = d
  const dong = d.linesHien.find((x) => x.id === d.spLoc)
  const coKhung =
    !!dong &&
    (d.byLine.get(dong.id) ?? []).some(
      (r) =>
        r.kind === 'part' && (r.group_code ?? '').trim().toUpperCase() === NHOM_KHUNG,
    )
  /** Có lối vào: người được ghi hồ sơ + mã đang mở đã có định mức + bảng có dòng khung. */
  const coLoi =
    !!p.canSeedProfile && d.editable && coKhung && !!dong?.product_id && dong.has_profile

  const [mo, setMo] = useState<DangMo | null>(null)
  const [xem, setXem] = useState<KhungXem | null>(null)
  const [tai, setTai] = useState(false)
  const [ghi, setGhi] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [bo, setBo] = useState<ReadonlySet<string>>(new Set())
  // Lượt tải mới nhất thắng: bấm mã khác lúc lượt cũ chưa về thì bỏ kết quả cũ.
  const lan = useRef(0)

  const url = `/api/dept/production/lsx/${p.lsx.id}/khung-ve-ho-so`

  const taiXem = async (m: DangMo): Promise<boolean> => {
    const id = ++lan.current
    setTai(true)
    try {
      const kq = await api<KhungXem>(`${url}?product_id=${m.productId}`)
      if (lan.current !== id) return false
      // Dòng đã tick mà hồ sơ không còn thì rơi khỏi lựa chọn.
      const con = new Set(kq.chiHoSo.map((r) => r.id))
      setBo((cu) => new Set([...cu].filter((x) => con.has(x))))
      setXem(kq)
      return true
    } catch (e) {
      if (lan.current === id) setLoi(apiErrorText(e, 'Không tải được bản xem trước'))
      return false
    } finally {
      if (lan.current === id) setTai(false)
    }
  }

  const moXem = async () => {
    if (!dong?.product_id || d.dirty) return
    const m: DangMo = {
      lineId: dong.id,
      productId: dong.product_id,
      ma: dong.product_code,
      donVi: dong.unit,
    }
    setMo(m)
    setXem(null)
    setBo(new Set())
    setLoi(null)
    await taiXem(m)
  }

  const dongLai = () => {
    lan.current += 1
    setMo(null)
    setXem(null)
    setLoi(null)
    setTai(false)
  }

  const doiBo = (id: string) =>
    setBo((cu) => {
      const n = new Set(cu)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const soGhi = xem ? xem.dem.moi + xem.dem.doi + bo.size : 0
  /** Vì sao chưa bấm Cập nhật được — nói ngay cạnh nút; null = bấm được. */
  const why = !xem
    ? null
    : xem.chan
      ? xem.chan
      : !xem.duocGhi
        ? 'Bạn chưa được ghi định mức vào hồ sơ sản phẩm.'
        : soGhi === 0
          ? xem.dem.chiHoSo > 0
            ? 'Phần còn lại đã khớp — tick dòng muốn bỏ nếu cần.'
            : 'Khung ở hồ sơ đã khớp bảng chi tiết.'
          : null

  const capNhat = async () => {
    if (!mo || !xem || ghi || tai || why) return
    setGhi(true)
    setLoi(null)
    try {
      const kq = await api<{ added: number; updated: number; removed: number }>(url, {
        method: 'POST',
        body: { product_id: mo.productId, phien: xem.phien, bo: [...bo] },
      })
      d.setThongBao(
        `Đã cập nhật khung vào hồ sơ ${xem.sp.code}: sửa ${kq.updated} dòng · thêm ${kq.added} · bỏ ${kq.removed}`,
      )
      dongLai()
      router.refresh()
    } catch (e) {
      // Hai phía vừa đổi → tải lại bản xem trước để người bấm xem lại rồi mới ghi.
      if (e instanceof ApiError && e.code === 'DA_DOI') {
        const ok = await taiXem(mo)
        if (ok)
          setLoi(
            'Bảng chi tiết hoặc định mức hồ sơ vừa có người sửa — bản xem trước đã tải lại, xem lại rồi cập nhật.',
          )
      } else setLoi(apiErrorText(e, 'Không cập nhật được khung vào hồ sơ'))
    } finally {
      setGhi(false)
    }
  }

  return {
    coLoi,
    /** Tờ xem trước đang bày: đúng mã đang mở và bảng không có thay đổi chưa lưu. */
    dangMo: !!mo && mo.lineId === d.spLoc && !d.dirty,
    mo,
    xem,
    tai,
    ghi,
    loi,
    bo,
    soGhi,
    why,
    moXem,
    dongLai,
    doiBo,
    capNhat,
  } as const
}

export type KhungHoSoCtx = ReturnType<typeof useKhungHoSo>
