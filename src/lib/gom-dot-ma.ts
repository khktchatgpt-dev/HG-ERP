/**
 * MỖI MÃ HÀNG MỘT BẢNG CHI TIẾT ở màn Bảng chi tiết (bản vẽ 15/11/2026
 * https://claude.ai/artifact/SNZSog1EeA4TTyU8V4wggp, Q2). Thuần, có test.
 *
 * Một mã hàng ở nhiều đợt = nhiều dòng lệnh, mỗi dòng một bộ production_component.
 * Trước 10/12/2026 chỉ gom khi các đợt GIỐNG HỆT nhau; lệch một dòng là màn tách lại
 * mỗi đợt một bảng và Lưu chỉ ghi vào đợt đang sửa. Lệnh 02 ROSCO: thống kê dọn bảng
 * ghế Sofa (9 đợt) ở đợt đầu, 8 đợt kia còn nguyên — Ghi sản lượng (gom mọi đợt theo
 * tên) vẫn bày dòng dư, và "Xoá + số" chỉ xoá số của một đợt.
 *
 * Nay LUÔN gom (chủ dự án 10/12: "bảng chi tiết là dùng chung cho 1 dòng sản phẩm"):
 * các đợt của một mã bày MỘT bảng = HỢP các dòng theo (loại, cụm, tên). Lưu áp cho mọi
 * đợt: dòng đang có ở đợt nào thì cập nhật tại chỗ (giữ id → giữ số), đợt thiếu thì
 * thêm. Hai dòng bày trùng (loại, cụm, tên) mà nằm ở các đợt KHÁC nhau là một dòng —
 * Lưu nhập làm một (đổi tên dòng cũ cho trùng dòng mới là gộp, số đi theo). Dòng NHẬN
 * (giữ số liệu: CT/SP, kg, nhóm…) là dòng KHÔNG bị đổi tên — người dùng sửa dòng A cho
 * trùng dòng B tức là nói "A chính là B"; cả hai cùng đổi thì dòng đứng trên nhận.
 */

/** Một dòng chi tiết, đủ để nhận ra "cùng một dòng" giữa các đợt của một mã. */
export type DongDot = {
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
  /**
   * Khoá LỚP của dòng bày — id một dòng thành viên (dòng tương ứng ở một đợt). Tìm
   * các thành viên qua `BangGop.lopCuaId` → `thanhVien`. Dòng mới thêm = trống.
   */
  lop?: string | null
}

const chuan = (s: string | null | undefined) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

/**
 * Khoá "cùng một dòng" trong một mã: loại + cụm + tên. Chuẩn hoá Y HỆT máy chủ lúc
 * ghép bảng (lib/ghep-bang-chi-tiet) — hai nơi lệch nhau là dòng gộp ở màn lại bị máy
 * chủ coi là hai.
 */
export const khoaDong = (r: {
  kind?: string
  cluster?: string | null
  name: string
}): string => [r.kind ?? 'part', chuan(r.cluster), chuan(r.name)].join('|')

export type BangGop<R> = {
  /** Đại diện (dòng lệnh đầu của mã) → các đợt đi theo. MỌI mã có ≥ 2 dòng lệnh. */
  gom: Map<string, string[]>
  /**
   * Dòng BÀY. Mã nhiều đợt: hợp các dòng của mọi đợt, đặt trên dòng lệnh đại diện,
   * số liệu lấy theo đợt ĐẦU có dòng đó. Mã một đợt: nguyên như cũ.
   */
  rows: R[]
  /** lớp → (dòng lệnh → id dòng chi tiết đang có ở đợt đó). */
  thanhVien: Map<string, Map<string, string>>
  /** id dòng chi tiết → lớp của nó. */
  lopCuaId: Map<string, string>
  /** lớp → khoá (`khoaDong`) lúc tải bảng — để biết dòng bày nào vừa bị đổi cụm / tên. */
  khoaGoc: Map<string, string>
}

/**
 * Dựng bảng bày từ bảng đang có trên lệnh. Hai dòng của hai đợt là MỘT khi cùng khoá
 * (`khoaDong`) và cùng thứ tự lặp trong đợt (đợt có hai dòng trùng tên → hai lớp).
 * Dòng chỉ có ở đợt sau được chèn ngay sau dòng đứng trước nó trong đợt đó.
 */
