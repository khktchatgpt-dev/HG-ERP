'use client'

import { gioGonVn } from '@/lib/bang-ke-mua-sua'
import { duocXoaGhiLenh, GHI_TOI_DA, LY_DO_KHONG_DAT } from '@/lib/vat-tu-ghi-lenh'
import { tonDuBu } from '@/lib/vat-tu-san-pham'
import { soVtl, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'
import type { GhiLenhCtx } from './useGhiLenh'

/**
 * Hai chỗ GHI của trang Một vật tư (bảng 0332): dải "không phải đặt" dưới đầu trang và
 * mục "Ghi chú của lệnh này" ở tab Ghi chú. Bảng kê mua dùng chung mọi lệnh; hai thứ này
 * chỉ của lệnh đang xem.
 */

type Toi = { id: string; admin: boolean }

const NHAN_LY_DO = 'Lý do không phải đặt'
const GOI_Y_GHI = 'Lời hẹn lại của nhà cung cấp, lý do chưa đặt…'
const RONG_DUOC =
  'Chưa có ghi chú nào cho vật tư này trong lệnh. Gõ ở ô trên rồi bấm Ghi.'
const RONG_XEM =
  'Chưa có ghi chú nào cho vật tư này trong lệnh. Người soạn đơn mua của Cung ứng ghi được ở đây.'

/** Dải dưới đầu trang: đang mang dấu (ai, lúc nào, lý do, Bỏ dấu) hoặc ô nhập lý do. */
export function DaiKhongDat({
  v,
  g,
  duocSua,
}: {
  v: VtlVatTu
  g: GhiLenhCtx
  duocSua: boolean
}) {
  const kd = v.khongDat
  const loiXoa = g.loi?.o === 'xoa' ? g.loi.chu : null
  if (kd)
    return (
      <div className="v-chon kdat">
        <span className="nh">Không phải đặt</span>
        <span className="ld" title={kd.noiDung}>
          {kd.noiDung}
        </span>
        <span className="l ai">
          {[kd.ai, gioGonVn(kd.luc)].filter(Boolean).join(' · ')}
        </span>
        {loiXoa && (
          <span className="loi" role="alert">
            {loiXoa}
          </span>
        )}
        <span className="day" />
        {duocSua && (
          <button
            type="button"
            className="lk"
            disabled={g.ban}
            onClick={g.boDau}
            title="Vật tư trở lại tình trạng thật; lượt bỏ dấu được ghi lại ở tab Ghi chú"
          >
            Bỏ dấu
          </button>
        )}
      </div>
    )
  if (!g.moDau || !duocSua) return null
  const loi = g.loi?.o === 'dau' ? g.loi.chu : null
  return (
    <form
      className="v-chon kdat mo"
      onSubmit={(e) => {
        e.preventDefault()
        void g.danhDau()
      }}
    >
      <label className="nh" htmlFor="vtl-ly-do-kd">
        {NHAN_LY_DO}
      </label>
      <input
        id="vtl-ly-do-kd"
        className="o"
        value={g.lyDo}
        maxLength={GHI_TOI_DA}
        autoComplete="off"
        aria-invalid={loi ? true : undefined}
        aria-describedby={loi ? 'vtl-loi-kd' : undefined}
        onChange={(e) => g.setLyDo(e.target.value)}
        ref={(el) => {
          // Mở dải là gõ được ngay; chỉ lấy tiêu điểm một lần lúc gắn vào trang.
          if (el && !el.dataset.daNham) {
            el.dataset.daNham = '1'
            el.focus()
          }
        }}
      />
      <span className="cg" role="group" aria-label="Lý do bấm nhanh">
        {LY_DO_KHONG_DAT.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => g.setLyDo(s)}>
            {s}
          </button>
        ))}
      </span>
      <button type="submit" className="b chinh" disabled={g.ban}>
        Đánh dấu
      </button>
      <button type="button" className="lk" onClick={g.dongDanhDau}>
        Huỷ
      </button>
      {loi && (
        <span id="vtl-loi-kd" className="loi xuong" role="alert">
          {loi}
        </span>
      )}
    </form>
  )
}

/**
 * Dải GỢI Ý "dùng tồn kho" (bản rà 8 bước 6): vật tư còn phải đặt mà tồn kho của mã đủ bù
 * phần chưa đặt — một bấm là đánh dấu "không phải đặt" với lý do "Dùng tồn kho". Tồn là
 * của MỌI lệnh, chưa giữ riêng cho lệnh này: dải nói rõ điều đó, người mua quyết. Đang mở
 * dải nhập lý do (hay đã mang dấu) thì dải này nhường chỗ.
 */
