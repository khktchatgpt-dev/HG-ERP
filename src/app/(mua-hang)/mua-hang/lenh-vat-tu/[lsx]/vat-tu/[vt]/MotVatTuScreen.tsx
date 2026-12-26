'use client'

import '../../../vtl.css'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { NccCuaDon } from '@/modules/dept/supply/vat-tu-lenh.service'
import type { LichSuDong } from '@/lib/bang-ke-mua-sua'
import type { ToiHenLai } from '@/lib/hen-lai-don'
import { useRouterBao } from '@/lib/tai-trang'
import {
  chuaVeVtl,
  chuHenVe,
  datThemVtl,
  duongDatThem,
  henVeVtl,
} from '@/lib/vat-tu-san-pham'
import {
  conViec,
  NGUON_HO_SO,
  soVtl,
  type VtlDong,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { TrangThai, useCao } from '../../../o-luoi'
import {
  duongBangKe,
  duongHoSoSp,
  duongTo,
  duongVatTu,
  dvtGon,
  ghiUrl,
  GOC,
  lop,
  type LocUrl,
} from '../../../vtl.shared'
import { DaiGanMa } from '../gan-ma'
import { useHenLai } from '../hen-lai'
import { useGanMa } from '../useGanMa'
import { ghiVuaMo } from '../useVatTu'
import { DaiGoiYTon, DaiKhongDat } from './ghi-lenh'
import { KhoiGhiChu, KhoiLichSu, KhoiTongQuan, soDongLichSu } from './khoi-vat-tu'
import { useGhiLenh } from './useGhiLenh'

const PHIM = '← → vật tư trước / sau · Esc về danh sách'

export type MucVt = 'tong-quan' | 'ghi-chu' | 'lich-su'
export type SpGon = { ten: string; gon: string; sl: number; dvt: string | null }

export type MotVatTuProps = {
  lenh: { id: string; code: string; coBangKe: boolean }
  v: VtlVatTu
  /** Các dòng bảng kê (hay dòng định mức hồ sơ) làm nên vật tư này. */
  dong: VtlDong[]
  spTheoId: Record<string, SpGon>
  /** Phần đầu chung của tên sản phẩm trong lệnh — bỏ đi cho gọn. */
  tienTo: string
  /** Lịch sử sửa theo id dòng bảng kê; null = không đọc được nhật ký. */
  lichSu: Record<string, LichSuDong[]> | null
  /** Vị trí trong tập đang xem ở màn Vật tư + khoá của vật tư trước / sau. */
  viTri: { i: number; n: number; truoc: string | null; sau: string | null }
  /** Bộ lọc của màn Vật tư lúc bấm sang — lối quay về và nút trước / sau mang theo. */
  locUrl: LocUrl
  /** Tên nơi quay về: tên gọn của sản phẩm, hoặc "Cả lệnh". */
  tenVe: string
  /** Sản phẩm đang xem ở màn Vật tư (null = Cả lệnh) — tô hàng của nó ở bảng Dùng ở. */
  spDang: string | null
  mucDau: MucVt
  homNay: string
  capNhat: string
  duocSua: boolean
  /** Đã đặt cho lệnh theo id mã — ô tra mã của dải Gắn mã xếp các mã này lên trước. */
  datTheoMa: Record<string, number>
  /** Người đang xem — quyết định ghi chú nào của lệnh họ xoá được. */
  toi: { id: string; admin: boolean }
  /** Người đang xem ghi hẹn lại được đơn nào (bản rà 8 bước 5). */
  toiHen: ToiHenLai
  /** Nhà cung cấp của đơn gần nhất — ô thông tin (bước 7); null = chưa có đơn / đọc hỏng. */
  ncc: NccCuaDon | null
}

/**
 * VẬT TƯ THEO LỆNH · màn ③ MỘT VẬT TƯ TRONG LỆNH — CSS riêng của khu, không kit.
 * Bản vẽ 7 duyệt 25/12/2026: https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB
 *
 * Câu màn trả lời: vật tư này của lệnh cần bao nhiêu và vì sao, đã đặt ở đơn nào, về
 * theo phiếu nào, còn gì chưa về. Sáu số ở đầu là đúng sáu số của hàng tương ứng trên
 * màn Vật tư; ba bảng bên dưới là phần dò lại từng số: Dùng ở (ra số Cần) · Đơn mua (ra
 * Đã đặt, Chưa về, hẹn) · Nhập kho (ra Đã về).
 *
 * Số liệu chỉ XEM: "Đặt thêm" mở Soạn đơn mua điền sẵn; "Sửa định mức" dẫn tới đúng dòng
 * ở Bảng kê mua (hay hồ sơ sản phẩm khi số cần lấy từ định mức hồ sơ). Hai thứ GHI được
 * tại đây là của riêng lệnh này (bảng 0332): ghi chú, và dấu "không phải đặt" kèm lý do.
 *
 * Vật tư CHƯA CÓ MÃ có thêm nút "Gắn mã" ở đầu trang (bản rà 8 bước 2, duyệt 25/12/2026):
 * cùng dải và cùng lượt ghi với màn Vật tư (`../gan-ma.tsx`, `../useGanMa.ts`).
 *
 * Bản rà 8 bước 5–8 (26/12/2026): tab Tổng quan hai cột — Đơn mua lên đầu, mỗi đơn đang
 * chờ hàng có nút "Ghi hẹn lại" (`../hen-lai.tsx`, ghi bằng route dời hẹn của đơn mua);
 * cột phải là ô thông tin (`o-thong-tin.tsx`); tồn kho đủ bù thì có dải gợi ý một bấm
 * "Dùng tồn kho, không đặt"; bàn phím ← → sang vật tư trước / sau, Esc về danh sách.
 */
export function MotVatTuScreen(p: MotVatTuProps) {
  const { v, lenh } = p
  const { goc, cao } = useCao()
  const router = useRouterBao()
  const [muc, setMucS] = useState<MucVt>(p.mucDau)
  const [hoi, setHoi] = useState(false)
  const g = useGhiLenh(lenh.id, v)
  const hl = useHenLai({ lsxId: lenh.id, homNay: p.homNay, toi: p.toiHen })
  const dsVt = useMemo(() => [v], [v])
  const gm = useGanMa({
    vatTu: dsVt,
    dong: p.dong,
    spDang: p.spDang,
    duocSua: p.duocSua,
  })
  // null = vật tư đã có mã; không gắn được ở đây (số cần từ định mức hồ sơ) thì không có nút.
  const ganDuoc = p.duocSua && !!gm.dichCua(v.key)?.duoc

  // Quay lại màn Vật tư thì dòng của vật tư vừa xem được tô và cuộn vào tầm nhìn.
  useEffect(() => ghiVuaMo(lenh.id, v.key), [lenh.id, v.key])

  // BÀN PHÍM (bản rà 8 bước 8): ← → sang vật tư trước / sau trong tập đang lọc, Esc về
  // danh sách. Đang gõ trong một ô, hay đang mở một dải nhập, thì phím thuộc về chỗ đó.
  const dangMoDai = !!gm.dangMo || g.moDau || !!hl.mo
  const { truoc, sau } = p.viTri
  const locUrl = p.locUrl
  useEffect(() => {
    const nghe = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      const t = e.target instanceof HTMLElement ? e.target : null
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'ArrowLeft' && truoc) {
        e.preventDefault()
        router.push(duongVatTu(lenh.id, truoc, locUrl), { scroll: false })
      } else if (e.key === 'ArrowRight' && sau) {
        e.preventDefault()
        router.push(duongVatTu(lenh.id, sau, locUrl), { scroll: false })
      } else if (e.key === 'Escape' && !dangMoDai) {
        e.preventDefault()
        router.push(duongTo(lenh.id, locUrl))
      }
    }
    window.addEventListener('keydown', nghe)
    return () => window.removeEventListener('keydown', nghe)
  }, [router, lenh.id, truoc, sau, locUrl, dangMoDai])

  const setMuc = (m: MucVt) => {
    setMucS(m)
    ghiUrl({ muc: m === 'tong-quan' ? null : m })
  }

  const dv = dvtGon(v)
  const hen = henVeVtl(v, p.homNay)
  const chuaVe = chuaVeVtl(v)
  const dt = datThemVtl(v)
  const duongDat = dt.duoc ? duongDatThem(lenh.id, [v]) : null
  const doDam = v.tt === 'chua_don' || v.tt === 'dat_thieu'
  const donGui = v.don.filter((d) => !d.nhap)
  const donNhap = v.don.filter((d) => d.nhap)
  const ma = v.ma.map((m) => m.code + (m.spec ? ` cỡ ${m.spec}` : '')).join(' + ')
  // Dòng để sửa định mức: dòng của sản phẩm đang xem ở màn Vật tư, không thì dòng đầu.
  const dongSua = p.dong.find((d) => d.sp_id === p.spDang) ?? p.dong[0] ?? null
  const laHs = dongSua?.nguonLoai === NGUON_HO_SO
  const soGhi = v.ghiLenh.length + v.hoi.length + v.ghiChu.length
  const khongDat = v.tt === 'khong_dat'
  const chuaMa = v.tt === 'chua_ma'
  const soLs = soDongLichSu(p.dong, p.lichSu)

  const buoc = (khoa: string | null, nhan: string, chu: string) =>
    khoa ? (
      <Link
        className="b"
        href={duongVatTu(lenh.id, khoa, p.locUrl)}
        aria-label={nhan}
        title={nhan}
        scroll={false}
      >
        {chu}
      </Link>
    ) : (
      <span className="b tat" aria-hidden>
        {chu}
      </span>
    )

  return (
    <div className="vtl vtl" ref={goc} style={{ height: cao }}>
      <div className="v-ph">
        <div>
          <div className="crumb">
            {'Cung ứng › Vật tư theo lệnh › '}
            <Link href={`${GOC}/${lenh.id}`} title="Tổng quan vật tư của lệnh">
              {lenh.code}
            </Link>
            {' › '}
            <Link
              href={duongTo(lenh.id, p.locUrl)}
              title="Về danh sách vật tư, giữ nguyên bộ lọc"
            >
              {`Vật tư · ${p.tenVe}`}
            </Link>
          </div>
          <div className="dong">
            <span className="buoc">
              {buoc(p.viTri.truoc, 'Vật tư trước', '‹')}
              <span
                className="vt-vt m"
                title="Thứ tự trong danh sách đang lọc ở màn Vật tư"
              >
                {`${p.viTri.i + 1}/${p.viTri.n}`}
              </span>
              {buoc(p.viTri.sau, 'Vật tư sau', '›')}
            </span>
            <h1 className="vt-ten" title={[ma, v.ten].filter(Boolean).join(' · ')}>
              {ma ? (
                <span className="m">{ma}</span>
              ) : v.goiY.length > 0 ? (
                <span className="m gy">{`≈ ${v.goiY[0].code}`}</span>
              ) : (
                <span className="chuagan">chưa gắn mã</span>
              )}
              {` ${v.ten}`}
            </h1>
            <span
              className="vt-ttg"
              title={v.khongDat?.noiDung ?? v.khongSo ?? undefined}
            >
              <TrangThai tt={v.tt} />
            </span>
          </div>
        </div>
        <div className="v-ap">
          {ganDuoc && (
            <button
              type="button"
              className="b chinh"
              data-gm={v.key}
              aria-expanded={gm.dangMo === v.key}
              onClick={() => (gm.dangMo ? gm.dongLai() : gm.moGan(v.key))}
              title="Chọn mã kho cho vật tư này — có mã mới dò được đơn mua và số đã về"
            >
              Gắn mã
            </button>
          )}
          {p.duocSua &&
            (duongDat && dt.duoc ? (
              <Link
                className="b chinh pc"
                href={duongDat}
                title="Mở trang Soạn đơn mua, điền sẵn lệnh, mã và số còn thiếu"
              >
                {`Đặt thêm ${soVtl(dt.sl)} ${dv}`}
              </Link>
            ) : (v.con ?? 0) > 0 ? (
              <button
                type="button"
                className="b khoa pc"
                aria-disabled
                onClick={() => setHoi(true)}
              >
                Đặt thêm
              </button>
            ) : null)}
          {/* Còn phải đặt, hoặc chưa gắn mã: cả hai đều đánh dấu "không phải đặt" được. */}
          {p.duocSua && conViec(v.tt) && (
            <button
              type="button"
              className="b"
              aria-expanded={g.moDau}
              onClick={g.moDau ? g.dongDanhDau : g.moDanhDau}
              title="Lệnh này không phải đặt vật tư này (dùng tồn kho, khách cấp…) — ghi kèm lý do"
            >
              Không phải đặt
            </button>
          )}
          {dongSua &&
            (laHs ? (
              <Link
                className="b"
                href={duongHoSoSp(dongSua.sp_id)}
                title="Số cần của vật tư này lấy từ định mức hồ sơ sản phẩm"
              >
                Định mức ở hồ sơ ›
              </Link>
            ) : (
              <Link
                className="b"
                href={duongBangKe(lenh.id, { sp: dongSua.sp_id, dong: dongSua.id })}
                title="Mở đúng dòng này ở Bảng kê mua: định mức, mã kho, quy đổi, ghi chú"
              >
                {p.duocSua ? 'Sửa định mức ›' : 'Bảng kê mua ›'}
              </Link>
            ))}
        </div>
      </div>

      {hoi && !dt.duoc && (
        <div className="v-chon vuong" role="alert">
          <span>{`Chưa đặt thêm được: ${dt.lyDo}.`}</span>
          {donNhap[0] && v.ma.length > 0 && (
            <Link className="lk" href={`/mua-hang/don/${donNhap[0].po_id}`}>
              {`Mở đơn nháp ${donNhap[0].po_code} ›`}
            </Link>
          )}
          {v.ma.length === 0 &&
            (ganDuoc ? (
              <button
                type="button"
                className="lk"
                onClick={() => {
                  setHoi(false)
                  gm.moGan(v.key)
                }}
              >
                Gắn mã
              </button>
            ) : (
              dongSua &&
              !laHs && (
                <Link
                  className="lk"
                  href={duongBangKe(lenh.id, { sp: dongSua.sp_id, dong: dongSua.id })}
                >
                  Gắn mã ở Bảng kê mua ›
                </Link>
              )
            ))}
          <span className="day" />
          <button type="button" className="lk" onClick={() => setHoi(false)}>
            Đã hiểu
          </button>
        </div>
      )}

      <DaiGanMa g={gm} lenhId={lenh.id} datTheoMa={p.datTheoMa} />
      <DaiKhongDat v={v} g={g} duocSua={p.duocSua} />
      <DaiGoiYTon v={v} dv={dv} g={g} duocSua={p.duocSua} />

      <div className="v-so6">
        <So
          nhan="Cần"
          so={v.can}
          dv={dv}
          phu={
            v.can == null
              ? (v.khongSo ?? 'không so được')
              : `${v.soSp} sản phẩm${v.quyDoi != null ? ` · ${soVtl(v.tongGoc)} ${v.dvt}` : ''}`
          }
        />
        <So
          nhan="Đã đặt"
          so={v.dat}
          dv={dv}
          phu={[`${donGui.length} đơn đã gửi`, v.nhap > 0 ? `nháp ${soVtl(v.nhap)}` : '']
            .filter(Boolean)
            .join(' · ')}
        />
        <So
          nhan="Chưa đặt"
          so={v.can == null ? null : (v.con ?? 0)}
          dv={dv}
          phu={
            khongDat ? 'không phải đặt' : chuaMa ? 'chưa dò được đơn mua' : 'Cần − Đã đặt'
          }
          muc={
            (v.con ?? 0) > 0 && !khongDat && !chuaMa
              ? doDam
                ? 'stop'
                : 'dam'
              : undefined
          }
        />
        <So nhan="Đã về" so={v.ve} dv={dv} phu={`${v.phieu.length} phiếu nhập`} />
        <So
          nhan="Chưa về"
          so={chuaVe}
          dv={dv}
          phu={
            hen.loai === 'khong'
              ? 'Đã đặt − Đã về'
              : hen.loai === 'chua_hen'
                ? `${hen.soDon} đơn chưa ghi hẹn`
                : `hẹn ${chuHenVe(hen)}`
          }
          mucPhu={
            hen.loai === 'tre' ? 'stop' : hen.loai === 'chua_hen' ? 'warn' : undefined
          }
        />
        {/* Tồn kho tính theo đơn vị của mã kho — là đơn vị mua, không phải đơn vị định mức. */}
        <So
          nhan="Tồn kho"
          so={v.ton}
          dv={v.ton == null ? '' : dv}
          phu={
            v.ton != null
              ? `mọi lệnh · lúc ${p.capNhat.slice(-5)}`
              : v.ma.length > 0
                ? 'mã dùng cho nhiều cỡ'
                : 'chưa gắn mã kho'
          }
        />
      </div>

      <div className="v-tabs" role="tablist" aria-label="Phần của trang vật tư">
        <Tab ten="Tổng quan" bat={muc === 'tong-quan'} chon={() => setMuc('tong-quan')} />
        <Tab
          ten="Ghi chú"
          so={soGhi}
          bat={muc === 'ghi-chu'}
          chon={() => setMuc('ghi-chu')}
        />
        <Tab
          ten="Lịch sử"
          so={soLs}
          bat={muc === 'lich-su'}
          chon={() => setMuc('lich-su')}
        />
      </div>

      <div className="v-than">
        {muc === 'tong-quan' && (
          <KhoiTongQuan p={p} h={hl} g={g} moGhiChu={() => setMuc('ghi-chu')} />
        )}
        {muc === 'ghi-chu' && <KhoiGhiChu p={p} g={g} />}
        {muc === 'lich-su' && <KhoiLichSu p={p} />}
      </div>

      <div className="v-st" aria-live="polite">
        <span>{`Số đặt, số về, tồn kho tới ${p.capNhat}`}</span>
        <span className="l">Đơn nháp không tính vào Đã đặt</span>
        <span className="l pc phim" title="Phím tắt trên trang này">
          {PHIM}
        </span>
      </div>
    </div>
  )
}

/** Một ô của dải sáu số: nhãn · số + đơn vị · một dòng nói số ấy từ đâu ra. */
function So({
  nhan,
  so,
  dv,
  phu,
  muc,
  mucPhu,
}: {
  nhan: string
  so: number | null
  dv: string
  phu: string
  muc?: 'stop' | 'dam'
  mucPhu?: 'stop' | 'warn'
}) {
  const rong = so == null || so === 0
  return (
    <div className="o6">
      <div className="cap">{nhan}</div>
      <div className={lop('so', 'm', rong && 'z', muc)}>
        {so == null ? '—' : soVtl(so)}
        {so != null && dv && <span className="dv">{dv}</span>}
      </div>
      <div className={lop('phu', mucPhu)} title={phu}>
        {phu}
      </div>
    </div>
  )
}

function Tab({
  ten,
  so,
  bat,
  chon,
}: {
  ten: string
  so?: number
  bat: boolean
  chon: () => void
}) {
  return (
    <button type="button" role="tab" className="v-tab" aria-selected={bat} onClick={chon}>
      {ten}
      {so != null && <span className={lop('th', so === 0 && 'z')}>{so}</span>}
    </button>
  )
}
