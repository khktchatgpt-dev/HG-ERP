'use client'

import { Cell, Code, Hint, Num, Row, Tag, Tick } from '@/components/kit'
import { NgoaiLenhCell } from './ngoai-lenh-cell'
import { materialSummary, supplierShortName } from '@/lib/po-list-labels'
import { poTemplateShort } from '@/lib/po-template'
import { fmtMoney } from '@/lib/po-line'
import { isPoOfDoneLsx } from '@/lib/po-lsx-done'
import { assessPoLate, isMissingEta } from '@/lib/late-risk'
import { assessPoFit } from '@/lib/po-fit'
import {
  PO_NEXT_HINT,
  PO_STATUS_LABEL,
  PO_STATUS_TONE,
  type PoStatus,
} from '@/lib/po-status'
import type { Po } from '@/app/(mua-hang)/mua-hang/don/_lib/po-types'

/**
 * MỘT DÒNG ĐƠN của màn Đơn mua — tách khỏi `DonScreen.tsx` 30/11/2026 khi thêm
 * ô tích chọn nhiều đơn (file đó đã chạm trần `size-baseline`). Không đổi gì
 * về hình: cùng ô, cùng thứ tự, cùng chú thích lịch sử.
 */

export type ColKey =
  | 'ncc'
  | 'vat_tu'
  | 'chuoi'
  | 'trang_thai'
  | 've_kho'
  | 'hen'
  | 'kip'
  | 'phu_trach'
  | 'gia_tri'
  | 'tao'

// NĂM MÀU (30/09/2026, chủ dự án: "nên có màu sắc để phân loại trạng thái đơn"): `blue`
// từng rơi vào xám vì Tag chỉ có bốn sắc — Nháp và Đã gửi NCC cùng màu. Nay → `run`.
const TONE: Record<string, 'stop' | 'warn' | 'done' | 'neutral' | 'run'> = {
  gray: 'neutral',
  amber: 'warn',
  blue: 'run',
  green: 'done',
  red: 'stop',
}

export const dmy = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z')
  return Math.round((t(b) - t(a)) / 86_400_000)
}

export type DonRowCtx = {
  today: string
  openId: string | null
  has: (k: ColKey) => boolean
  lsxDue: Map<string, string | null>
  people: { id: string; name: string }[]
  nick: Map<string, string>
  mineOf: (p: Po) => boolean
  ownerOf: (p: Po) => string | null
  /** Bấm mã lệnh trong cột Lệnh SX — lọc cả màn về lệnh đó. */
  onLsx: (lsxId: string) => void
  open: (id: string) => void
  /** Ô tích chọn nhiều đơn (bản vẽ 5VRuDBQE…). Thiếu = không có cột tích. */
  tick?: { on: (id: string) => boolean; set: (id: string, v: boolean) => void }
}

