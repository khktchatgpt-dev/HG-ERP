'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import type { StageProductsPayload } from '@/modules/dept/production/stage-products.service'
import {
  ApNhomNhan,
  ApNut,
  LuiVe,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { DEM_TEN, demOPhieu } from '../cong-doan.shared'
import { hrefCongDoan } from '../useCongDoan'
import { FactBox } from './fact-box'
import { OTrenPhieu, PhanMaLoi } from './o-tren-phieu'
import { PhanChung, PhanTo } from './phan-chung'
import { O_THEM_SP, SanPhamQua } from './san-pham-qua'
import { useCongDoanCt } from './useCongDoanCt'

const so = (n: number) => n.toLocaleString('vi-VN')

/**
 * TRANG MỘT CÔNG ĐOẠN — khung 2 bản vẽ dựng lại Cấu hình công đoạn 21/12/2026
 * (https://claude.ai/artifact/BYe1dvDsa2fqu72nBHnyNW, duyệt Q1–Q7). Khuôn E (hồ sơ
 * danh mục, không vòng đời duyệt) theo dáng Dynamics: đầu trang hai dòng + Action Pane
 * chia nhóm · dải trường · bốn phần gập (FastTab) · FactBox bên phải · thanh trạng thái.
 *
 * Q3: thay khung sửa 400px bên phải danh sách. Q4: ô trên phiếu một lưới, Hiện /
 * Bắt buộc là hai ô tick. Q5: tổ = ô có × + "Thêm tổ". Q7: mã chỉ hiện ở đây.
 */
export function CongDoanCtScreen({
  data,
  code,
  dongSo,
  moi,
  crumb,
  sp: spGoc,
}: {
  data: StageConfigPayload
  code: string
  dongSo: number
  moi: boolean
  crumb: string
  sp: StageProductsPayload
}) {
  const d = useCongDoanCt(data, code)
  const [sp, setSp] = useState(spGoc)
  const { stage, nhap, doi, busy, loi, thongBao } = d
  const n = doi.length
  const o = demOPhieu(nhap.meta.core, nhap.fields)
  const chung = d.data.shared_defect_codes.length
  const khoaDi = n > 0 ? 'Lưu hoặc bỏ thay đổi trước khi sang công đoạn khác' : null

  /** Nút khoá mềm: vẫn thấy, mờ, title nói vì sao; bấm thì câu đỏ dưới đầu trang. */
  const nutKhoa = (why: string, children: ReactNode) => (
    <button
      type="button"
      className="sx-btn"
      aria-disabled="true"
      title={why}
      onClick={() => d.baoChan(why)}
    >
      {children}
    </button>
  )

  return (
    <SxKhung bare label={`Công đoạn ${stage.label}`}>
      <div className="tb3-ph">
        <div className="t">
          <span className="crumb">
            {crumb} ›{' '}
            <Link href="/thiet-lap/cong-doan" className="lnk">
              Công đoạn
            </Link>
          </span>
          <LuiVe href="/thiet-lap/cong-doan">Công đoạn</LuiVe>
          <h1>
            {stage.label}
            <span className="cd-ma">{stage.code}</span>
            {!stage.is_active && <span className="pill m">ngừng dùng</span>}
          </h1>
        </div>
        <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
          <ApNhomNhan lb="Lưu">
            {n === 0 ? (
              <span className="sx-btn p" aria-disabled="true" title="Chưa đổi gì">
                Lưu
              </span>
            ) : (
              <ApNut
                primary
                onClick={d.luu}
                why={d.luuWhy}
                busy={busy}
              >{`Lưu · ${n} thay đổi`}</ApNut>
            )}
            {n > 0 ? (
              <ApNut onClick={d.huy}>Bỏ thay đổi</ApNut>
            ) : (
              <span className="sx-btn" aria-disabled="true">
                Bỏ thay đổi
              </span>
            )}
          </ApNhomNhan>
          <ApNhomNhan lb="Công đoạn">
            {d.truoc &&
              (khoaDi ? (
                nutKhoa(khoaDi, <>‹ {d.truoc.label}</>)
              ) : (
                <ApNut href={hrefCongDoan(d.truoc.code)}>‹ {d.truoc.label}</ApNut>
              ))}
            {d.ke &&
              (khoaDi ? (
                nutKhoa(khoaDi, <>{d.ke.label} ›</>)
              ) : (
                <ApNut href={hrefCongDoan(d.ke.code)}>{d.ke.label} ›</ApNut>
              ))}
          </ApNhomNhan>
          <ApNhomNhan lb="Sản phẩm">
            {sp.cap === 'unit' ? (
              nutKhoa('Đếm theo bộ — mọi SP đều qua', <>＋ Thêm mã đi qua…</>)
            ) : (
              <ApNut
                onClick={() => {
                  d.moPhan('sp')
                  requestAnimationFrame(() => document.getElementById(O_THEM_SP)?.focus())
                }}
              >
                ＋ Thêm mã đi qua…
              </ApNut>
            )}
          </ApNhomNhan>
          <ApNhomNhan lb="Khác">
            {!stage.is_active ? (
              <ApNut onClick={() => d.datDung(true)} busy={busy}>
                Dùng lại
              </ApNut>
            ) : d.ngungWhy ? (
              nutKhoa(d.ngungWhy, <>Ngừng dùng…</>)
            ) : (
              <ApNut onClick={() => d.setHoiNgung(true)}>Ngừng dùng…</ApNut>
            )}
          </ApNhomNhan>
        </div>
      </div>

      <div
        className="tb3-nt"
        style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}
      >
        <div>
          <span>Thứ tự</span>
          <b className="num">
            {stage.is_active ? `${d.viTri} / ${d.dangDung.length}` : 'ngừng dùng'}
          </b>
        </div>
        <div>
          <span>Đếm bằng</span>
          <b>{DEM_TEN[nhap.meta.count_level]}</b>
        </div>
        <div>
          <span>Tổ phụ trách</span>
          <b className={nhap.team_ids.length ? 'num' : 'warn'}>
            {nhap.team_ids.length || 'chưa có'}
          </b>
        </div>
        <div>
          <span>Ô trên phiếu</span>
          <b className="num">{o.hien}</b>
        </div>
        <div>
          <span>Mã lỗi</span>
          <b>
            <span className="num">{nhap.defect_codes.length}</span>
            <small>+ {chung} chung</small>
          </b>
        </div>
        <div>
          <span>Phiếu đã ghi</span>
          <b>
            <span className="num">{so(stage.doc_count)}</span>
            {stage.doc_last && (
              <small>
                · cuối {stage.doc_last.slice(8, 10)}/{stage.doc_last.slice(5, 7)}
              </small>
            )}
          </b>
        </div>
      </div>

      {d.hoiNgung && (
        <div className="sx-note stop" role="alert">
          <span>
            Ngừng dùng <b>{stage.label}</b>? Cột {stage.label} ẩn khỏi Lộ trình và Ghi sản
            lượng; dùng lại được lúc nào cũng được.
          </span>
          <button
            type="button"
            className="lnk"
            onClick={() => d.datDung(false)}
            disabled={busy}
          >
            Ngừng dùng
          </button>
          <button type="button" className="lnk mut" onClick={() => d.setHoiNgung(false)}>
            Thôi
          </button>
        </div>
      )}
      {loi && (
        <div className="sx-note stop" role="alert">
          <b>Chưa được:</b> {loi}
        </div>
      )}
      {!loi && thongBao && (
        <div className="sx-note ok" role="status">
          {thongBao}
        </div>
      )}
      {!loi && !thongBao && moi && n === 0 && (
        <div className="sx-note ok" role="status">
          Đã thêm <b>{stage.label}</b> — gán tổ, chọn ô trên phiếu, thêm mã lỗi ở dưới rồi
          Lưu.
        </div>
      )}

      <div className="cd-ct">
        <div className="m">
          <PhanChung d={d} />
          <SanPhamQua d={d} sp={sp} setSp={setSp} />
          <PhanTo d={d} />
          <OTrenPhieu d={d} />
          <PhanMaLoi d={d} />
        </div>
        <FactBox
          d={d}
          dongSo={dongSo}
          maQua={sp.cap === 'unit' ? null : sp.di_qua.length}
        />
      </div>

      <ThanhTT
        left="Đổi ở đây áp cho lần ghi sau, mọi SP mọi lệnh · phiếu đã ghi giữ nguyên"
        right={
          n > 0 ? (
            <span className="warn" title={doi.map((x) => x.txt).join(' · ')}>
              {n} thay đổi chưa lưu: {doi.map((x) => x.txt).join(' · ')}
            </span>
          ) : (
            'Bấm ▸ để gập / mở từng phần'
          )
        }
      />
    </SxKhung>
  )
}
