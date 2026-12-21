'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import { AP_CHO_NHOM, COUNT_LEVELS, type CountLevel } from '@/lib/stage-config'
import { partGroupLabel } from '@/lib/part-groups'
import {
  ApNhomNhan,
  ApNut,
  LuiVe,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { DEM_TEN } from '../cong-doan.shared'
import { lyDoMa, oMacDinh } from './them.shared'
import { useThem } from './useThem'

const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

const DS = '/thiet-lap/cong-doan'

/**
 * THÊM CÔNG ĐOẠN — khung "Thêm" bản vẽ dựng lại Cấu hình công đoạn 21/12/2026
 * (https://claude.ai/artifact/BYe1dvDsa2fqu72nBHnyNW, Q6 duyệt). Trang riêng, chỉ bốn
 * ô — Tên · Mã (tự sinh từ tên) · Đếm bằng · Đứng sau — đủ để thêm; tổ, ô trên phiếu,
 * mã lỗi làm ở trang công đoạn đó ngay sau khi thêm. Chỗ đứng / đếm bằng phạm luật thứ
 * tự thì câu đỏ ngay dưới ô kèm nút đặt lại chỗ đứng gần nhất còn được; dải "Sau khi
 * thêm" bày thứ tự cột sẽ thấy ở Lộ trình và Ghi sản lượng.
 */
export function ThemScreen({
  data,
  sau,
  crumb,
}: {
  data: StageConfigPayload
  sau: string | null
  crumb: string
}) {
  const d = useThem(data, sau)
  const { t } = d
  const tenRef = useRef<HTMLInputElement>(null)
  useEffect(() => tenRef.current?.focus(), [])

  const maWhy = t.label.trim() || t.code ? lyDoMa(data.stages, t.code) : null
  const chung = data.shared_defect_codes.length
  const ten = t.label.trim() || 'công đoạn mới'
  // Nút ở Action Pane nói ngắn; câu đầy đủ nằm dưới ô Đứng sau.
  const nutWhy =
    d.chuaWhy ?? (d.thuTuWhy ? 'Chỗ đứng chưa được — xem câu đỏ dưới ô' : null)

  return (
    <SxKhung bare label="Thêm công đoạn">
      <div className="tb3-ph">
        <div className="t">
          <span className="crumb">
            {crumb} ›{' '}
            <Link href={DS} className="lnk">
              Công đoạn
            </Link>
          </span>
          <LuiVe href={DS}>Công đoạn</LuiVe>
          <h1>Công đoạn mới</h1>
        </div>
        <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
          <ApNhomNhan lb="Lưu">
            <ApNut primary onClick={d.tao} why={nutWhy} busy={d.busy}>
              {d.busy ? 'Đang thêm…' : 'Thêm công đoạn'}
            </ApNut>
            <ApNut href={DS}>Huỷ</ApNut>
          </ApNhomNhan>
        </div>
      </div>

      {d.loi && (
        <div className="sx-note stop" role="alert">
          <b>Chưa thêm được:</b> {d.loi}
        </div>
      )}

      <div className="cd-them-w">
        <section aria-label="Chung">
          <div className="cd-ft">
            <b>▾ Chung</b>
            <span className="s">bốn ô — đủ để thêm</span>
          </div>
          <div
            className="cd-fg cd-fg4"
            onKeyDown={(e) => {
              // Enter ở ô chữ = bấm "Thêm công đoạn" (nút ở Action Pane, ngoài form).
              if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                e.preventDefault()
                void d.tao()
              }
            }}
          >
            <div className="cd-fl">
              <label htmlFor="cd-them-ten">Tên hiển thị</label>
              <input
                id="cd-them-ten"
                ref={tenRef}
                className="sx-in"
                value={t.label}
                placeholder="Dán giấy"
                maxLength={100}
                onChange={(e) => d.doi({ label: e.target.value })}
              />
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-them-ma">Mã</label>
              <input
                id="cd-them-ma"
                className="sx-in ma"
                value={t.code}
                placeholder="dan_giay"
                maxLength={50}
                aria-invalid={maWhy ? true : undefined}
                aria-describedby="cd-them-ma-h"
                onChange={(e) => d.doi({ code: e.target.value.trim() })}
              />
              <span id="cd-them-ma-h" className={cx('cd-hint', maWhy && 'stop')}>
                {maWhy ?? 'Tự sinh từ tên, sửa được trước khi thêm — thêm rồi không đổi'}
              </span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-them-dem">Đếm bằng</label>
              <select
                id="cd-them-dem"
                className="sx-sel"
                value={t.count_level}
                onChange={(e) => d.doi({ count_level: e.target.value as CountLevel })}
              >
                {COUNT_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {DEM_TEN[lv]}
                  </option>
                ))}
              </select>
              <span className="cd-hint">Có phiếu rồi thì không đổi được nữa</span>
            </div>
            <div className="cd-fl">
              <label htmlFor="cd-them-sau">Đứng sau</label>
              <select
                id="cd-them-sau"
                className="sx-sel"
                value={t.after ?? ''}
                aria-invalid={d.thuTuWhy ? true : undefined}
                aria-describedby={d.thuTuWhy ? 'cd-them-chan' : undefined}
                onChange={(e) => d.doi({ after: e.target.value || null })}
              >
                {d.dangDung.map((s, i) => (
                  <option key={s.code} value={s.code}>
                    {i + 1} · {s.label}
                  </option>
                ))}
              </select>
              <span className="cd-hint">Thứ tự cột ở Lộ trình và Ghi sản lượng</span>
            </div>
          </div>

          {d.thuTuWhy && (
            <div id="cd-them-chan" className="sx-note stop cd-chan" role="alert">
              <span>
                <b>Chưa thêm được.</b> {d.thuTuWhy}.
              </span>
              {d.goiY ? (
                <button
                  type="button"
                  className="lnk"
                  onClick={() => d.doi({ after: d.goiY })}
                >
                  Đặt Đứng sau = {d.tenOf(d.goiY)}
                </button>
              ) : (
                <span>Đổi &ldquo;Đếm bằng&rdquo; — không chỗ nào nhận được.</span>
              )}
            </div>
          )}

          {t.count_level === 'part' ? (
            <fieldset className="cd-p cd-ap">
              <legend>Áp cho chi tiết thuộc nhóm</legend>
              {AP_CHO_NHOM.map((g) => (
                <label key={g} className="sx-ck">
                  <input
                    type="checkbox"
                    checked={(t.ap_cho ?? []).includes(g)}
                    onChange={() => d.toggleApCho(g)}
                  />
                  {partGroupLabel(g)}
                </label>
              ))}
              <span className="cd-hint">
                Tick ở Lộ trình theo SP gắn vào chi tiết thuộc các nhóm này — chọn sau ở
                trang công đoạn cũng được
              </span>
            </fieldset>
          ) : (
            <p className="cd-p">
              Áp cho: <b>{t.count_level === 'cluster' ? 'mọi cụm của SP' : 'cả SP'}</b>{' '}
              <span className="mut">
                {t.count_level === 'cluster'
                  ? '— chỉ công đoạn đếm chi tiết mới chọn nhóm vật tư'
                  : '— mọi mã đều qua, ô ở Lộ trình khoá'}
              </span>
            </p>
          )}
        </section>

        <section aria-label="Sau khi thêm">
          <div className="cd-ft">
            <b>▾ Sau khi thêm</b>
            <span className="s">thứ tự cột ở Lộ trình và Ghi sản lượng</span>
          </div>
          <ol className="cd-dai">
            {d.dai.map((s, i) => {
              const laMoi = s.code === d.maMoi
              return (
                <li
                  key={s.code}
                  className={cx(laMoi && 'moi', laMoi && d.thuTuWhy && 'bad')}
                  aria-current={laMoi ? 'step' : undefined}
                >
                  <span className="n">{i + 1}</span>
                  <span className="l">{s.label}</span>
                  <span className="lv">{DEM_TEN[s.meta.count_level]}</span>
                </li>
              )
            })}
          </ol>
        </section>

        <div className="cd-ft tat">
          <b>▸ Tổ phụ trách</b>
          <span>— gán ở trang công đoạn sau khi thêm</span>
        </div>
        <div className="cd-ft tat">
          <b>▸ Ô trên phiếu ghi sổ</b>
          <span>— mặc định: {oMacDinh(t.code)}</span>
        </div>
        <div className="cd-ft tat">
          <b>▸ Mã lỗi</b>
          <span>— mặc định: {chung} mã chung</span>
        </div>
      </div>

      <ThanhTT
        left={
          d.why ? (
            <span className={d.thuTuWhy ? 'warn' : undefined}>
              {d.thuTuWhy
                ? 'Chưa thêm được — câu đỏ dưới ô ghi vướng gì và cách gỡ'
                : d.why}
            </span>
          ) : (
            `Thêm xong sang trang ${ten} để gán tổ, ô trên phiếu, mã lỗi`
          )
        }
        right="Enter ở ô Tên / Mã = Thêm công đoạn"
      />
    </SxKhung>
  )
}
