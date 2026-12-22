'use client'

import type { ReactNode } from 'react'
import {
  AP_CHO_MAC_DINH,
  AP_CHO_NHOM,
  COUNT_LEVELS,
  COUNT_LEVEL_LABEL,
  type CountLevel,
} from '@/lib/stage-config'
import { partGroupLabel } from '@/lib/part-groups'
import { DAU, DEM_TEN } from '../cong-doan.shared'
import type { CtCtx, Phan } from './useCongDoanCt'

const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

/**
 * Đầu một phần gập (FastTab, dáng Dynamics): nút ▾/▸ + tên bên trái, tóm tắt bên
 * phải — gập rồi vẫn đọc được phần đó đang thế nào.
 */
export function FtDau({
  d,
  p,
  ten,
  tom,
}: {
  d: CtCtx
  p: Phan
  ten: string
  tom: ReactNode
}) {
  const mo = d.mo[p]
  return (
    <div className="cd-ft">
      <button
        type="button"
        aria-expanded={mo}
        aria-controls={`cd-phan-${p}`}
        onClick={() => d.lat(p)}
      >
        <span aria-hidden="true">{mo ? '▾' : '▸'}</span>
        {ten}
      </button>
      <span className="s">{tom}</span>
    </div>
  )
}

/** Phần "Chung": tên · mã · đứng sau · đếm bằng · định mức NS · nhận hàng từ + áp cho. */
export function PhanChung({ d }: { d: CtCtx }) {
  const { stage, nhap, doiKeys } = d
  const lv = nhap.meta.count_level
  const khac = d.dangDung.filter((s) => s.code !== stage.code)
  const doiDem = doiKeys.has('dem')
  const doiCho = doiKeys.has('sau')
  const docs = stage.doc_count.toLocaleString('vi-VN')
  const tom = `${DEM_TEN[lv]} · ${
    !stage.is_active
      ? 'ngừng dùng'
      : d.sau === DAU
        ? 'đứng đầu'
        : `đứng sau ${d.labelOf(d.sau)}`
  }`
  const mocCu = d.data.counting
  const doiMoc =
    mocCu.join !== d.mocSau.join || mocCu.finish.join() !== d.mocSau.finish.join()

  return (
    <section aria-label="Chung">
      <FtDau d={d} p="chung" ten="Chung" tom={tom} />
      {d.mo.chung && (
        <div id="cd-phan-chung">
          <div className="cd-fg">
            <div className="cd-fl">
              <label htmlFor="cd-ten">Tên hiển thị</label>
              <input
                id="cd-ten"
                className={cx('sx-in', doiKeys.has('ten') && 'chg')}
                value={nhap.label}
                aria-invalid={nhap.label.trim() === '' || undefined}
                onChange={(e) => d.doiNhap({ label: e.target.value })}
              />
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-ma">Mã</label>
              <input id="cd-ma" className="sx-in ma" value={stage.code} disabled />
              <span className="cd-hint">
                {stage.doc_count > 0
                  ? `Khoá — mã nằm trong ${docs} phiếu đã ghi`
                  : 'Khoá của máy — đặt lúc thêm, không đổi'}
              </span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-sau">Đứng sau</label>
              <select
                id="cd-sau"
                className={cx('sx-sel', doiCho && 'chg')}
                value={d.sau}
                disabled={!stage.is_active}
                aria-describedby="cd-sau-h"
                onChange={(e) => d.doiSau(e.target.value)}
              >
                <option value={DAU}>— đứng đầu danh mục —</option>
                {khac.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span
                id="cd-sau-h"
                className={cx('cd-hint', doiCho && d.thuTuWhy && 'stop')}
                role={doiCho && d.thuTuWhy ? 'alert' : undefined}
              >
                {!stage.is_active
                  ? 'Ngừng dùng — không xếp chỗ'
                  : doiCho && d.thuTuWhy
                    ? d.thuTuWhy
                    : doiCho
                      ? `Thứ tự mới: ${d.viTri} / ${d.dangDung.length} — cột ở Lộ trình, Ghi sản lượng đổi theo`
                      : 'Thứ tự cột ở Lộ trình và Ghi sản lượng'}
              </span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-dem">Đếm bằng</label>
              <select
                id="cd-dem"
                className={cx('sx-sel', doiDem && 'chg')}
                value={lv}
                disabled={stage.doc_count > 0}
                aria-describedby="cd-dem-h"
                onChange={(e) => d.doiMeta({ count_level: e.target.value as CountLevel })}
              >
                {COUNT_LEVELS.map((x) => (
                  <option key={x} value={x}>
                    {DEM_TEN[x]}
                  </option>
                ))}
              </select>
              {/* Q2: đã có phiếu thì khoá với mọi người — cùng hàm `lyDoKhoaDem` máy chủ chặn. */}
              <span
                id="cd-dem-h"
                className={cx('cd-hint', doiDem && d.thuTuWhy && 'stop')}
                role={doiDem && d.thuTuWhy ? 'alert' : undefined}
              >
                {stage.doc_count > 0
                  ? `Khoá — đã có ${docs} phiếu đếm theo ${COUNT_LEVEL_LABEL[stage.meta.count_level]}. Muốn đếm khác thì thêm công đoạn mới.`
                  : doiDem && d.thuTuWhy
                    ? d.thuTuWhy
                    : 'Chưa có phiếu — còn đổi được'}
              </span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-dm">Định mức năng suất</label>
              <span className="cd-in-dv">
                {/* Chốt lúc rời ô (gõ "1," dở dang không bị nắn thành "1"); key đổi khi
                    giá trị đổi từ ngoài (Bỏ thay đổi) để ô hiện lại đúng số. */}
                <input
                  key={`dm-${String(nhap.meta.dm_ns)}`}
                  id="cd-dm"
                  className={cx('sx-in num', doiKeys.has('dm') && 'chg')}
                  style={{ width: 90, textAlign: 'right' }}
                  inputMode="decimal"
                  defaultValue={
                    nhap.meta.dm_ns == null
                      ? ''
                      : String(nhap.meta.dm_ns).replace('.', ',')
                  }
                  aria-describedby="cd-dm-h"
                  onBlur={(e) => {
                    const s = e.target.value.trim().replace(',', '.')
                    const n = Number(s)
                    const v = s && Number.isFinite(n) && n > 0 ? n : null
                    if (v !== (nhap.meta.dm_ns ?? null)) d.doiMeta({ dm_ns: v })
                  }}
                />
                <span className="mut">kg / giờ-người</span>
              </span>
              <span id="cd-dm-h" className="cd-hint">
                Trống = màn Năng suất không so
              </span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-vao">Nhận hàng từ</label>
              <select
                id="cd-vao"
                className={cx('sx-sel', doiKeys.has('vao') && 'chg')}
                value={nhap.meta.input_from ?? ''}
                onChange={(e) => d.doiMeta({ input_from: e.target.value || null })}
              >
                <option value="">Máy suy theo lộ trình</option>
                {khac.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ApCho d={d} />
          {doiMoc && (
            <p className="cd-p">
              Sau khi lưu: ghép ở <b>{d.mocSau.join ? d.labelOf(d.mocSau.join) : '—'}</b>{' '}
              · thành phẩm{' '}
              <b>
                {d.mocSau.finish.length
                  ? d.mocSau.finish.map((c) => d.labelOf(c)).join(' → ')
                  : '—'}
              </b>
            </p>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * ÁP CHO — tick ở Lộ trình công đoạn thì gắn vào dòng nào của bảng chi tiết. Chỉ
 * công đoạn ĐẾM CHI TIẾT chọn nhóm vật tư; cụm / bộ thì bậc đếm đã quyết, chỉ nói ra.
 */
function ApCho({ d }: { d: CtCtx }) {
  const { nhap } = d
  const lv = nhap.meta.count_level
  if (lv !== 'part')
    return (
      <p
        className="cd-p"
        title={
          lv === 'cluster'
            ? 'Chỉ công đoạn đếm chi tiết mới chọn nhóm vật tư'
            : 'Mọi mã đều qua, ô ở Lộ trình khoá'
        }
      >
        Áp cho: <b>{lv === 'cluster' ? 'mọi cụm của SP' : 'cả SP'}</b>
      </p>
    )
  const dang = nhap.meta.ap_cho ?? AP_CHO_MAC_DINH[nhap.code] ?? []
  return (
    <fieldset className={cx('cd-p cd-ap', d.doiKeys.has('ap') && 'chg')}>
      <legend>Áp cho</legend>
      {AP_CHO_NHOM.map((g) => (
        <label key={g} className="sx-ck">
          <input
            type="checkbox"
            checked={dang.includes(g)}
            onChange={() => d.toggleApCho(g)}
          />
          {partGroupLabel(g)}
        </label>
      ))}
      <span
        className="cd-hint"
        title="Không chọn nhóm nào = chi tiết đang qua một công đoạn đếm chi tiết khác"
      >
        {nhap.meta.ap_cho == null && AP_CHO_MAC_DINH[nhap.code]
          ? 'Đang theo mặc định'
          : 'ⓘ'}
      </span>
    </fieldset>
  )
}

/** Phần "Tổ phụ trách" (Q5): mỗi tổ một ô có ×, cộng ô chọn "Thêm tổ". */
export function PhanTo({ d }: { d: CtCtx }) {
  const { nhap, stage } = d
  const n = nhap.team_ids.length
  const conLai = d.data.teams.filter((t) => !nhap.team_ids.includes(t.id))
  const chuyen = d.data.teams.filter(
    (t) => nhap.team_ids.includes(t.id) && t.stage_code && t.stage_code !== stage.code,
  )
  return (
    <section aria-label="Tổ phụ trách">
      <FtDau
        d={d}
        p="to"
        ten="Tổ phụ trách"
        tom={n ? `${n} tổ` : <span className="warn">chưa có tổ</span>}
      />
      {d.mo.to && (
        <div id="cd-phan-to">
          <div className="cd-tags">
            {nhap.team_ids.map((id) => (
              <span key={id} className={cx('cd-tag', d.doiKeys.has(`to:${id}`) && 'chg')}>
                {d.tenTo(id)}
                <button
                  type="button"
                  aria-label={`Bỏ ${d.tenTo(id)}`}
                  onClick={() => d.boTo(id)}
                >
                  ×
                </button>
              </span>
            ))}
            {n === 0 && (
              <span className="warn">
                Chưa có tổ — Ghi sản lượng không gợi ý tổ cho {nhap.label || stage.label}
              </span>
            )}
            <label htmlFor="cd-them-to" className="mut" style={{ marginLeft: 6 }}>
              Thêm tổ
            </label>
            <select
              id="cd-them-to"
              className="sx-sel"
              style={{ width: 240 }}
              value=""
              disabled={conLai.length === 0}
              onChange={(e) => {
                if (e.target.value) d.themTo(e.target.value)
              }}
            >
              <option value="">{conLai.length ? 'Chọn tổ…' : 'Mọi tổ đã ở đây'}</option>
              {conLai.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.stage_code && t.stage_code !== stage.code
                    ? ` — đang ở ${d.labelOf(t.stage_code)}`
                    : ''}
                </option>
              ))}
            </select>
          </div>
          {chuyen.length > 0 && (
            <p className="cd-p">
              <span className="warn">Lưu là chuyển tổ:</span>{' '}
              {chuyen.map((t) => `${t.name} rời ${d.labelOf(t.stage_code)}`).join(' · ')}{' '}
              <span className="mut">— một tổ phụ trách một công đoạn</span>
            </p>
          )}
        </div>
      )}
    </section>
  )
}