export function DonRow({
  p,

  borrowed,
  c,
}: {
  p: Po

  borrowed: boolean
  c: DonRowCtx
}) {
  const { today, has, people, nick, mineOf, ownerOf } = c
  const late = assessPoLate(p, today)
  const noEta = isMissingEta(p)
  const fit = assessPoFit(p, c.lsxDue.get(p.production_order_id ?? ''))
  const on = c.tick?.on(p.id) ?? false
  return (
    /*
      BẤM DÒNG LÀ MỞ ĐƠN (17/09/2026, chủ dự án: "bỏ tính
      năng chọn đơn đi").

      Trước đó bấm dòng CHỌN nó: tô nền, mở khay bên phải,
      bật thanh hành động. Ba tầng đó nay đi cả — màn danh
      sách trả lời "đơn nào cần tôi động vào", còn động vào
      thì làm trên chứng từ, nơi có đủ dòng hàng và tiền để
      quyết. Một cú bấm, một chỗ đến, không còn bước giữa.
    */
    <Row anchor={p.id} selected={on || p.id === c.openId} onClick={() => c.open(p.id)}>
      <Cell pin className={p.status === 'cancelled' ? 'opacity-60' : undefined}>
        {/*
          MÃ ĐƠN LÀ LINK THẬT tới chứng từ đầy đủ.

          Trước 14/09/2026 nó là `<Code>` trần: mono + màu
          hành động nên ĐỌC RA là bấm được, mà bấm thì chỉ
          chọn dòng. Đường duy nhất tới chứng từ là bấm
          dòng → khay bên phải → "Mở đơn đầy đủ" — ba bước,
          và ở màn hẹp khay nằm ngoài tầm nhìn nên bước ba
          không thấy đâu. Chủ dự án báo đúng triệu chứng:
          "tạo đơn xong, vào xem chi tiết ở đâu không thấy".

          Giữ là thẻ `<a>` thật dù cả dòng nay cũng dẫn
          tới đó: chuột giữa mở tab mới, chuột phải có
          "mở trong tab mới" — một cái `onClick` trên dòng
          không cho được điều đó. `stopPropagation` để
          khỏi điều hướng hai lần.
        */}
        {/* Ô TÍCH (30/11/2026): chỉ ô này chọn đơn; bấm dòng vẫn mở đơn (khác 17/09). */}
        {c.tick && (
          <span className="mr-1 inline-block align-middle">
            <Tick
              checked={on}
              onChange={(v) => c.tick!.set(p.id, v)}
              label={`Chọn ${p.code}`}
            />
          </span>
        )}
        <Code
          as="a"
          href={`/mua-hang/don/${p.id}`}
          title={`Mở chứng từ ${p.code}`}
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
        >
          {p.code}
        </Code>
        {/*
          ĐƠN GỘP LỆNH: cột Lệnh SX ghi "09/26-27 - MX +1". Cột đó
          ẩn (đang gom theo lệnh) thì nói ở đây, NGẮN — nhãn dài
          "gộp với 09/26-27 - MX" từng nở cột Đơn lên 267px.
        */}
        {!has('chuoi') && (p.extra_lsx?.length ?? 0) > 0 && (
          <>
            {' '}
            <Hint
              title={`Một đơn mua cho ${[p.lsx_code, ...(p.extra_lsx ?? []).map((x) => x.code)].filter(Boolean).join(' + ')}`}
            >
              +{p.extra_lsx?.length} lệnh
            </Hint>
          </>
        )}
        {borrowed && (p.extra_lsx?.length ?? 0) === 0 && (
          <Tag tone="neutral">mua chung</Tag>
        )}
        {isPoOfDoneLsx(p) && (
          <span title="Mọi lệnh của đơn đã hoàn thành mà đơn vẫn còn mở — cập nhật đơn (đã về đủ / huỷ)">
            <Tag tone="warn">Lệnh đã xong</Tag>
          </span>
        )}
      </Cell>
      {/*
        TÊN NCC ĐỂ ĐỌC: bỏ phần loại hình công ty — cột từng
        cắt mất đúng phần phân biệt (26/46 tên > 30 ký tự).
        Tên đầy đủ khi rê chuột; ô tìm vẫn tìm theo tên đủ.
      */}
      {has('ncc') && (
        <Cell title={p.supplier_name} className="max-w-44">
          <span className="font-semibold">{supplierShortName(p.supplier_name)}</span>
        </Cell>
      )}
      {has('vat_tu') &&
        (() => {
          const m = materialSummary(p.material_names ?? [])
          const loai = poTemplateShort(p.template)
          return (
            <Cell
              grow
              title={[loai, ...(p.material_names ?? [])].filter(Boolean).join(' · ')}
            >
              {loai && <span className="font-semibold">{loai}</span>}
              {loai && m.head && ' · '}
              {m.head}
              {m.more > 0 && (
                <>
                  {' '}
                  <Hint>+{m.more} mã</Hint>
                </>
              )}
              {!loai && !m.head && <Num value="" />}
            </Cell>
          )
        })()}
      {/*
        LỆNH SX — mã lệnh, BẤM ĐƯỢC để lọc cả màn về đúng
        lệnh đó.

        Trước 16/09/2026 cột này tên "Chuỗi liên kết" và in
        `<mã đơn khách> › <mã lệnh>` bằng chữ mờ, không bấm
        được. Hai vấn đề: cái tên không nói ra đây là lệnh
        sản xuất, và thấy một lệnh đáng quan tâm thì phải đi
        vòng lên ô lọc gõ lại mã vừa đọc. Mã đơn khách bỏ
        khỏi cột — nó vẫn tìm được bằng ô tìm và vẫn nằm
        trên trang chi tiết.
      */}
      {has('chuoi') && (
        <Cell>
          {p.lsx_code ? (
            /* MỖI LỆNH MỘT DÒNG (30/09/2026): đơn gộp từng ghi "+1" phải rê
              chuột; nay bày hết, xếp dọc, lệnh nào cũng bấm được để lọc. */
            <span className="flex flex-col items-start gap-0.5">
              {[
                { id: p.production_order_id, code: p.lsx_code },
                ...(p.extra_lsx ?? []),
              ].map((x) => (
                <Code
                  key={`${x.id}:${x.code}`}
                  as="button"
                  type="button"
                  title={`Chỉ xem đơn của lệnh ${x.code}`}
                  onClick={(e: React.MouseEvent) => {
                    e.stopPropagation()
                    c.onLsx(x.id ?? 'all')
                  }}
                >
                  {x.code}
                </Code>
              ))}
            </span>
          ) : (
            <NgoaiLenhCell p={p} />
          )}
        </Cell>
      )}
      {/*
        CHỈ NHÃN TRẠNG THÁI (30/09/2026, chủ dự án: "cột trạng
        thái chỉ thể hiện trạng thái"). Câu "→ gửi NCC" từng
        đứng cạnh nhãn làm cột thành hai màu chữ trên mọi dòng;
        bước tiếp theo vẫn đọc được khi rê chuột.
      */}
      {has('trang_thai') && (
        <Cell
          title={[
            PO_STATUS_LABEL[p.status as PoStatus],
            PO_NEXT_HINT[p.status as PoStatus],
          ]
            .filter(Boolean)
            .join(' → ')}
        >
          <Tag tone={TONE[PO_STATUS_TONE[p.status as PoStatus]]}>
            {PO_STATUS_LABEL[p.status as PoStatus]}
          </Tag>
        </Cell>
      )}
      {has('ve_kho') && (
        <Cell num>
          <Num
            value={p.lines_total ? `${p.lines_done}/${p.lines_total} dòng` : ''}
            zero="dash"
          />
        </Cell>
      )}
      {has('hen') && (
        <Cell num className={late === 'overdue' ? 'text-[var(--stop)]' : undefined}>
          {p.expected_at ? (
            <>
              {/* Năm nay thì bỏ năm — cột hẹp lại ~35px để bảng vừa 1280. */}
              {p.expected_at.slice(0, 4) === today.slice(0, 4)
                ? dmy(p.expected_at).slice(0, 5)
                : dmy(p.expected_at)}
              {late === 'overdue' && (
                <span className="text-k-label ml-1">
                  quá {daysBetween(p.expected_at, today)} ng
                </span>
              )}
              {late === 'due_soon' && (
                <span className="text-k-label ml-1 text-[var(--warn)]">
                  còn {-daysBetween(p.expected_at, today)} ng
                </span>
              )}
            </>
          ) : noEta ? (
            <Tag tone="warn">chưa hẹn</Tag>
          ) : (
            <Num value="" />
          )}
        </Cell>
      )}
      {has('kip') && (
        <Cell>
          {fit === 'late' ? (
            <Tag tone="stop">Trễ SX</Tag>
          ) : fit === 'tight' ? (
            <Tag tone="warn">Sát hạn</Tag>
          ) : fit === 'ok' ? (
            <Tag tone="done">Kịp</Tag>
          ) : (
            <Num value="" />
          )}
        </Cell>
      )}
      {has('phu_trach') && (
        /* Tên GỌI (Nga, Huy) — cùng chữ trên hàng chip Người phụ
           trách; họ tên đầy đủ khi rê chuột. Chưa giao ai thì
           người lập đang cầm (lib/supply-scope). */
        <Cell
          muted
          title={
            people.find((u) => u.id === ownerOf(p))?.name ??
            p.assignee_name ??
            'chưa giao ai'
          }
        >
          {mineOf(p) ? '★ ' : ''}
          {(ownerOf(p) && nick.get(ownerOf(p)!)) ?? p.assignee_name ?? 'chưa giao ai'}
        </Cell>
      )}
      {has('gia_tri') && (
        <Cell num>
          <Num
            value={
              p.total
                ? // VND ngầm hiểu (chân bảng ghi ₫); ngoại tệ thì ghi rõ.
                  `${fmtMoney(p.total, p.currency)}${p.currency === 'VND' ? '' : ` ${p.currency}`}`
                : ''
            }
            strong
          />
        </Cell>
      )}
      {has('tao') && (
        <Cell num>
          <Num value={dmy(p.created_at)} muted />
        </Cell>
      )}
    </Row>
  )
}
