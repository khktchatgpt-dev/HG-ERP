'use client'

import { useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { NoiNhan } from '@/lib/kho-noi-nhan'
import { doiThongTinXuat, ghepGhiChu, tomTatThongTin } from '@/lib/kho-sua-phieu'
import { HopThoai } from '../../_erp/o-nhap'
import { NoiNhanTim } from '../../_erp/noi-nhan-tim'

const NHAN = { display: 'flex', flexDirection: 'column', gap: 4 } as const
const NHAN_CHU = { fontWeight: 600, color: 'var(--kh-ink2)' } as const

/** Đầu phiếu xuất đang ghi, đã tách theo ô của hộp (`suaPhieuService.dauXuat`). */
export type DauXuatHien = {
  recipient_id: string | null
  /** Tên nơi nhận in trên phiếu (đoạn đầu của "Bên nhận"). */
  noi: string
  nguoi_lay: string
  /** Ghi chú người gõ — không gồm dấu máy. */
  ghi_chu: string
  /** Dấu "[Vượt khả dụng] …" máy ghi khi xuất lấn phần giữ — giữ nguyên, không sửa. */
  dau: string | null
}

/**
 * SỬA THÔNG TIN PHIẾU XUẤT TẠI CHỖ (12/12/2026, chủ dự án: "Có, làm thêm"). Đo: 1/4
 * phiếu xuất từng bị đảo chỉ vì ghi sai nơi nhận (PXK-2026-0058 → 0079). Đổi nơi nhận /
 * người lấy / ghi chú NGAY trên phiếu — không đổi tồn, không đổi giá, bản cũ ở tab Lịch
 * sử. So trước–sau bằng `doiThongTinXuat` (cùng hàm máy chủ dùng).
 */
export function SuaThongTinXuatSheet({
  docId,
  code,
  dau,
  noiNhan,
  gan,
  onClose,
}: {
  docId: string
  code: string
  dau: DauXuatHien
  noiNhan: NoiNhan[]
  gan: string[]
  onClose: () => void
}) {
  const router = useRouterBao()
  const [noi, setNoi] = useState<{ id: string; name: string } | null>(
    dau.recipient_id ? { id: dau.recipient_id, name: dau.noi } : null,
  )
  const [nguoiLay, setNguoiLay] = useState(dau.nguoi_lay)
  const [ghiChu, setGhiChu] = useState(dau.ghi_chu)
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const noteCu = ghepGhiChu(dau.ghi_chu, dau.dau)
  const doi = doiThongTinXuat(
    {
      recipient_id: dau.recipient_id,
      noi: dau.noi,
      nguoi_lay: dau.nguoi_lay,
      note: noteCu,
    },
    {
      recipient_id: noi?.id ?? null,
      noi: noi?.name ?? dau.noi,
      nguoi_lay: nguoiLay,
      note: ghepGhiChu(ghiChu, dau.dau),
    },
  )
  const chan = doi.length === 0 ? 'Chưa đổi thông tin nào' : null

  async function luu() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/warehouse/docs/${encodeURIComponent(docId)}/thong-tin-xuat`, {
        method: 'PUT',
        body: {
          recipient_id: noi?.id ?? null,
          nguoi_lay: nguoiLay,
          note: ghiChu,
          reason: lyDo.trim() || null,
        },
      })
      onClose()
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title={`Sửa thông tin · ${code}`}
      subtitle="Đổi ngay trên phiếu này · không đổi tồn, không đổi giá · bản cũ lưu ở tab Lịch sử"
      onClose={onClose}
      width={560}
      footer={
        <>
          {(loi || chan) && (
            <span
              role={loi ? 'alert' : undefined}
              style={{ marginRight: 'auto', alignSelf: 'center', fontSize: 12 }}
              className={loi ? 'kh-stop' : 'kh-warn'}
            >
              {loi ?? chan}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!chan || busy || undefined}
            onClick={() => void luu()}
          >
            {busy ? 'Đang lưu…' : `Lưu${doi.length ? ` · ${doi.length} thay đổi` : ''}`}
          </button>
        </>
      }
    >
      <div style={NHAN}>
        <span style={NHAN_CHU}>Nơi nhận</span>
        <NoiNhanTim
          id="sua-noi-nhan"
          label="Nơi nhận"
          list={noiNhan}
          gan={gan}
          value={noi}
          onPick={(n) => setNoi({ id: n.id, name: n.name })}
          width={500}
          goiYGan
        />
        {!dau.recipient_id && dau.noi && !noi && (
          <span className="kh-mut" style={{ fontSize: 12 }}>
            Đang ghi “{dau.noi}” — chưa gắn danh mục nơi nhận; để trống là giữ nguyên chữ
            này.
          </span>
        )}
      </div>
      <label style={NHAN}>
        <span style={NHAN_CHU}>Người lấy</span>
        <input
          className="kh-o"
          value={nguoiLay}
          onChange={(e) => setNguoiLay(e.target.value)}
          maxLength={120}
          placeholder="không bắt buộc"
          aria-label="Người lấy"
        />
      </label>
      <label style={NHAN}>
        <span style={NHAN_CHU}>Ghi chú phiếu</span>
        <input
          className="kh-o"
          value={ghiChu}
          onChange={(e) => setGhiChu(e.target.value)}
          maxLength={400}
          placeholder="không bắt buộc"
          aria-label="Ghi chú phiếu"
        />
        {dau.dau && (
          <span className="kh-mut" style={{ fontSize: 12 }}>
            Giữ nguyên vết máy ghi: {dau.dau}
          </span>
        )}
      </label>
      <label style={NHAN}>
        <span className="kh-mut" style={{ fontSize: 11, fontWeight: 700 }}>
          LÝ DO SỬA · KHÔNG BẮT BUỘC
        </span>
        <input
          className="kh-o"
          value={lyDo}
          onChange={(e) => setLyDo(e.target.value)}
          placeholder="ví dụ: ghi nhầm nơi nhận"
          aria-label="Lý do sửa thông tin"
        />
      </label>
      {doi.length > 0 && (
        <div className="kh-mut" style={{ fontSize: 12 }}>
          Sẽ đổi: {tomTatThongTin(doi)}
        </div>
      )}
      <div className="kh-hau">
        Ngày chứng từ và lý do xuất không sửa ở đây (đổi kỳ, đổi nơi tính chi phí) — sai
        thì Đảo phiếu rồi lập lại. Phiếu thuộc kỳ kho đã chốt thì không sửa tại chỗ được.
      </div>
    </HopThoai>
  )
}
