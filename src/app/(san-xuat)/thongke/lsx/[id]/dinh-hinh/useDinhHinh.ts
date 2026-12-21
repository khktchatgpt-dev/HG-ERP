'use client'

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import { isSingleCell, parsePasteGrid, pasteFootprint } from '@/lib/entry-paste'
import { chuanHoaO } from '@/lib/so-o-luoi'
import { khoaCum } from '@/lib/khoa-cum'
import { giuKhoa, gopBangTheoMa, lopCua, moTheoDot } from '@/lib/gom-dot-ma'
import { routeForGroup } from '@/lib/stage-route'
import { khoaChiTiet } from '@/lib/lo-trinh-nhom'
import {
  chenDongCum,
  chotCuoiTrongCum,
  cumThieuDong,
  laHangMua,
  vuongCumMacNhien,
  type CumThieu,
} from '@/lib/tao-cum'
import {
  EDIT_COLS,
  cayDong,
  cellId,
  chuKyNhap,
  emptyDraft,
  num,
  readMore,
  rowProblems,
  thuTuCay,
  subscribeMore,
  toDraft,
  visibleCols,
  writeMore,
  xepTheoCum,
  type DinhHinhProps,
  type CayDong,
  type Draft,
  type InitialRow,
} from './dinh-hinh.shared'

const xoaKhoa = (s: ReadonlySet<string>, k: string) => {
  const n = new Set(s)
  n.delete(k)
  return n
}

export type TabKey = 'chi_tiet' | 'lo_trinh'

/**
 * State + xử lý màn Định hình. Một bản nháp cho cả hai tab (chi tiết + lộ trình
 * theo cụm), một nút Lưu (ghép theo dòng từ 30/11/2026). Ô chốt giá trị lúc rời ô.
 */