export function gopBangTheoMa<R extends DongDot>(
  lines: readonly { id: string; product_code: string }[],
  rows: readonly R[],
): BangGop<R> {
  const cuaDong = new Map<string, R[]>()
  for (const r of rows)
    cuaDong.set(r.production_order_line_id, [
      ...(cuaDong.get(r.production_order_line_id) ?? []),
      r,
    ])
  const byMa = new Map<string, string[]>()
  for (const l of lines)
    byMa.set(l.product_code, [...(byMa.get(l.product_code) ?? []), l.id])

  const gom = new Map<string, string[]>()
  const thanhVien = new Map<string, Map<string, string>>()
  const lopCuaId = new Map<string, string>()
  const khoaGoc = new Map<string, string>()
  const out: R[] = []
  const daXet = new Set<string>()
  for (const l of lines) {
    if (daXet.has(l.id)) continue
    const ids = byMa.get(l.product_code) ?? [l.id]
    if (ids.length < 2) {
      out.push(...(cuaDong.get(l.id) ?? []))
      continue
    }
    for (const id of ids) daXet.add(id)
    const [daiDien, ...theo] = ids
    gom.set(daiDien, theo)

    type O = { row: R; co: Map<string, string> }
    const thuTu: O[] = []
    const theoKhoa = new Map<string, O>()
    for (const dot of ids) {
      const dem = new Map<string, number>()
      let truoc = -1
      for (const r of cuaDong.get(dot) ?? []) {
        const k = khoaDong(r)
        const n = dem.get(k) ?? 0
        dem.set(k, n + 1)
        let o = theoKhoa.get(`${k}#${n}`)
        if (o) truoc = thuTu.indexOf(o)
        else {
          o = { row: r, co: new Map() }
          theoKhoa.set(`${k}#${n}`, o)
          truoc += 1
          thuTu.splice(truoc, 0, o)
        }
        if (r.id) o.co.set(dot, r.id)
      }
    }
    for (const o of thuTu) {
      const lop = [...o.co.values()][0] ?? null
      if (lop) {
        thanhVien.set(lop, o.co)
        khoaGoc.set(lop, khoaDong(o.row))
        for (const id of o.co.values()) lopCuaId.set(id, lop)
      }
      out.push({
        ...o.row,
        production_order_line_id: daiDien,
        id: o.co.get(daiDien) ?? null,
        lop,
      })
    }
  }
  return { gom, rows: out, thanhVien, lopCuaId, khoaGoc }
}

/** Lớp HIỆN TẠI của một dòng bày (bảng vừa tải lại thì khoá lớp cũ vẫn dò ra lớp mới). */
export function lopCua(
  r: { id?: string | null; lop?: string | null },
  gop: Pick<BangGop<unknown>, 'lopCuaId'>,
): string | null {
  return gop.lopCuaId.get(r.lop ?? r.id ?? '') ?? null
}

export type KetQuaMo<R> = {
  /** Bộ dòng ĐEM LƯU — dòng bày nhân ra mọi đợt của mã, mỗi dòng mang id của đợt đó. */
  rows: R[]
  /**
   * [dòng bị nhập, dòng nhận]: trùng (loại, cụm, tên) mà ở các đợt khác nhau. Dòng nhận
   * là dòng không bị đổi cụm / tên (cả hai cùng đổi: dòng đứng trên).
   */
  nhap: [R, R][]
}

/**
 * Bộ dòng đem lưu từ bảng đang bày.
 *  - Mã nhiều đợt: mỗi dòng bày ra một dòng cho TỪNG đợt — đợt đã có dòng đó thì mang
 *    id của nó (máy chủ cập nhật tại chỗ, số gắn vào dòng không mất), đợt chưa có thì
 *    id trống (thêm mới).
 *  - `rieng(id)`: phần đợt GIỮ RIÊNG trên dòng đang có — thứ màn này không cho sửa
 *    (lộ trình khai ở màn Lộ trình) thì không lấy của đợt đầu đè lên.
 *  - `giuNguyen(đại diện)`: mã KHÔNG ai sửa → gửi lại nguyên bộ dòng gốc của các đợt
 *    (sửa mã A không tự đưa các đợt đang lệch của mã B về một bảng).
 */
