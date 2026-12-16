'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { ghiBanXemTruoc, PGT_NHAP } from '@/lib/po-print-nhap'
import { useRouterBao } from '@/lib/tai-trang'
import { num, type SourceRow } from '../giao-nhan.shared'
import {
  chonNhom,
  ctKeyOf,
  dvOf,
  gomNhom,
  raiSo,
  raiTheoCum,
  type CumNhom,
} from '@/lib/pgt-nhom'
import type {
  ChoGiaoRow,
  LapPhieuPayload,
} from '@/modules/dept/production/transfer-docs.service'
import type { PhieuNoi } from '@/modules/dept/production/transfer-diffs.service'

/**
 * State + xử lý trang LẬP PHIẾU GIAO (B1 bản vẽ C3CFrTWYecbksn1AP3WNSV, duyệt
 * 02/12/2026). Chọn TỔ GIAO → TỔ NHẬN trước (công đoạn theo tổ, sửa được), rồi
 * lệnh; lưới chỉ bày dòng của lệnh đi qua công đoạn giao. Vượt tồn và ngoài lộ
 * trình: cảnh báo, không chặn (Q3). Người giao / nhận gõ tự do, mặc định tổ
 * trưởng (Q4). Gửi xong sang trang chi tiết phiếu vừa lập.
 *
 * v2 (bản vẽ CS3hYfLiUC4cRT3DyRWD7c, duyệt Q1–Q5 03/12/2026): lưới gom SP →
 * cụm → đợt (`lib/pgt-nhom`), tick cụm / SP chọn cả nhóm, gõ ở dòng cụm rải
 * xuống đợt sớm trước; "Từ" / "Đến" mỗi bên một ô tổ · công đoạn.
 */

/** Một câu chặn: nói vướng gì + ô phải sửa (bấm câu là nhảy tới ô). */
export type Chan = { msg: string; o: string }

/** Ô "Giao nay" của một dòng nguồn. `O_DAU` = ô gõ đầu tiên đang hiện. */
export const oGiao = (componentId: string) => `pg-o-${componentId}`
export const oCum = (key: string) => `pg-c-${key}`
const O_DAU = 'pg-o-dau'
/** id bảng lưới — Enter / câu chặn tìm ô gõ trong đây (không dùng ref: d đi qua mọi khối). */
export const LUOI = 'pg-luoi'

/**
 * `chon`: mở từ tab Chờ giao — tổ giao + công đoạn chọn sẵn (`?tu=&cd=`); từ
 * tầng 3 Tồn BTP thêm `ct` = khoá chi tiết / cụm đã tick (`ctKeyOf`) → tick sẵn.
 */
/** Mở Lập phiếu có điền sẵn: từ Chờ giao / Tồn BTP, hoặc phiếu NỐI (giao bù · giao lại). */
export type ChonLap = { tu?: string; cd?: string; ct?: string[]; noi?: PhieuNoi }

/** Công đoạn không có dòng nào — hằng để memo không chạy lại mỗi lần vẽ. */
const KHONG_DONG: SourceRow[] = []