export function useDinhHinh(p: DinhHinhProps) {
  const router = useRouter()
  // ── MỖI MÃ MỘT BẢNG (bản vẽ 15/11/2026 SNZSog1E…, Q2; 10/12/2026: gom cả khi các
  // đợt đang lệch — lib/gom-dot-ma). Bảng bày = hợp các dòng của mọi đợt, đặt trên
  // dòng lệnh đại diện; đợt đi theo bị ẩn; Lưu áp cho mọi đợt của mã ĐÃ SỬA.
  const gop = useMemo(
    () => (p.gomTheoMa ? gopBangTheoMa(p.orderLines, p.initialRows) : null),
    [p.gomTheoMa, p.orderLines, p.initialRows],
  )
  // Khoá dòng lúc mở màn đánh theo VỊ TRÍ (12/12/2026): `newKey` là bộ đếm toàn cục,
  // máy chủ đếm dồn qua mọi lượt tải nên id ô (`dh-r46-cluster`) lệch với trình duyệt
  // (`dh-r1-cluster`) → lỗi hydrate, "Tới dòng" và con trỏ dòng mới không tìm thấy ô.
  const dungBang = () =>
    xepTheoCum((gop ? gop.rows : p.initialRows).map(toDraft)).map((r, i) => ({
      ...r,
      key: `k${i}`,
    }))
  const [rows, setRows] = useState<Draft[]>(dungBang)
  // `tab` chỉ còn màn gộp Lộ trình công đoạn dùng ngầm (ma trận); màn Bảng chi
  // tiết không có tab nữa (04/11/2026) — giữ để `goFirst` đưa về lưới.
  const [tab, setTab] = useState<TabKey>('chi_tiet')
  // `initialSp` là id dòng lệnh (Lộ trình công đoạn) hoặc MÃ HÀNG (`?sp=` từ Ghi sản
  // lượng, 15/11) — mã thì lấy dòng ĐẦU của mã, đúng đại diện khi gom theo mã.
  const [spLoc, setSpLoc] = useState(
    () =>
      p.orderLines.find((l) => l.id === p.initialSp)?.id ??
      p.orderLines.find((l) => l.product_code === p.initialSp)?.id ??
      // Một mã một lúc (bản vẽ 15/12/2026 Q1): không chỉ định thì mở mã ĐẦU. Dòng đầu
      // của một mã chính là dòng đại diện khi gom theo mã. "tất cả" vẫn chọn được.
      p.orderLines[0]?.id ??
      '',
  )
  const [seedProfile, setSeedProfile] = useState(false)
  // Ghi ngược lộ trình cụm lên hồ sơ SP — mặc định BẬT (chủ dự án 04/11/2026:
  // kế hoạch định hình trên lệnh là đường chính, hồ sơ SP đi theo). Bỏ tick khi
  // lệnh này là ngoại lệ một lần.
  const [syncProfile, setSyncProfile] = useState(true)
  const [busy, setBusy] = useState(false)
  // Lưu xong còn chờ máy chủ dựng lại bảng (router.refresh) — giữ nút khoá + báo
  // "đang cập nhật" tới khi bảng mới về (16/11/2026): lưu lần hai lúc bảng cũ
  // còn trên màn là ghi đè bằng bản cũ.
  const [taiLai, startTaiLai] = useTransition()
  const ban = busy || taiLai
  const [dirty, setDirty] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  const more = useSyncExternalStore(subscribeMore, readMore, () => false)
  const toggleMore = () => writeMore(!more)
  const cols = useMemo(() => visibleCols(more), [more])

  // 30/11/2026: lệnh có sổ vẫn sửa được — Lưu ghép theo dòng, chỉ dòng có số không bỏ được.
  const editable = p.canEdit && !p.lsxClosed

  // Nhận lại bảng từ máy chủ sau khi Lưu (router.refresh) — mẫu "điều chỉnh state theo
  // prop". Chỉ khi không còn gì sửa dở; khoá React của dòng giữ nguyên nên ô đang gõ
  // không bị dựng lại. Thiếu bước này thì hai dòng vừa nhập làm một vẫn nằm hai dòng
  // trên màn, dòng vừa thêm vẫn không có id.
  const [nguon, setNguon] = useState(p.initialRows)
  if (nguon !== p.initialRows) {
    setNguon(p.initialRows)
    if (gop && !dirty)
      setRows((cu) => xepTheoCum(giuKhoa(cu, gop.rows.map(toDraft), gop)))
  }

  const gom = useMemo(() => gop?.gom ?? new Map<string, string[]>(), [gop])
  const diTheo = useMemo(() => new Set([...gom.values()].flat()), [gom])
  /** Dòng lệnh BÀY (đại diện của mã nhiều đợt + mã một đợt). */
  const linesHien = useMemo(
    () => p.orderLines.filter((l) => !diTheo.has(l.id)),
    [p.orderLines, diTheo],
  )
  const rowsHien = useMemo(
    () => rows.filter((r) => !diTheo.has(r.production_order_line_id)),
    [rows, diTheo],
  )
  // Bộ dòng GỐC của mọi đợt: mã không ai sửa gửi lại nguyên (sửa mã A không tự đưa các
  // đợt đang lệch của mã B về một bảng); dòng đang có giữ phần riêng của đợt.
  const goc = useMemo(() => p.initialRows.map(toDraft), [p.initialRows])
  const gocTheoId = useMemo(
    () => new Map(goc.filter((r) => r.id).map((r) => [r.id!, r])),
    [goc],
  )
  const bayDau = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of (gop?.rows ?? []).map(toDraft))
      m.set(
        r.production_order_line_id,
        `${m.get(r.production_order_line_id) ?? ''}${chuKyNhap(r)}\n`,
      )
    return m
  }, [gop])
  /**
   * Bộ dòng đem lưu — dòng bày nhân ra mọi đợt của mã, mỗi dòng mang id của ĐÚNG dòng
   * tương ứng ở đợt đó (lib/gom-dot-ma.moTheoDot): Lưu cập nhật tại chỗ, số của đợt
   * nào ở lại đợt đó; đợt chưa có dòng thì thêm. Thứ màn này không cho sửa (lộ trình,
   * vật tư gắn, số cây) mỗi đợt giữ của riêng nó.
   */
  const moRa = useMemo(() => {
    if (!gop) return { rows: rowsHien, nhap: [] as [Draft, Draft][] }
    const nay = new Map<string, string>()
    for (const r of rowsHien)
      nay.set(
        r.production_order_line_id,
        `${nay.get(r.production_order_line_id) ?? ''}${chuKyNhap(r)}\n`,
      )
    return moTheoDot(rowsHien, gop, {
      rieng: (id) => {
        const g = gocTheoId.get(id)
        return (
          g && {
            stages: g.stages,
            first_stage: g.first_stage,
            final_stage: g.final_stage,
            material_id: g.material_id,
            material_type: g.material_type,
            pcs_per_bar: g.pcs_per_bar,
          }
        )
      },
      giuNguyen: (dd) => {
        if ((nay.get(dd) ?? '') !== (bayDau.get(dd) ?? '')) return null
        const ids = new Set([dd, ...(gop.gom.get(dd) ?? [])])
        return goc.filter((r) => ids.has(r.production_order_line_id))
      },
    })
  }, [gop, rowsHien, goc, gocTheoId, bayDau])
  const rowsLuu = moRa.rows
  /** Dòng bày sẽ bị NHẬP vào dòng trùng (loại, cụm, tên) ở các đợt khác → dòng nhận. */
  const biNhap = useMemo(() => new Map(moRa.nhap.map(([x, y]) => [x.key, y])), [moRa])
  /**
   * Tổng số lượng của mã trên CẢ LỆNH (cộng mọi dòng giao hàng của mã). Thống kê làm
   * theo tổng đơn hàng, không chia đợt (chủ dự án 10/12/2026) — màn không bày số đợt.
   */
  const dotCua = (lineId: string) => {
    const ids = new Set([lineId, ...(gom.get(lineId) ?? [])])
    return {
      sl: p.orderLines.filter((l) => ids.has(l.id)).reduce((x, l) => x + l.qty, 0),
    }
  }
  /** Dòng chi tiết đứng sau một dòng bày: dòng tương ứng ở các đợt (mã một đợt: chính nó). */
  const thanhVien = (r: { id?: string | null; lop?: string | null }): string[] => {
    const lop = gop ? lopCua(r, gop) : null
    if (lop) return [...(gop!.thanhVien.get(lop)?.values() ?? [])]
    return r.id ? [r.id] : []
  }
  const daDung = useMemo(() => new Set(p.usedIds), [p.usedIds])
  /** Dòng đã có số (ở BẤT KỲ đợt nào của mã) — bỏ dòng = xoá kèm số, phải xác nhận. */
  const coSo = (r: Draft) => thanhVien(r).some((id) => daDung.has(id))
  /** Công đoạn đã có số của dòng (mọi đợt của mã) — không bỏ khỏi lộ trình được. */
  const soO = (r: Draft, stage: string) =>
    thanhVien(r).some((id) => p.usedStages[id]?.includes(stage))

  useEffect(() => {
    if (!editable) return
    document.querySelector<HTMLInputElement>('[data-cell="0:0"]:not([disabled])')?.focus()
  }, [editable])

  const patch = (k: string, x: Partial<Draft>) => {
    if ('cluster' in x) {
      // Đổi cụm của chi tiết → tự có dòng CỤM nếu cụm chưa có + mốc dừng (vaoCum).
      vaoCum(
        rows.map((r) => (r.key === k ? { ...r, ...x } : r)),
        (r) => r.key === k,
      )
      return
    }
    setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...x } : r)))
    if ('qty_per_unit' in x) setCumMoi((s) => (s.has(k) ? xoaKhoa(s, k) : s))
    setDirty(true)
    setLoi(null)
  }
  /**
   * Đổi tên một CỤM (dòng CỤM + mọi chi tiết đang mang tên cũ của nó, cùng dòng lệnh).
   * Tên trùng một cụm khác của mã thì thôi — hai cụm nhập làm một là việc của "vào cụm".
   */
  const doiTenCum = (asmKey: string, ten: string) => {
    const t = ten.trim().replace(/\s+/g, ' ')
    const asm = rows.find((r) => r.key === asmKey)
    if (!asm || !t) return
    const cu = khoaCum(asm.cluster || asm.name)
    if (khoaCum(t) === cu) {
      if (t !== asm.name) patchRaw(asmKey, { name: t, cluster: t })
      return
    }
    const trung = rows.some(
      (r) =>
        r.kind === 'assembly' &&
        r.key !== asmKey &&
        r.production_order_line_id === asm.production_order_line_id &&
        khoaCum(r.cluster || r.name) === khoaCum(t),
    )
    if (trung) {
      setLoi(`Mã này đã có cụm "${t}" — chọn cụm đó ở ô Cụm của từng chi tiết`)
      return
    }
    setRows((rs) =>
      rs.map((r) =>
        r.production_order_line_id !== asm.production_order_line_id
          ? r
          : r.key === asmKey
            ? { ...r, name: t, cluster: t }
            : r.kind === 'part' && khoaCum(r.cluster) === cu
              ? { ...r, cluster: t }
              : r,
      ),
    )
    setDirty(true)
    setLoi(null)
  }
  const patchRaw = (k: string, x: Partial<Draft>) => {
    setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...x } : r)))
    setDirty(true)
  }

  // ── TẠO CỤM TRÊN BẢNG (bản vẽ 12/12/2026 21UqkvksR61CnjjF4GTU7W, Q1–Q7) ──────
  /** Công đoạn cụm bắt đầu (công đoạn đầu khai đếm theo cụm; mặc định Hàn). */
  const cumBatDau =
    p.stageCfg.find((c) => c.meta.count_level === 'cluster')?.code ?? 'han'
  /** Dòng CỤM vừa tạo — ô số cụm / SP viền "kiểm lại" tới khi người gõ lại (Q3). */
  const [cumMoi, setCumMoi] = useState<ReadonlySet<string>>(new Set())
  /** Dòng đang tick để "Gán cụm…" (Q2). */
  const [chon, setChon] = useState<ReadonlySet<string>>(new Set())
  const doiChon = (keys: readonly string[], on: boolean) =>
    setChon((s) => {
      const n = new Set(s)
      for (const k of keys)
        if (on) n.add(k)
        else n.delete(k)
      return n
    })
  const boChon = () => setChon(new Set())
  /**
   * Gán tên cụm cho mọi chi tiết đang tick (trống = về rời). Hàng mua bỏ qua (Q5).
   * `soCum` = số cụm / SP người gõ ở thanh "Cụm mới" — có thì dòng CỤM sinh ra mang số
   * đó và không viền "kiểm lại"; trống thì điền sẵn 1 như ô chọn.
   */
  const ganCum = (ten: string, soCum?: string) => {
    const t = ten.trim().replace(/\s+/g, ' ')
    let n = 0
    const nay = rows.map((r) => {
      if (!chon.has(r.key) || r.kind !== 'part' || laHangMua(r)) return r
      n++
      return { ...r, cluster: t }
    })
    const moi = vaoCum(nay, (r) => chon.has(r.key), soCum)
    setChon(new Set())
    if (!moi) setThongBao(t ? `Đã đưa ${n} dòng vào "${t}"` : `Đã đưa ${n} dòng về rời`)
    return n
  }
  /** Dựng dòng CỤM cho một cụm chưa có — số cụm / SP điền sẵn 1 (viền "kiểm lại"). */
  const taoDongCum = (c: CumThieu, soCum = '1'): Draft => {
    const coHan = !!c.group_code && routeForGroup(c.group_code).includes(cumBatDau)
    return {
      ...emptyDraft(c.production_order_line_id),
      kind: 'assembly',
      cluster: c.cluster,
      name: c.cluster,
      group_code: c.group_code ?? 'FRAME',
      unit: 'cụm',
      qty_per_unit: soCum,
      first_stage: coHan ? cumBatDau : null,
    }
  }
  /**
   * MỘT đường cho mọi lối đưa chi tiết vào / ra cụm (ô chọn, Gán cụm, dán — bản vẽ
   * 15/12/2026 Q2): cụm chưa có dòng CỤM thì tạo luôn, rồi đặt / gỡ mốc dừng trước công
   * đoạn cụm cho các dòng vừa đổi + mọi chi tiết của cụm vừa tạo. Trả số dòng CỤM tạo.
   * Mã đã ghi sổ theo cụm mặc nhiên vẫn được tạo — thanh chốt chặn Lưu và nói vì sao.
   */
  const vaoCum = (nay: Draft[], doi: (r: Draft) => boolean, soCum?: string) => {
    const go = soCum != null && (num(soCum) ?? 0) > 0
    const r = chenDongCum(nay, (c) => taoDongCum(c, go ? soCum : '1'))
    const cumKhoa = new Set(
      r.moi.map((m) => m.production_order_line_id + '|' + khoaCum(m.cluster)),
    )
    setRows(
      chotCuoiTrongCum(
        r.rows,
        (x) =>
          doi(x) || cumKhoa.has(x.production_order_line_id + '|' + khoaCum(x.cluster)),
        cumBatDau,
      ),
    )
    if (r.moi.length) {
      const ten = r.moi.map((m) => `"${m.cluster}"`).join(', ')
      if (go) setThongBao(`Đã tạo cụm ${ten} — ${soCum} cụm / SP`)
      else {
        setCumMoi((s) => new Set([...s, ...r.moi.map((m) => m.key)]))
        setThongBao(`Đã tạo cụm ${ten} — số cụm / SP điền sẵn 1, kiểm ô viền vàng`)
      }
    }
    setDirty(true)
    setLoi(null)
    return r.moi.length
  }
  /** Cụm có chi tiết gõ tên mà chưa có dòng CỤM — chỉ dòng lệnh đang bày. */
  const cumThieu = useMemo(() => cumThieuDong(rowsHien), [rowsHien])
  const thieuTheoLine = useMemo(() => {
    const m = new Map<string, CumThieu[]>()
    for (const c of cumThieu)
      m.set(c.production_order_line_id, [...(m.get(c.production_order_line_id) ?? []), c])
    return m
  }, [cumThieu])
  /** Q1: bấm mới tạo — dòng CỤM đứng đầu khối, số cụm / SP điền sẵn 1 (Q3). */
  const taoCum = (lineId?: string) => {
    const chi = new Set(lineId ? [lineId] : linesHien.map((l) => l.id))
    const r = chenDongCum(rows, taoDongCum, chi)
    if (!r.moi.length) return
    const cumKhoa = new Set(
      r.moi.map((m) => m.production_order_line_id + '|' + khoaCum(m.cluster)),
    )
    setRows(
      chotCuoiTrongCum(
        r.rows,
        (x) => cumKhoa.has(x.production_order_line_id + '|' + khoaCum(x.cluster)),
        cumBatDau,
      ),
    )
    setCumMoi((s) => new Set([...s, ...r.moi.map((m) => m.key)]))
    setDirty(true)
    setLoi(null)
    setThongBao(
      `Đã tạo ${r.moi.length} dòng cụm — số cụm / SP điền sẵn 1, kiểm ô viền vàng rồi Lưu`,
    )
  }
  // Dòng mới nằm cuối nhóm SP — có khi ngoài màn. Cuộn tới + đặt con trỏ vào
  // ô tên để người dùng thấy ngay dòng vừa thêm nằm đâu.
  const [moiKey, setMoiKey] = useState<string | null>(null)
  const addRow = (lineId: string) => {
    const dr = emptyDraft(lineId)
    setRows((rs) => [...rs, dr])
    setMoiKey(dr.key)
    setDirty(true)
  }
  useEffect(() => {
    if (!moiKey) return
    const el = document.getElementById(cellId(moiKey, 'name'))
    el?.scrollIntoView({ block: 'center' })
    el?.focus()
  }, [moiKey])
  const removeRow = (k: string) => {
    setRows((rs) => rs.filter((r) => r.key !== k))
    setDirty(true)
  }
  // ── XOÁ DÒNG phải hỏi lại + hoàn tác được (13/11/2026, chủ dự án: "xoá không
  // có cảnh báo"). Bấm "Xoá" lần một: dòng tô đỏ, nút thành "Xoá?"; bấm lần
  // hai mới bỏ. Bỏ xong vẫn chỉ là bản nháp — dải trên lưới cho Hoàn tác tới khi Lưu.
  const [xoaCho, setXoaCho] = useState<string | null>(null)
  const [boVua, setBoVua] = useState<{ row: Draft; index: number } | null>(null)
  useEffect(() => {
    if (!xoaCho) return
    const t = setTimeout(() => setXoaCho(null), 4000)
    return () => clearTimeout(t)
  }, [xoaCho])
  /**
   * Dòng ĐÃ CÓ SỐ bị bỏ khỏi bản nháp (03/12/2026): Lưu sẽ xoá kèm số đã ghi của nó
   * (sổ sản lượng, gia công, giao nhận) để thống kê không còn số của dòng không tồn tại.
   * Hoàn tác tới khi Lưu; tên + công đoạn đã có số để câu cảnh báo nói đúng.
   */
  const boCoSo = useMemo(() => {
    const con = new Set(rowsLuu.map((r) => r.id).filter((x): x is string => !!x))
    // Một dòng bày = dòng tương ứng ở nhiều đợt → gộp theo lớp, cộng số dòng sổ.
    const out = new Map<
      string,
      {
        id: string
        name: string
        kind: 'part' | 'assembly'
        stages: string[]
        soDong: number
      }
    >()
    for (const r of p.initialRows) {
      if (!r.id || !daDung.has(r.id) || con.has(r.id)) continue
      const lop = (gop ? lopCua(r, gop) : null) ?? r.id
      const x = out.get(lop) ?? {
        id: r.id,
        name: r.name || '(chưa tên)',
        kind: r.kind,
        stages: [],
        soDong: 0,
      }
      for (const st of p.usedStages[r.id] ?? []) {
        const nhan = p.stageCfg.find((c) => c.code === st)?.label ?? st
        if (!x.stages.includes(nhan)) x.stages.push(nhan)
      }
      x.soDong += p.usedCounts?.[r.id] ?? 0
      out.set(lop, x)
    }
    return [...out.values()]
  }, [rowsLuu, p.initialRows, daDung, gop, p.usedStages, p.usedCounts, p.stageCfg])
  const xinXoa = (k: string) => {
    if (xoaCho !== k) {
      setXoaCho(k)
      return
    }
    const index = rows.findIndex((r) => r.key === k)
    if (index >= 0) setBoVua({ row: rows[index], index })
    setXoaCho(null)
    removeRow(k)
  }
  const hoanTac = () => {
    if (!boVua) return
    setRows((rs) => [...rs.slice(0, boVua.index), boVua.row, ...rs.slice(boVua.index)])
    setBoVua(null)
    setDirty(true)
  }
  /** Dòng SP nhận "Thêm dòng" ở Action Pane: SP đang lọc, hoặc lệnh chỉ có một SP. */
  const lineThem = spLoc || (linesHien.length === 1 ? linesHien[0].id : null) || null
  /**
   * Lộ trình RIÊNG LỆNH cho MỘT dòng (cụm hoặc chi tiết rời). Cụm chỉ mang nửa
   * "cụm"; chi tiết trong cụm giữ nửa của nó — không kéo theo (kéo theo đã ghi
   * `[]` = xoá chi tiết khỏi sổ, dính 03/11). Chốt first/final theo danh sách.
   */
  const setStages = (k: string, st: string[] | null) => {
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== k) return r
        if (!st) return { ...r, stages: null }
        return {
          ...r,
          stages: st,
          ...(st.length ? { first_stage: st[0], final_stage: st[st.length - 1] } : {}),
        }
      }),
    )
    setDirty(true)
  }
  /**
   * Đổi lộ trình NHIỀU dòng một lượt — bấm ô trên dòng tóm tắt một nhóm chi tiết
   * rời (bản vẽ 15/11/2026 QR43i6tr…, Q2). `null` / rỗng = về mặc định nhóm.
   */
  const setStagesMany = (m: ReadonlyMap<string, string[] | null>) => {
    if (!m.size) return
    setRows((rs) =>
      rs.map((r) => {
        if (!m.has(r.key)) return r
        const st = m.get(r.key)
        if (!st || st.length === 0) return { ...r, stages: null }
        return { ...r, stages: st, first_stage: st[0], final_stage: st[st.length - 1] }
      }),
    )
    setDirty(true)
  }
  /**
   * Ghi nhiều dòng một lượt, đúng các trường truyền vào — lưới Lộ trình theo SP
   * (21/12/2026, lib/lo-trinh-sp.bamO) trả cả ba trường lộ trình cho từng dòng, kể cả
   * trả dòng về nguyên trạng lúc mở (stages null + mốc cũ) mà `setStagesMany` không làm.
   */
  const patchMany = (m: ReadonlyMap<string, Partial<Draft>>) => {
    if (!m.size) return
    setRows((rs) => rs.map((r) => (m.has(r.key) ? { ...r, ...m.get(r.key) } : r)))
    setDirty(true)
    setLoi(null)
  }
  /** Bỏ mọi thay đổi chưa lưu — dựng lại bảng từ bản đang có trên lệnh. */
  const boThayDoi = () => {
    setRows(dungBang())
    setDirty(false)
    setLoi(null)
    setBoVua(null)
    setCumMoi(new Set())
    setChon(new Set())
  }
  /**
   * Chi tiết CÙNG TÊN + NHÓM ở các đợt khác cùng mã hàng (Q4): GIGA BN0231HG-AL có
   * 5 đợt, mỗi đợt một SP trên màn Lộ trình — không có cặp này thì bật May 5 lần.
   * Trả [nguồn, đích] + số đợt nhận.
   */
  const capDotKhac = (keys: readonly string[]) => {
    const src = rows.filter((r) => keys.includes(r.key))
    const lineId = src[0]?.production_order_line_id
    const ma = p.orderLines.find((l) => l.id === lineId)?.product_code
    const khac = new Set(
      p.orderLines
        .filter((l) => l.id !== lineId && l.product_code === ma)
        .map((l) => l.id),
    )
    const theoKhoa = new Map(src.map((r) => [khoaChiTiet(r.name, r.group_code), r]))
    const cap: [Draft, Draft][] = []
    for (const r of rows) {
      if (r.kind !== 'part' || !khac.has(r.production_order_line_id)) continue
      const s = theoKhoa.get(khoaChiTiet(r.name, r.group_code))
      if (s) cap.push([s, r])
    }
    return { dot: new Set(cap.map(([, t]) => t.production_order_line_id)).size, cap }
  }
  const apChoDotCungMa = (keys: readonly string[]) => {
    const { dot, cap } = capDotKhac(keys)
    if (!cap.length) return 0
    const nguon = new Map(cap.map(([s, t]) => [t.key, s]))
    setRows((rs) =>
      rs.map((r) => {
        const s = nguon.get(r.key)
        return s
          ? {
              ...r,
              stages: s.stages,
              first_stage: s.first_stage,
              final_stage: s.final_stage,
            }
          : r
      }),
    )
    setDirty(true)
    return dot
  }
  // Cụm cùng tên ở các SP KHÁC của lệnh (bản vẽ 4, 04/11/2026): khai một lần,
  // áp cho cả nhóm — lệnh 5 SP nhôm cùng "Cụm khung" không phải đánh 5 lần.
  const tenCum = (r: Draft) =>
    (r.cluster || r.name).replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi')
  const anhEmCum = (k: string) => {
    const goc = rows.find((r) => r.key === k)
    if (!goc || goc.kind !== 'assembly') return []
    const ten = tenCum(goc)
    return rows.filter(
      (r) =>
        r.kind === 'assembly' &&
        r.key !== k &&
        r.production_order_line_id !== goc.production_order_line_id &&
        tenCum(r) === ten,
    )
  }
  const apChoCumCungTen = (k: string) => {
    const goc = rows.find((r) => r.key === k)
    if (!goc) return 0
    const ids = new Set(anhEmCum(k).map((r) => r.key))
    if (!ids.size) return 0
    setRows((rs) =>
      rs.map((r) =>
        ids.has(r.key)
          ? {
              ...r,
              stages: goc.stages,
              first_stage: goc.first_stage,
              final_stage: goc.final_stage,
            }
          : r,
      ),
    )
    setDirty(true)
    return ids.size
  }

  // ── Dòng đang bày + thứ tự phẳng cho bàn phím ───────────────────────────
  const lines = useMemo(
    () => linesHien.filter((l) => !spLoc || l.id === spLoc),
    [linesHien, spLoc],
  )
  const byLine = useMemo(() => {
    const m = new Map<string, Draft[]>()
    for (const r of rows)
      m.set(r.production_order_line_id, [...(m.get(r.production_order_line_id) ?? []), r])
    return m
  }, [rows])
  /** Cây cụm của từng mã đang bày — lưới vẽ theo đây, bàn phím / dán đi theo `order`. */
  const cayTheoLine = useMemo(() => {
    const m = new Map<string, CayDong>()
    for (const l of lines) m.set(l.id, cayDong(byLine.get(l.id) ?? []))
    return m
  }, [lines, byLine])
  const order = useMemo(
    () => lines.flatMap((l) => thuTuCay(cayTheoLine.get(l.id)!).map((r) => r.key)),
    [lines, cayTheoLine],
  )
  const rowIdx = useMemo(() => new Map(order.map((k, i) => [k, i])), [order])

  // ── Kiểm tại chỗ ────────────────────────────────────────────────────────
  const problems = useMemo(
    () =>
      rowsHien.flatMap((r, i) =>
        rowProblems(r).map((pb) => ({ ...pb, rowKey: r.key, line: i + 1, name: r.name })),
      ),
    [rowsHien],
  )
  const errCells = useMemo(
    () => new Set(problems.map((pb) => cellId(pb.rowKey, pb.key))),
    [problems],
  )
  /** Câu lỗi theo ô — tooltip nói đúng vì sao đỏ, không chỉ "Ô bắt buộc". */
  const errMsg = useMemo(
    () => new Map(problems.map((pb) => [cellId(pb.rowKey, pb.key), pb.msg])),
    [problems],
  )
  const first = problems[0] ?? null
  const nCum = rowsHien.filter((r) => r.kind === 'assembly').length
  const chuaDinhMuc = p.orderLines.filter((l) => !l.has_profile)
  // Tick "Khởi tạo hồ sơ SP" TỰ NÓ là một việc để lưu (08/12/2026): lệnh đã định hình
  // xong từ trước mà tick thì nút Lưu vẫn xám "Chưa đổi gì" — phải sửa bừa một ô mới
  // đẩy được bảng lên hồ sơ.
  const seedOn = seedProfile && !!p.canSeedProfile && chuaDinhMuc.length > 0

  /** Q6: dòng lệnh đã ghi sổ theo cụm mặc nhiên mà bản nháp thêm cụm thật mới. */
  const vuongMn = useMemo(
    () =>
      vuongCumMacNhien(
        p.initialRows.filter((r): r is InitialRow & { id: string } => !!r.id),
        rowsLuu,
        (id) => daDung.has(id),
      ),
    [p.initialRows, rowsLuu, daDung],
  )
  const maVuongMn = linesHien
    .filter(
      (l) =>
        vuongMn.includes(l.id) || (gom.get(l.id) ?? []).some((x) => vuongMn.includes(x)),
    )
    .map((l) => l.product_code)
  const luuWhy = !p.canEdit
    ? 'Bạn không có quyền định hình'
    : p.lsxClosed
      ? 'Lệnh đã kết thúc — bảng chỉ để tra cứu'
      : rowsLuu.length === 0
        ? 'chưa có dòng nào'
        : first
          ? `dòng ${first.line}${first.name ? ` (${first.name})` : ''} ${first.msg}`
          : maVuongMn.length
            ? `${maVuongMn.join(', ')} đã ghi sổ theo cụm mặc nhiên — không chia cụm được`
            : cumThieu.length
              ? `còn ${cumThieu.length} cụm chưa có dòng CỤM — bấm để tạo`
              : !dirty && !seedOn
                ? 'Chưa đổi gì'
                : null
  const goFirst = () => {
    if (!first) {
      if (cumThieu.length && !maVuongMn.length) taoCum()
      return
    }
    setTab('chi_tiet')
    // Lỗi nằm ở cột quy cách đang ẩn → bật cột lên rồi mới tìm được ô.
    const an = !more && EDIT_COLS.some((c) => c.key === first.key && c.spec)
    if (an) writeMore(true)
    const toi = () => {
      const el = document.getElementById(cellId(first.rowKey, first.key))
      el?.scrollIntoView({ block: 'center' })
      ;(el as HTMLElement | null)?.focus()
    }
    if (an) requestAnimationFrame(toi)
    else toi()
  }

  // ── Nạp / lưu ───────────────────────────────────────────────────────────
  const suggest = async (source: 'bom' | 'previous') => {
    if (ban) return
    setBusy(true)
    setLoi(null)
    try {
      const { lines: got } = await api<{ lines: InitialRow[] }>(
        `/api/dept/production/lsx/${p.lsx.id}/components/suggest?source=${source}`,
      )
      if (got.length === 0) {
        setLoi(
          source === 'bom'
            ? 'Không có gì để nạp — các SP của lệnh chưa có định mức trong hồ sơ'
            : 'Không có lệnh trước nào chứa các SP này',
        )
        return
      }
      // Gom theo mã: chỉ giữ dòng của đại diện — Lưu nhân ra các đợt.
      const nap = got.filter((r) => !diTheo.has(r.production_order_line_id))
      setRows(xepTheoCum(nap.map(toDraft)))
      setBoVua(null)
      setCumMoi(new Set())
      setChon(new Set())
      setDirty(true)
      setThongBao(
        `Đã nạp ${nap.length} dòng${source === 'bom' ? ' từ BOM kỹ thuật' : ' từ lệnh trước'} — bản nháp trên màn, soát rồi Lưu mới ghi vào lệnh`,
      )
    } catch (e) {
      setLoi(apiErrorText(e, 'Không nạp được'))
    } finally {
      setBusy(false)
    }
  }

  /** Trả kết quả máy chủ khi lưu được (lưới Lộ trình theo SP tự nói câu "đã lưu"), không thì null. */
  const save = async () => {
    if (ban || luuWhy) return null
    setBusy(true)
    setLoi(null)
    // Số chi tiết / CỤM của chi tiết trong cụm (dùng khi ghi sổ cụm trừ chi
    // tiết, entries.service) phải theo số cụm / SP vừa khai: 4 chân / SP mà cụm
    // chân ×2 thì 2 chân / cụm.
    const cumQty = new Map<string, number>()
    for (const r of rowsLuu) {
      const q = num(r.qty_per_unit)
      if (r.kind === 'assembly' && r.cluster.trim() && q && q > 0)
        cumQty.set(`${r.production_order_line_id}|${khoaCum(r.cluster)}`, q)
    }
    const soMoiCum = (r: Draft): number | null => {
      if (r.kind !== 'part' || !r.cluster.trim()) return r.qty_per_assembly
      const q = cumQty.get(`${r.production_order_line_id}|${khoaCum(r.cluster)}`)
      const perSp = num(r.qty_per_unit)
      return q && perSp ? Math.round((perSp / q) * 10000) / 10000 : r.qty_per_assembly
    }
    try {
      const res = await api<{
        seeded: { product_code: string; added: number }[]
        seed_skipped: { product_code: string; reason: string }[]
        routes_synced: { product_code: string; updated: number }[]
        routes_skipped: { product_code: string; reason: string }[]
        routes_missing: { product_code: string; cluster: string }[]
        qty_synced?: { product_code: string; updated: number }[]
        clusters_synced?: { product_code: string; created: number; assigned: number }[]
        clusters_undone?: { product_code: string; unassigned: number; removed: number }[]
      }>(`/api/dept/production/lsx/${p.lsx.id}/components`, {
        method: 'PUT',
        body: {
          seed_profile: seedProfile,
          sync_profile_routes: syncProfile,
          // Dòng đã có số bị bỏ khỏi bản nháp → xoá kèm số (đã cảnh báo trên màn).
          delete_numbers: boCoSo.length > 0,
          // Số cụm / SP thống kê đã GÕ (ô "chưa có" để trống thì không gửi) —
          // server ghi ngược hồ sơ SP để màn ghi hết báo "chưa có" (13/11/2026).
          cluster_qty: rowsLuu
            .filter(
              (r) =>
                r.kind === 'assembly' &&
                r.cluster.trim() &&
                (num(r.qty_per_unit) ?? 0) > 0,
            )
            .map((r) => ({
              production_order_line_id: r.production_order_line_id,
              cluster: r.cluster.trim(),
              qty: num(r.qty_per_unit)!,
            })),
          lines: rowsLuu.map((r) => ({
            // id dòng cũ: server cập nhật tại chỗ (đợt chép theo gom mang id đại diện → server bỏ).
            id: r.id ?? null,
            production_order_line_id: r.production_order_line_id,
            kind: r.kind,
            cluster: r.cluster.trim() || null,
            name: r.name.trim(),
            group_code: r.group_code || null,
            material_id: r.material_id,
            material_type: r.material_type,
            spec_thickness_mm: num(r.spec_thickness_mm),
            spec_width_mm: num(r.spec_width_mm),
            spec_length_mm: num(r.spec_length_mm),
            wall_thickness_mm: num(r.wall_thickness_mm),
            unit: r.unit.trim() || null,
            // Cụm "chưa có" để trống → lệnh tạm tính 1 (số Phải làm vẫn ra).
            qty_per_unit: num(r.qty_per_unit) ?? (r.kind === 'assembly' ? 1 : null),
            dm_kg: num(r.dm_kg),
            pcs_per_bar: r.pcs_per_bar,
            qty_per_assembly: soMoiCum(r),
            first_stage: r.first_stage,
            final_stage: r.final_stage,
            // Bản chụp lộ trình PHẢI đi kèm, không thì mỗi lần Lưu xoá sạch.
            stages: r.stages,
            note: r.note.trim() || null,
          })),
        },
      })
      const gio = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })
      const seeded = res.seeded.length
        ? ` · khởi tạo hồ sơ: ${res.seeded.map((x) => `${x.product_code} (+${x.added})`).join(', ')}`
        : ''
      const skipped = res.seed_skipped.length
        ? ` · không khởi tạo: ${res.seed_skipped.map((x) => `${x.product_code}: ${x.reason}`).join('; ')}`
        : ''
      const lyDoBoQua: Record<string, string> = {
        locked: 'hồ sơ đã khoá',
        not_found: 'không còn hồ sơ',
      }
      const synced = (res.routes_synced ?? []).length
        ? ` · hồ sơ SP nhận lộ trình: ${res.routes_synced.map((x) => `${x.product_code} (${x.updated} cụm)`).join(', ')}`
        : ''
      const syncSkipped = (res.routes_skipped ?? []).length
        ? ` · hồ sơ SP không cập nhật: ${res.routes_skipped.map((x) => `${x.product_code} (${lyDoBoQua[x.reason] ?? x.reason})`).join(', ')}`
        : ''
      const qtySynced = (res.qty_synced ?? []).length
        ? ` · hồ sơ SP nhận số cụm / SP: ${res.qty_synced!.map((x) => `${x.product_code} (${x.updated} cụm)`).join(', ')}`
        : ''
      const cumSynced = (res.clusters_synced ?? []).length
        ? ` · hồ sơ SP nhận cụm: ${res.clusters_synced!.map((x) => `${x.product_code} (${x.created} cụm mới, gán ${x.assigned} chi tiết)`).join(', ')}`
        : ''
      const cumUndone = (res.clusters_undone ?? []).length
        ? ` · hồ sơ SP gỡ theo: ${res.clusters_undone!.map((x) => `${x.product_code} (${[x.unassigned > 0 && `${x.unassigned} chi tiết về rời`, x.removed > 0 && `xoá ${x.removed} cụm`].filter(Boolean).join(', ')})`).join(', ')}`
        : ''
      const syncMissing = (res.routes_missing ?? []).length
        ? ` · chỉ ghi trên lệnh (hồ sơ SP chưa có cụm): ${res.routes_missing.map((x) => `${x.cluster} của ${x.product_code}`).join(', ')}`
        : ''
      setThongBao(
        `Đã lưu bảng định hình ${rowsLuu.length} dòng lúc ${gio}${seeded}${skipped}${cumSynced}${cumUndone}${synced}${qtySynced}${syncSkipped}${syncMissing}`,
      )
      setDirty(false)
      setBoVua(null)
      setCumMoi(new Set())
      // Đã khởi tạo xong thì bỏ tick — không thì nút Lưu sáng mãi dù không còn gì để ghi.
      setSeedProfile(false)
      startTaiLai(() => router.refresh())
      return res
    } catch (e) {
      setLoi(apiErrorText(e, 'Không lưu được bảng'))
      return null
    } finally {
      setBusy(false)
    }
  }

  // ── Bàn phím & dán (nếp Excel, như Ghi sản lượng) ───────────────────────
  const focusCell = (row: number, col: number) => {
    const el = document.querySelector<HTMLInputElement>(
      `[data-cell="${row}:${col}"]:not([disabled])`,
    )
    if (!el) return false
    el.focus()
    el.select?.()
    return true
  }
  const step = (row: number, col: number, dr: number, dc: number) => {
    for (let i = 1; i <= (dr !== 0 ? order.length : cols.length); i++) {
      if (focusCell(row + dr * i, col + dc * i)) return
    }
  }
  const onCellKey =
    (row: number, col: number) =>
    (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
      if (e.ctrlKey || e.metaKey) return
      const el = e.currentTarget
      const isInput = el instanceof HTMLInputElement
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault()
        step(row, col, e.key === 'Enter' && e.shiftKey ? -1 : 1, 0)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        step(row, col, -1, 0)
      } else if (e.key === 'ArrowLeft' && (!isInput || el.selectionStart === 0)) {
        e.preventDefault()
        step(row, col, 0, -1)
      } else if (
        e.key === 'ArrowRight' &&
        (!isInput || el.selectionEnd === el.value.length)
      ) {
        e.preventDefault()
        step(row, col, 0, 1)
      }
    }
  const groupByLabel = useMemo(
    () => new Map(p.groups.map((g) => [g.label.toLocaleLowerCase('vi'), g.code])),
    [p.groups],
  )
  const onCellPaste =
    (row: number, col: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
      const grid = parsePasteGrid(e.clipboardData.getData('text/plain'))
      if (grid.length === 0 || isSingleCell(grid)) return
      e.preventDefault()
      const { fills, dropped } = pasteFootprint(
        grid,
        { row, col },
        { rows: order.length, cols: cols.length },
      )
      // Dán trúng cột Cụm → cùng bước đặt mốc dừng như gõ tay (patch) — 15/12/2026,
      // lệnh 01 GIGA dán tên cụm thì chi tiết vẫn hiện lẻ ở Hàn cạnh dòng CỤM.
      const ci = cols.findIndex((c) => c.key === 'cluster')
      const danCum = ci >= col && grid.some((g) => g.length > ci - col)
      const dong = new Set(order.slice(row, row + grid.length))
      // Dựng từ bảng hiện tại (sự kiện dán chạy đồng bộ) — dán trúng cột Cụm còn phải
      // tạo dòng CỤM thiếu (vaoCum), việc đó cần biết trước bảng mới.
      let taoMoi = 0
      {
        const byKey = new Map(rows.map((r) => [r.key, { ...r }]))
        for (let r = 0; r < grid.length; r++) {
          const key = order[row + r]
          if (!key) continue
          const cur = byKey.get(key)!
          for (let c = 0; c < grid[r].length; c++) {
            const colDef = cols[col + c]
            if (!colDef) continue
            // Dòng CỤM đổi tên ở ô Tên (doiTenCum), không qua ô Cụm.
            if (colDef.key === 'cluster' && cur.kind === 'assembly') continue
            const raw = grid[r][c]
            if (colDef.kind === 'num') {
              // Cùng luật với gõ tay (lib/so-o-luoi); ô không đọc được GIỮ chữ để tô
              // đỏ — trước 15/11 nó thành ô trống không một lời báo.
              ;(cur as Record<string, unknown>)[colDef.key] = chuanHoaO(raw)
            } else if (colDef.kind === 'select') {
              const code = raw.trim().toUpperCase()
              ;(cur as Record<string, unknown>)[colDef.key] = p.groups.some(
                (g) => g.code === code,
              )
                ? code
                : (groupByLabel.get(raw.trim().toLocaleLowerCase('vi')) ?? cur.group_code)
            } else {
              ;(cur as Record<string, unknown>)[colDef.key] = raw
            }
          }
        }
        const nay = rows.map((r) => byKey.get(r.key)!)
        if (danCum) taoMoi = vaoCum(nay, (r) => dong.has(r.key))
        else setRows(nay)
      }
      setDirty(true)
      if (!taoMoi)
        setThongBao(
          `Đã dán ${fills} ô${dropped > 0 ? ` — ${dropped} ô rơi ngoài lưới nên bị bỏ` : ''}`,
        )
    }

  return {
    p,
    rows,
    rowsHien,
    rowsLuu,
    linesHien,
    dotCua,
    gomDuoc: gom.size > 0,
    tab,
    setTab,
    spLoc,
    setSpLoc,
    lines,
    byLine,
    cayTheoLine,
    rowIdx,
    cols,
    more,
    toggleMore,
    editable,
    seedProfile,
    setSeedProfile,
    seedOn,
    syncProfile,
    setSyncProfile,
    chuaDinhMuc,
    busy: ban,
    taiLai,
    dirty,
    loi,
    setLoi,
    thongBao,
    setThongBao,
    patch,
    doiTenCum,
    addRow,
    removeRow,
    xoaCho,
    xinXoa,
    coSo,
    soO,
    biNhap,
    boVua,
    boCoSo,
    hoanTac,
    lineThem,
    setStages,
    setStagesMany,
    patchMany,
    boThayDoi,
    capDotKhac,
    apChoDotCungMa,
    anhEmCum,
    apChoCumCungTen,
    errCells,
    errMsg,
    problems,
    first,
    nCum,
    luuWhy,
    goFirst,
    suggest,
    save,
    onCellKey,
    onCellPaste,
    cumMoi,
    chon,
    doiChon,
    boChon,
    ganCum,
    cumThieu,
    thieuTheoLine,
    taoCum,
    maVuongMn,
    coCumMoi: rowsHien.some((r) => r.kind === 'assembly' && !r.id),
  } as const
}

export type DinhHinhCtx = ReturnType<typeof useDinhHinh>