export function moTheoDot<R extends DongDot>(
  rows: readonly R[],
  gop: Pick<BangGop<R>, 'gom' | 'thanhVien' | 'lopCuaId'> &
    Partial<Pick<BangGop<R>, 'khoaGoc'>>,
  opt: {
    rieng?: (id: string) => Partial<R> | undefined
    giuNguyen?: (daiDien: string) => readonly R[] | null
  } = {},
): KetQuaMo<R> {
  const theo = new Set([...gop.gom.values()].flat())
  const out: R[] = []
  const nhap: [R, R][] = []
  const cuaDong = new Map<string, R[]>()
  for (const r of rows) {
    const d = r.production_order_line_id
    if (theo.has(d)) continue
    if (gop.gom.has(d)) cuaDong.set(d, [...(cuaDong.get(d) ?? []), r])
    else out.push(r)
  }
  const roi = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>) =>
    a.size > 0 && b.size > 0 && ![...b.keys()].some((k) => a.has(k))

  for (const [daiDien, cacDot] of gop.gom) {
    const goc = opt.giuNguyen?.(daiDien)
    if (goc) {
      out.push(...goc)
      continue
    }
    type O = {
      row: R
      khoa: string
      lops: Set<string>
      co: Map<string, string>
      /** Dòng đang giữ ô này vừa bị đổi cụm / tên (so với lúc tải bảng). */
      doi: boolean
    }
    const o: O[] = []
    for (const r of cuaDong.get(daiDien) ?? []) {
      const lop = lopCua(r, gop)
      const co = (lop && gop.thanhVien.get(lop)) || new Map<string, string>()
      const khoa = khoaDong(r)
      const goc = lop ? gop.khoaGoc?.get(lop) : undefined
      const doi = goc != null && goc !== khoa
      // Dòng mới thêm (chưa có ở đợt nào) không bao giờ bị nhập — gõ trùng tên là cố ý.
      const nhan = lop
        ? o.find((x) => x.khoa === khoa && (x.lops.has(lop) || roi(x.co, co)))
        : undefined
      if (nhan) {
        nhan.lops.add(lop!)
        for (const [dot, id] of co) if (!nhan.co.has(dot)) nhan.co.set(dot, id)
        if (nhan.doi && !doi) {
          // Dòng đứng trên là dòng vừa đổi tên cho trùng dòng này → dòng này mới là
          // dòng nhận: số liệu của nó ở lại, dòng kia nhập vào.
          const cu = nhan.row
          for (const cap of nhap) if (cap[1] === cu) cap[1] = r
          nhap.push([cu, r])
          nhan.row = r
          nhan.doi = false
        } else nhap.push([r, nhan.row])
        continue
      }
      o.push({ row: r, khoa, lops: new Set(lop ? [lop] : []), co: new Map(co), doi })
    }
    for (const dot of [daiDien, ...cacDot])
      for (const x of o) {
        const id = x.co.get(dot) ?? null
        out.push({
          ...x.row,
          production_order_line_id: dot,
          id,
          ...(id ? opt.rieng?.(id) : undefined),
        })
      }
  }
  return { rows: out, nhap }
}

/**
 * Nhận lại bảng từ máy chủ (sau Lưu) mà GIỮ khoá React của dòng đang bày — ô đang gõ
 * không bị dựng lại. Dòng mới nhận `key` của dòng cũ cùng lớp; dòng cũ chưa có lớp
 * (vừa thêm, nay đã vào lệnh) khớp theo (dòng lệnh, loại, cụm, tên).
 */
export function giuKhoa<R extends DongDot & { key: string }>(
  cu: readonly R[],
  moi: readonly R[],
  gop: Pick<BangGop<unknown>, 'lopCuaId'>,
): R[] {
  const theoLop = new Map<string, string[]>()
  const theoTen = new Map<string, string[]>()
  const them = (m: Map<string, string[]>, k: string, key: string) =>
    m.set(k, [...(m.get(k) ?? []), key])
  for (const r of cu) {
    const lop = lopCua(r, gop) ?? r.id
    if (lop) them(theoLop, lop, r.key)
    else them(theoTen, `${r.production_order_line_id}|${khoaDong(r)}`, r.key)
  }
  return moi.map((r) => {
    const key =
      theoLop.get(lopCua(r, gop) ?? r.id ?? '')?.shift() ??
      theoTen.get(`${r.production_order_line_id}|${khoaDong(r)}`)?.shift()
    return key ? { ...r, key } : r
  })
}