export function useLapPhieu(p: LapPhieuPayload, chon: ChonLap = {}) {
  const router = useRouterBao()
  const team = (id: string) => p.teams.find((t) => t.id === id) ?? null
  const stageLabel = (c: string | null | undefined) =>
    c ? (p.stages.find((s) => s.code === c)?.label ?? c) : '—'

  const cdChon = chon.cd && p.stages.some((s) => s.code === chon.cd) ? chon.cd : null
  const tuMacDinh =
    chon.tu && team(chon.tu) ? chon.tu : cdChon ? '' : (p.me?.team_id ?? '')
  const [tuTo, setTuTo] = useState(tuMacDinh)
  const [tuCd, setTuCd] = useState(cdChon ?? team(tuMacDinh)?.stage_code ?? '')
  const [denTo, setDenTo] = useState(chon.noi?.den_to ?? '')
  const [denCd, setDenCd] = useState(chon.noi?.den_cd ?? '')
  const [lsxId, setLsxId] = useState(p.lsx_chon ?? '')
  const [ngay, setNgay] = useState(p.today)
  const [nguoiGiao, setNguoiGiao] = useState(team(tuMacDinh)?.head ?? '')
  const [nguoiNhan, setNguoiNhan] = useState(
    chon.noi?.den_to ? (team(chon.noi.den_to)?.head ?? '') : '',
  )
  /** Nhận một nhịp — mặc định BẬT (chốt 10/12/2026: Thống kê ghi hộ cả hai phía). */
  const [nhanLuon, setNhanLuon] = useState(true)
  const [note, setNote] = useState(chon.noi?.nhan ?? '')

  /** Nguồn MỌI công đoạn của lệnh, tải một lượt — đổi tổ / công đoạn không gọi lại máy chủ. */
  const [tatCa, setTatCa] = useState<{
    lsx: string
    by: Record<string, SourceRow[]>
  } | null>(null)
  const [nguonLoi, setNguonLoi] = useState<{ lsx: string; msg: string } | null>(null)
  const [giao, setGiao] = useState<Record<string, string>>({})
  const [ghiChu, setGhiChu] = useState<Record<string, string>>({})
  const [loc, setLoc] = useState('')
  const [chiConTon, setChiConTon] = useState(true)
  // Q5: công đoạn đi theo tổ; ô đổi công đoạn chỉ hiện khi bấm "khác" hoặc tổ chưa gắn.
  const [tuDoiCd, setTuDoiCd] = useState(
    !!cdChon && !!tuMacDinh && team(tuMacDinh)?.stage_code !== cdChon,
  )
  const [denDoiCd, setDenDoiCd] = useState(false)
  // Q1: SP mở sẵn, cụm gập sẵn.
  const [spDong, setSpDong] = useState<Set<string>>(new Set())
  const [cumMo, setCumMo] = useState<Set<string>>(new Set())
  /** Ô cụm đang gõ: giữ đúng chữ người gõ, số đã rải xuống đợt. */
  const [cumNhap, setCumNhap] = useState<{ key: string; v: string } | null>(null)
  /** Dòng nhận số do RẢI từ dòng cụm (viền nét đứt); sửa tay thì bỏ khỏi đây. */
  const [raiIds, setRaiIds] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  // Tải nguồn MỘT lần mỗi lệnh (mọi công đoạn) — trước 12/12/2026 mỗi lần chọn tổ
  // giao khác công đoạn là gọi lại 2–4 s ("mỗi khi chọn tổ sẽ load lại").
  useEffect(() => {
    if (!lsxId) return
    let huy = false
    api<Record<string, SourceRow[]>>(`/api/dept/production/giao-nhan/nguon?lsx=${lsxId}`)
      .then((by) => !huy && setTatCa({ lsx: lsxId, by }))
      .catch(
        (e) =>
          !huy &&
          setNguonLoi({
            lsx: lsxId,
            msg: apiErrorText(e, 'Không tải được dòng của lệnh'),
          }),
      )
    return () => {
      huy = true
    }
  }, [lsxId])
  const nguon: SourceRow[] | null =
    tatCa && tatCa.lsx === lsxId && tuCd ? (tatCa.by[tuCd] ?? KHONG_DONG) : null
  // Bảng CẶP TỔ còn hàng của lệnh (Q2 bản vẽ RZL2DquF…, 10/12/2026): bày khi chưa
  // chọn tổ giao; bấm một hàng là điền Từ (+ Đến theo lộ trình khi nguồn tải xong).
  const [choGiao, setChoGiao] = useState<{ lsx: string; rows: ChoGiaoRow[] } | null>(null)
  useEffect(() => {
    if (!lsxId) return
    let huy = false
    api<ChoGiaoRow[]>(`/api/dept/production/giao-nhan/cho-giao?lsx=${lsxId}`)
      .then((rows) => !huy && setChoGiao({ lsx: lsxId, rows }))
      .catch(() => !huy && setChoGiao({ lsx: lsxId, rows: [] }))
    return () => {
      huy = true
    }
  }, [lsxId])
  // Tồn BTP tầng 3 (Q4): dòng đã tick ở đó → chọn sẵn mọi đợt còn hàng, MỘT lần khi
  // nguồn tải xong (điều chỉnh state theo dữ liệu, không effect).
  const [ctDaDien, setCtDaDien] = useState(false)
  if (!ctDaDien && nguon && chon.noi) {
    // Phiếu nối: một chi tiết, đúng số còn phải giao bù / giao lại.
    setCtDaDien(true)
    const r = nguon.find((x) => x.component_id === chon.noi!.component_id)
    if (r) {
      setGiao({ [r.component_id]: String(chon.noi.qty) })
      setCumMo(new Set(gomNhom([r]).flatMap((s) => s.cums.map((c) => c.key))))
    }
  }
  if (!ctDaDien && nguon && chon.ct?.length) {
    setCtDaDien(true)
    const ks = new Set(chon.ct)
    const rows = nguon.filter((r) => ks.has(ctKeyOf(r)))
    if (rows.length) {
      setGiao((g) => chonNhom(rows, g))
      // Mở cụm chứa dòng đã chọn — cụm mặc định gập, không mở thì không thấy gì.
      setCumMo(new Set(gomNhom(rows).flatMap((s) => s.cums.map((c) => c.key))))
    }
  }
  const datLaiNguon = () => {
    setGiao({})
    setGhiChu({})
    setCumMo(new Set())
    setSpDong(new Set())
    setRaiIds(new Set())
  }

  /** Tổ nhận gợi ý = tổ phụ trách công đoạn kế tiếp hay gặp nhất; >1 tổ (Sơn) thì không đoán. */
  const keTiep = useMemo(() => {
    const dem = new Map<string, number>()
    for (const r of nguon ?? []) {
      if (r.next_stage) dem.set(r.next_stage, (dem.get(r.next_stage) ?? 0) + 1)
    }
    return [...dem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }, [nguon])
  const toKeTiep = useMemo(
    () => (keTiep ? p.teams.filter((t) => t.stage_code === keTiep && t.id !== tuTo) : []),
    [keTiep, p.teams, tuTo],
  )

  const chonDenTo = (id: string) => {
    setDenTo(id)
    setDenCd(team(id)?.stage_code ?? '')
    setNguoiNhan(team(id)?.head ?? '')
    setLoi(null)
  }
  // Chưa chọn tổ nhận mà gợi ý đúng MỘT tổ → điền sẵn (điều chỉnh state theo dữ liệu).
  const [goiYDaDien, setGoiYDaDien] = useState<string | null>(null)
  if (!denTo && toKeTiep.length === 1 && goiYDaDien !== toKeTiep[0].id) {
    setGoiYDaDien(toKeTiep[0].id)
    chonDenTo(toKeTiep[0].id)
  }

  const chonTuTo = (id: string) => {
    setTuTo(id)
    const st = team(id)?.stage_code ?? ''
    if (st !== tuCd) datLaiNguon()
    setTuCd(st)
    setNguoiGiao(team(id)?.head ?? '')
    // Đổi tổ giao thì tổ nhận cũ hết nghĩa — bỏ để gợi ý lại theo lộ trình mới.
    if (id !== tuTo) chonDenTo('')
    setGoiYDaDien(null)
  }
  /** Bấm một hàng bảng cặp tổ: công đoạn có MỘT tổ thì chọn tổ đó, nhiều tổ (Sơn) thì
   *  chỉ đặt công đoạn và đưa con trỏ vào ô Từ — không đoán tổ. */
  const chonCap = (stage: string) => {
    const ts = p.teams.filter((t) => t.stage_code === stage)
    if (ts.length === 1) {
      chonTuTo(ts[0].id)
      return
    }
    setTuCd(stage)
    setTimeout(() => document.getElementById('pg-tu')?.focus(), 0)
  }
  const chonTuCd = (st: string) => {
    if (st !== tuCd) datLaiNguon()
    setTuCd(st)
    setGoiYDaDien(null)
  }
  const chonLenh = (id: string) => {
    if (id !== lsxId) datLaiNguon()
    setLsxId(id)
    // state null: Next coi state có cờ nội bộ là lệnh của nó (bẫy 05/11).
    window.history.replaceState(null, '', id ? `?lsx=${id}` : location.pathname)
  }

  // ── Lưới ────────────────────────────────────────────────────────────────
  /** Q3: cột Quy cách chỉ hiện khi có dòng ghi; một đơn vị thì ghi lên tiêu đề. */
  const coQuyCach = useMemo(() => (nguon ?? []).some((r) => r.spec), [nguon])
  const dvChung = useMemo(() => {
    const s = new Set((nguon ?? []).map(dvOf))
    return s.size === 1 ? [...s][0] : null
  }, [nguon])
  const hien = useMemo(() => {
    const q = loc.trim().toLowerCase()
    return (nguon ?? []).filter(
      (r) =>
        (!chiConTon || r.on_hand > 0 || r.component_id in giao) &&
        (!q ||
          `${r.product_code} ${r.product_name ?? ''} ${r.cluster ?? ''} ${r.name} ${r.spec ?? ''}`
            .toLowerCase()
            .includes(q)),
    )
  }, [nguon, loc, chiConTon, giao])
  const nhom = useMemo(() => gomNhom(hien), [hien])
  /** Đang lọc chữ → mở hết để thấy dòng khớp. */
  const moHetDoLoc = loc.trim() !== ''
  const spMo = (k: string) => moHetDoLoc || !spDong.has(k)
  const cumDangMo = (k: string) => moHetDoLoc || cumMo.has(k)
  const latSp = (k: string) =>
    setSpDong((s) => {
      const x = new Set(s)
      if (x.has(k)) x.delete(k)
      else x.add(k)
      return x
    })
  const latCum = (k: string) =>
    setCumMo((s) => {
      const x = new Set(s)
      if (x.has(k)) x.delete(k)
      else x.add(k)
      return x
    })
  const moHet = () => {
    setSpDong(new Set())
    setCumMo(new Set(nhom.flatMap((s) => s.cums.map((c) => c.key))))
  }
  const gapHet = () => setCumMo(new Set())

  const xoaSo = () => {
    setGiao({})
    setRaiIds(new Set())
  }
  const boRai = (ids: string[]) =>
    setRaiIds((s) => {
      if (!ids.some((id) => s.has(id))) return s
      const x = new Set(s)
      for (const id of ids) x.delete(id)
      return x
    })
  const goDong = (id: string, v: string) => {
    setGiao((g) => ({ ...g, [id]: v }))
    boRai([id])
  }
  const focusSau = (id: string) =>
    setTimeout(() => {
      const el = document.getElementById(id) as HTMLInputElement | null
      el?.focus()
      el?.select()
    }, 0)
  /**
   * Tick một dòng = chọn chi tiết / cụm của một đợt: điền sẵn số tồn (0 thì để
   * trống) rồi đưa con trỏ vào ô để sửa. Bỏ tick = bỏ dòng khỏi phiếu.
   */
  const chonDong = (r: { component_id: string; on_hand: number }) => {
    if (r.component_id in giao) {
      boDong([r.component_id])
      return
    }
    setGiao((g) => ({ ...g, [r.component_id]: r.on_hand > 0 ? String(r.on_hand) : '' }))
    focusSau(oGiao(r.component_id))
  }
  const boDong = (ids: string[]) => {
    setGiao((g) => {
      const x = { ...g }
      for (const id of ids) delete x[id]
      return x
    })
    boRai(ids)
  }
  /** Q1: tick cụm / SP — chưa chọn hết thì chọn hết, chọn hết rồi thì bỏ. */
  /**
   * Q1: tick cụm / SP — chưa chọn hết thì chọn hết, chọn hết rồi thì bỏ. Khi
   * chọn thì MỞ nhóm ra để thấy ô số mà sửa (03/12: tick SP đang gập, chủ dự án
   * tưởng "không cho điền số lượng giao").
   */
  const latNhom = (rows: SourceRow[], mo?: { sp: string; cums: string[] }) => {
    const het = rows.every((r) => r.component_id in giao)
    if (het) {
      boDong(rows.map((r) => r.component_id))
      return
    }
    setGiao((g) => chonNhom(rows, g))
    if (!mo) return
    setSpDong((s) => {
      if (!s.has(mo.sp)) return s
      const x = new Set(s)
      x.delete(mo.sp)
      return x
    })
    if (mo.cums.length) setCumMo((s) => new Set([...s, ...mo.cums]))
  }

  /** Q2: gõ tổng ở dòng cụm → rải xuống đợt sớm trước (thay số các đợt của cụm). */
  const goCum = (key: string, rows: SourceRow[], v: string) => {
    setCumNhap({ key, v })
    const ids = rows.map((r) => r.component_id)
    const rai = raiSo(rows, num(v))
    setGiao((g) => {
      const x = { ...g }
      for (const id of ids) delete x[id]
      for (const [id, q] of Object.entries(rai)) x[id] = String(q)
      return x
    })
    setRaiIds((s) => {
      const x = new Set(s)
      for (const id of ids) x.delete(id)
      for (const id of Object.keys(rai)) x.add(id)
      return x
    })
  }
  const roiCum = () => setCumNhap(null)
  /**
   * Gõ SỐ CỤM (bộ) ở dòng cụm → mỗi chi tiết = số cụm × định mức, rải xuống đợt
   * (`raiTheoCum`). 12/12/2026, chủ dự án: "giao đủ chi tiết để làm 300 cụm thì
   * thống kê phải tự tính". Khoá gõ riêng (`#n`) để không lẫn với ô tổng của cụm.
   */
  const goSoCum = (c: CumNhom<SourceRow>, v: string) => {
    setCumNhap({ key: c.key + '#n', v })
    const ids = c.rows.map((r) => r.component_id)
    const rai = raiTheoCum(c, num(v))
    setGiao((g) => {
      const x = { ...g }
      for (const id of ids) delete x[id]
      for (const [id, q] of Object.entries(rai)) x[id] = String(q)
      return x
    })
    setRaiIds((s) => {
      const x = new Set(s)
      for (const id of ids) x.delete(id)
      for (const id of Object.keys(rai)) x.add(id)
      return x
    })
  }

  /** Mở nhóm chứa dòng rồi đưa con trỏ tới ô của nó (câu cảnh báo bấm được). */
  const moToi = (r: SourceRow) => {
    const g = gomNhom([r])[0]
    setSpDong((s) => {
      const x = new Set(s)
      x.delete(g.key)
      return x
    })
    setCumMo((s) => new Set(s).add(g.cums[0].key))
    // Ô gõ ở dòng CHI TIẾT (gộp đợt) hoặc ở dòng cụm khi cụm là chính thứ giao.
    const c = g.cums[0]
    setTimeout(() => diToi(oCum(c.motThu ? c.key : ctKeyOf(r))), 0)
  }
  // Enter = xuống ô gõ kế tiếp đang hiện (dòng cụm lẫn dòng đợt).
  const xuong = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const all = [
      ...(document
        .getElementById(LUOI)
        ?.querySelectorAll<HTMLInputElement>('input.sx-cell.num') ?? []),
    ]
    all[all.indexOf(e.currentTarget) + 1]?.focus()
  }

  const dongGiao = useMemo(
    () => (nguon ?? []).filter((r) => num(giao[r.component_id]) > 0),
    [nguon, giao],
  )
  /** Số MỤC đang giao (chi tiết / cụm, gộp mọi đợt) — dòng lệnh bên dưới là việc của máy. */
  const soMuc = useMemo(() => new Set(dongGiao.map(ctKeyOf)).size, [dongGiao])
  /** Tổng theo ĐƠN VỊ — chi tiết và cụm không cộng dọc (luật B6). */
  const tongTheoDv = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of dongGiao) {
      const dv = r.unit ?? (r.kind === 'assembly' ? 'cụm' : 'cái')
      m.set(dv, (m.get(dv) ?? 0) + num(giao[r.component_id]))
    }
    return [...m]
  }, [dongGiao, giao])
  const vuotTon = dongGiao.filter((r) => num(giao[r.component_id]) - r.on_hand > 0.001)
  const ngoaiLoTrinh = dongGiao.filter(
    (r) => r.next_stage && denCd && r.next_stage !== denCd,
  )
  const lacTuyen = (r: SourceRow) => !!(r.next_stage && denCd && r.next_stage !== denCd)

  const chan: Chan | null = !tuTo
    ? { msg: 'Chọn tổ giao', o: 'pg-tu' }
    : !tuCd
      ? { msg: 'Tổ giao chưa gắn công đoạn — chọn công đoạn giao', o: 'pg-tu-cd' }
      : !lsxId
        ? { msg: 'Chọn lệnh', o: 'pg-lenh' }
        : !denTo
          ? {
              msg:
                toKeTiep.length > 1
                  ? `${stageLabel(keTiep)} có ${toKeTiep.length} tổ — chọn ${toKeTiep.map((t) => t.name).join(' hay ')}`
                  : 'Chọn tổ nhận',
              o: 'pg-den',
            }
          : denTo === tuTo
            ? { msg: 'Tổ nhận trùng tổ giao', o: 'pg-den' }
            : !denCd
              ? {
                  msg: 'Tổ nhận chưa gắn công đoạn — chọn công đoạn nhận',
                  o: 'pg-den-cd',
                }
              : denCd === tuCd
                ? { msg: 'Công đoạn nhận phải khác công đoạn giao', o: 'pg-den-cd' }
                : ngay > p.today
                  ? { msg: 'Ngày giao chưa tới', o: 'pg-ngay' }
                  : dongGiao.length === 0
                    ? { msg: 'Chưa chọn dòng nào — tick cụm hoặc gõ số', o: O_DAU }
                    : dongGiao.length > 1000
                      ? { msg: 'Quá 1.000 dòng — tách thành hai phiếu', o: O_DAU }
                      : nhanLuon && !nguoiNhan.trim()
                        ? {
                            msg: 'Nhận luôn — ghi tên người nhận hàng thật',
                            o: 'pg-nguoi-nhan',
                          }
                        : null
  function diToi(o: string) {
    if ((o === 'pg-tu-cd' && !tuDoiCd) || (o === 'pg-den-cd' && !denDoiCd)) {
      if (o === 'pg-tu-cd') setTuDoiCd(true)
      else setDenDoiCd(true)
      setTimeout(() => diToi(o), 0)
      return
    }
    const el =
      o === O_DAU
        ? document
            .getElementById(LUOI)
            ?.querySelector<HTMLInputElement>('input.sx-cell.num')
        : document.getElementById(o)
    el?.focus()
    el?.scrollIntoView({ block: 'nearest' })
  }

  /** Thân gửi — MỘT chỗ cho "Gửi phiếu" lẫn "Xem trước phiếu in" (cùng tờ in). */
  const thanGui = () => ({
    production_order_id: lsxId,
    from_stage: tuCd,
    from_team_id: tuTo,
    to_stage: denCd,
    to_team_id: denTo,
    entry_date: ngay,
    note: note.trim() || null,
    giver_name: nguoiGiao.trim() || null,
    receiver_name: nguoiNhan.trim() || null,
    nhan_ngay: nhanLuon,
    diff_id: chon.noi?.diff_id ?? null,
    repair_doc_id: chon.noi?.repair_doc_id ?? null,
    lines: dongGiao.map((x) => ({
      component_id: x.component_id,
      qty: num(giao[x.component_id]),
      note: ghiChu[x.component_id]?.trim() || null,
    })),
  })

  const gui = async () => {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ doc_no: string; warnings: string[] }>(
        '/api/dept/production/giao-nhan',
        { method: 'POST', body: thanGui() },
      )
      // Sang thẳng trang phiếu vừa lập (B2): in phiếu ngay, hoặc tổ nhận nhận tại chỗ.
      router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`)
    } catch (e) {
      setLoi(apiErrorText(e, 'Không gửi được phiếu'))
      setBusy(false)
    }
  }

  /**
   * XEM TRƯỚC PHIẾU IN (03/12/2026): mở tab in với bản đang lập — server dựng tờ
   * y như phiếu đã gửi, không ghi gì. Cùng câu chặn với Gửi (trừ ngày giao tương
   * lai: xem trước vẫn được).
   */
  const chanXem = chan && chan.o !== 'pg-ngay' ? chan : null
  const xemTruoc = () => {
    if (chanXem) return
    const k = ghiBanXemTruoc(thanGui(), PGT_NHAP)
    window.open(`/print/giao-to/nhap?k=${k}`, '_blank')
  }

  return {
    p,
    stageLabel,
    team,
    tuTo,
    chonTuTo,
    tuCd,
    chonTuCd,
    denTo,
    chonDenTo,
    denCd,
    setDenCd,
    keTiep,
    toKeTiep,
    lsxId,
    chonLenh,
    ngay,
    setNgay,
    nguoiGiao,
    setNguoiGiao,
    nguoiNhan,
    setNguoiNhan,
    nhanLuon,
    setNhanLuon,
    note,
    setNote,
    nguon: lsxId && tuCd ? nguon : [],
    choGiao: lsxId && choGiao?.lsx === lsxId ? choGiao.rows : null,
    chonCap,
    nguonLoi: nguonLoi && nguonLoi.lsx === lsxId ? nguonLoi.msg : null,
    giao,
    setGiao,
    ghiChu,
    setGhiChu,
    loc,
    setLoc,
    chiConTon,
    setChiConTon,
    hien,
    nhom,
    coQuyCach,
    dvChung,
    spMo,
    cumDangMo,
    latSp,
    latCum,
    moHet,
    gapHet,
    xoaSo,
    chonDong,
    goDong,
    latNhom,
    goCum,
    cumNhap,
    goSoCum,
    roiCum,
    raiIds,
    moToi,
    xuong,
    tuDoiCd: tuDoiCd || (!!tuTo && !tuCd),
    setTuDoiCd,
    denDoiCd: denDoiCd || (!!denTo && !denCd),
    setDenDoiCd,
    dongGiao,
    soMuc,
    tongTheoDv,
    vuotTon,
    ngoaiLoTrinh,
    lacTuyen,
    chan,
    diToi,
    busy,
    loi,
    gui,
    chanXem,
    xemTruoc,
  } as const
}

export type LapPhieuCtx = ReturnType<typeof useLapPhieu>