export function DaiGoiYTon({
  v,
  dv,
  g,
  duocSua,
}: {
  v: VtlVatTu
  /** Đơn vị của số đặt, số tồn (đơn vị mua, viết gọn). */
  dv: string
  g: GhiLenhCtx
  duocSua: boolean
}) {
  if (!duocSua || v.khongDat || g.moDau || !tonDuBu(v)) return null
  const loi = g.loi?.o === 'dau' ? g.loi.chu : null
  return (
    <div className="v-chon kdat goi">
      <span className="ld">
        {`Tồn kho ${soVtl(v.ton)} ${dv} (của mọi lệnh), đủ bù phần chưa đặt ${soVtl(v.con)} ${dv}.`}
      </span>
      <button
        type="button"
        className="b"
        disabled={g.ban}
        onClick={() => g.danhDauNhanh(LY_DO_KHONG_DAT[0])}
        title="Đánh dấu lệnh này không phải đặt vật tư này, lý do: Dùng tồn kho. Bỏ dấu được bất cứ lúc nào"
      >
        Dùng tồn kho, không đặt
      </button>
      {loi && (
        <span className="loi xuong" role="alert">
          {loi}
        </span>
      )}
    </div>
  )
}

/** Mục đầu của tab Ghi chú: ô gõ + danh sách ghi chú của lệnh, mới trước. */
export function KhoiGhiLenh({
  v,
  maLenh,
  g,
  duocSua,
  toi,
}: {
  v: VtlVatTu
  maLenh: string
  g: GhiLenhCtx
  duocSua: boolean
  toi: Toi
}) {
  const loi = g.loi?.o === 'ghi' ? g.loi.chu : null
  const loiXoa = !v.khongDat && g.loi?.o === 'xoa' ? g.loi.chu : null
  return (
    <section className="v-muc">
      <div className="cap">
        {`Ghi chú của lệnh ${maLenh} `}
        <span className="m">{v.ghiLenh.length}</span>
      </div>
      {duocSua && (
        <form
          className="gl-nhap"
          onSubmit={(e) => {
            e.preventDefault()
            void g.themGhiChu()
          }}
        >
          <textarea
            className="o ta"
            rows={2}
            value={g.ghi}
            maxLength={GHI_TOI_DA}
            placeholder={GOI_Y_GHI}
            aria-label={`Ghi chú mới cho vật tư này trong lệnh ${maLenh}`}
            aria-invalid={loi ? true : undefined}
            aria-describedby={loi ? 'vtl-loi-gl' : undefined}
            onChange={(e) => g.setGhi(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                void g.themGhiChu()
              }
            }}
          />
          <button type="submit" className="b" disabled={g.ban} title="Ctrl + Enter">
            Ghi
          </button>
        </form>
      )}
      {loi && (
        <div id="vtl-loi-gl" className="gl-loi" role="alert">
          {loi}
        </div>
      )}
      {loiXoa && (
        <div className="gl-loi" role="alert">
          {loiXoa}
        </div>
      )}
      {v.ghiLenh.length === 0 ? (
        <div className="v-trong">{duocSua ? RONG_DUOC : RONG_XEM}</div>
      ) : (
        <ul className="gl-ds">
          {v.ghiLenh.map((x) => (
            <li key={x.id}>
              <span className="luc m">{gioGonVn(x.luc)}</span>
              <span className="ai">{x.ai ?? '—'}</span>
              <span className="nd">{x.noiDung}</span>
              {duocXoaGhiLenh(x, toi, duocSua) &&
                (g.hoiXoa === x.id ? (
                  <span className="hx">
                    {'Xoá ghi chú này? '}
                    <button
                      type="button"
                      className="lk xoa"
                      disabled={g.ban}
                      onClick={() => g.xoaGhiChu(x.id)}
                    >
                      Xoá
                    </button>
                    <button
                      type="button"
                      className="lk"
                      onClick={() => g.setHoiXoa(null)}
                    >
                      Thôi
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="lk xoa"
                    aria-label={`Xoá ghi chú lúc ${gioGonVn(x.luc)}`}
                    onClick={() => g.setHoiXoa(x.id)}
                  >
                    Xoá
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
