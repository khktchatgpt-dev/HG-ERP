/**
 * LUẬT CHẶN ĐẨY NHẦM — hàm thuần, không gọi git, có test (`quy-tac-day.test.ts`).
 *
 * Hai nơi dùng chung:
 *  - `pre-push.mjs` (hook của git, cài vào .git/hooks): chặn thật, cho mọi người, mọi worktree.
 *  - `.claude/hooks/chan-day-code.mjs`: không cho Claude lách lớp trên (`--no-verify`…).
 *
 * KHÔNG in giá trị bị bắt ra màn hình: nhật ký cũng là chỗ rò rỉ.
 * Không nhận ra được: giá, tên người / nhà cung cấp viết rời, mật khẩu nằm trong câu văn — phần đó vẫn phải người soát.
 */

/** Nhánh không bao giờ được đẩy đè hay xoá trên GitHub. */
export function laNhanhBaoVe(ref) {
  const ten = ref.replace(/^refs\/heads\//, '')
  return ten === 'main' || ten === 'nen-tang' || ten.startsWith('phong/')
}

const CHO_BANG_TINH = /^(docs\/(mau|import-templates)|src\/test\/fixtures)\//

/** Lý do chặn theo TÊN file; `null` là được. */
export function lyDoTenFile(path) {
  const p = path.replace(/\\/g, '/').toLowerCase()
  const ten = p.split('/').pop()
  if (/^\.env(\..+)?$/.test(ten) && !/\.example$/.test(ten)) return 'file biến môi trường'
  if (/\.(pem|key|p12|pfx)$/.test(ten)) return 'file khoá'
  if (/(^|\/)backups?\//.test(p) || p.startsWith('exports/'))
    return 'thư mục sao lưu / xuất dữ liệu'
  if (/^backup.*\.(json|csv|sql)$/.test(ten)) return 'file sao lưu'
  if (/^seed_users\./.test(ten)) return 'danh sách tài khoản'
  if (
    /\.(xlsx?|xlsm|xlsb|ods|csv|tsv|dump|bak|zip|rar|7z)$/.test(ten) &&
    !CHO_BANG_TINH.test(p)
  )
    return 'file dữ liệu'
  return null
}

const MAT_KHAU = 'mật khẩu viết thẳng'
const MAU = [
  ['khoá bí mật Supabase', /sb_secret_[A-Za-z0-9_-]{12,}/],
  ['token Supabase', /sbp_[a-f0-9]{30,}/],
  ['khoá Anthropic', /sk-ant-[A-Za-z0-9_-]{16,}/],
  ['khoá Google', /AIza[A-Za-z0-9_-]{30,}/],
  ['khoá AWS', /AKIA[0-9A-Z]{16}/],
  ['token GitHub', /(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['khoá riêng', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  [
    'token đăng nhập (JWT)',
    /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  ],
  ['mật khẩu dạng băm', /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/],
  ['chuỗi nối database có mật khẩu', /postgres(ql)?:\/\/[^\s:/@]+:[^\s@<[{$]{6,}@/],
  [
    MAT_KHAU,
    /(password|passwd|mat_?khau)['"]?\s*[:=]\s*(['"])(?=[^'"]*\d)(?=[^'"]*[A-Za-z])[^'"\s]{8,}\2/i,
  ],
  ['SESSION_SECRET', /SESSION_SECRET\s*=\s*['"]?[A-Za-z0-9+/_-]{32,}/],
]

/** Tên loại bí mật có trong một dòng. */
export function biMatTrongDong(dong) {
  return MAU.filter(([, re]) => re.test(dong)).map(([ten]) => ten)
}

/** Từ ngần này số điện thoại khác nhau trong một file thì coi là danh sách người thật. */
export const NGUONG_SDT = 8
// Không bắt số bàn và số rụng số 0 đầu (Excel): 9 chữ số trần trùng quá nhiều thứ khác.
const SDT = /(?<![\w.+-])(?:\+?84[ .-]?|0)[35789]\d(?:[ .)-]{0,2}\d){7}(?![\w-])/g
const LA_TEST = /\.test\.[jt]sx?$/
const BO_QUA_SDT = /(\.test\.[jt]sx?$|^package-lock\.json$|\.svg$|^src\/test\/)/

/**
 * Đọc kết quả `git log -p -U0 --cc --no-renames`, trả các chỗ bị chặn:
 * `{ commit, file, dong, lyDo }`. Chỉ xét dòng THÊM và file không bị xoá — gỡ dữ liệu
 * nhạy cảm khỏi kho thì phải đẩy được.
 *
 * File chữ mà git coi là nhị phân (PowerShell ghi UTF-16, hay có ký tự NUL) không hiện nội
 * dung trong nhật ký: đọc trọn file qua `docFile(commit, file)` → Buffer.
 */
export function soatNhatKy(log, docFile) {
  const loi = []
  const sdt = new Map()
  let commit = ''
  let file = ''
  let xoa = false
  let trongDoan = false
  let cot = 1
  let soDong = 0
  const soatDong = (chu, so) => {
    for (const lyDo of biMatTrongDong(chu)) {
      if (lyDo === MAT_KHAU && (LA_TEST.test(file) || file.endsWith('.md'))) continue
      loi.push({ commit, file, dong: so, lyDo })
    }
    if (BO_QUA_SDT.test(file)) return
    for (const m of chu.match(SDT) ?? []) {
      if (!sdt.has(file)) sdt.set(file, { commit, so: new Set() })
      sdt.get(file).so.add(m.replace(/\D/g, '').replace(/^84/, '0'))
    }
  }
  const chotTen = () => {
    if (!file || xoa) return
    const lyDo = lyDoTenFile(file)
    if (lyDo) loi.push({ commit, file, dong: 0, lyDo })
  }
  for (const d of log.split('\n')) {
    const c = /^@@COMMIT@@([0-9a-f]+)$/.exec(d)
    const moi = d.startsWith('diff --git ') || d.startsWith('diff --cc ')
    if (c || moi) {
      chotTen()
      file = ''
      xoa = false
      trongDoan = false
      if (c) commit = c[1]
      else file = tenTuDauDiff(d)
      continue
    }
    if (!file) {
      for (const lyDo of biMatTrongDong(d))
        loi.push({ commit, file: 'lời commit', dong: 0, lyDo })
      continue
    }
    if (!trongDoan && d.startsWith('deleted file mode')) xoa = true
    if (
      !trongDoan &&
      d.startsWith('Binary files ') &&
      !xoa &&
      !NHI_PHAN_THAT.test(file)
    ) {
      if (!docFile) loi.push({ commit, file, dong: 0, lyDo: 'không đọc được nội dung' })
      else
        giaiMa(docFile(commit, file))
          .split('\n')
          .forEach((x, i) => soatDong(x, i + 1))
      continue
    }
    const h = /^(@@+) .*\+(\d+)(?:,\d+)? @@/.exec(d)
    if (h) {
      trongDoan = true
      cot = h[1].length - 1
      soDong = Number(h[2])
      continue
    }
    if (!trongDoan) continue
    const dau = d.slice(0, cot)
    if (dau.includes('-') || d.startsWith('\\')) continue
    if (dau.includes('+')) soatDong(d.slice(cot), soDong)
    soDong++
  }
  chotTen()
  for (const [f, v] of sdt) {
    if (v.so.size >= NGUONG_SDT)
      loi.push({ commit: v.commit, file: f, dong: 0, lyDo: `${v.so.size} số điện thoại` })
  }
  return loi
}

const NHI_PHAN_THAT =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|pdf|woff2?|ttf|otf|eot|mp[34]|webm|xlsx?|docx?|pptx?)$/i

/** Buffer → chữ, nhận UTF-16 (có hoặc không có BOM) lẫn UTF-8 dính NUL. */
export function giaiMa(b) {
  let nulLe = 0
  let nulChan = 0
  const n = Math.min(b.length, 2000)
  for (let i = 0; i < n; i++)
    if (b[i] === 0) {
      if (i % 2) nulLe++
      else nulChan++
    }
  if ((b[0] === 0xff && b[1] === 0xfe) || nulLe > n / 6) return b.toString('utf16le')
  if ((b[0] === 0xfe && b[1] === 0xff) || nulChan > n / 6)
    return Buffer.from(b.subarray(0, b.length & ~1))
      .swap16()
      .toString('utf16le')
  return b.toString('utf8').replace(/\0/g, '')
}

/** `diff --git a/X b/X` (không đổi tên nên hai vế bằng nhau) hoặc `diff --cc X`. */
function tenTuDauDiff(d) {
  if (d.startsWith('diff --cc ')) return d.slice(10).replace(/^"|"$/g, '')
  const r = d.slice(11).replace(/"/g, '')
  return r.slice(2, 2 + (r.length - 5) / 2)
}

const LENH_GO =
  /(^|\s)(rm|del|erase|unlink|mv|move|remove-item|ri|rename-item|chmod|tee|set-content|out-file|clear-content|new-item)\s/i
const HOOK_DA_CAI = /\.git[\\/]+hooks\b|[\s\\/]hooks[\\/]+(pre-push|hg-day)/i

/**
 * Lệnh shell có đẩy đè / tắt hook không. Trả `{ day, loi }`: `day` = có `git push`.
 * Đây là lớp chống NHẦM, không chống người cố tình; `pre-push` mới là chốt cuối.
 */
export function soatLenh(lenh) {
  const loi = new Set()
  let day = false
  // Nối dòng, bỏ thân heredoc / here-string: lời commit nhắc "push --force" không phải lệnh.
  const s = lenh
    .replace(/\r/g, '')
    .replace(/(\\|`)\n/g, ' ')
    .replace(/@(['"])\n[\s\S]*?\n\1@/g, ' CHU ')
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\n|$|\))/g, ' $3')
  for (const m of s.matchAll(
    /\b(?:bash|sh|pwsh|powershell|cmd)(?:\.exe)?\b[^\n;|&'"]*?(?:-l?c|-command|\/c)\s+(["'])([\s\S]*?)\1/gi,
  )) {
    const con = soatLenh(m[2])
    day ||= con.day
    con.loi.forEach((x) => loi.add(x))
  }
  // Heredoc đưa thẳng vào shell thì thân của nó LÀ lệnh.
  for (const m of lenh.matchAll(
    /\b(?:bash|sh)\s+(?:-\S+\s+)*<<-?\s*(['"]?)(\w+)\1[^\n]*\n([\s\S]*?)\n\s*\2/g,
  ))
    soatLenh(m[3]).loi.forEach((x) => loi.add(x))
  if (/GIT_CONFIG_KEY_\d+\W+core\.hookspath/i.test(s)) loi.add('đổi core.hooksPath')
  if (/>\s*['"]?[^\s'"|;&]*\.git[\\/]+hooks[\\/]/i.test(s)) loi.add('gỡ hook chặn đẩy')
  // Chuỗi có khoảng trắng là lời văn hoặc đường dẫn: thay bằng một từ. Rồi bỏ chú thích và
  // phần chuyển hướng (`2>/dev/null`, `2>&1`) để không đếm nhầm thành tham số.
  const g = s
    .replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => {
      const v = a ?? b ?? ''
      if (/[\\/]git(\.exe)?$/i.test(v)) return 'git'
      return /\s/.test(v) ? 'CHU' : v
    })
    .replace(/(^|\s)#[^\n]*/g, '$1')
    .replace(/(^|\s)[\d*&]?>>?\s*(&\d|[^\s;|&)]+)/g, '$1')
  for (const doan of g.split(/\|\||&&|[;|&\n(){}]/)) {
    if (LENH_GO.test(doan) && HOOK_DA_CAI.test(doan)) loi.add('gỡ hook chặn đẩy')
    const t = doan.trim().split(/\s+/)
    const i = t.findIndex((x) => /(^|[\\/])git(\.exe)?$/i.test(x))
    if (i < 0) continue
    let k = i + 1
    while (k < t.length && t[k].startsWith('-')) {
      if (/^core\.hookspath/i.test(t[k + 1] ?? '') && t[k] === '-c')
        loi.add('đổi core.hooksPath')
      k += /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(t[k]) ? 2 : 1
    }
    const con = t.slice(k + 1)
    if (t[k] === 'config' && con.some((x) => /^core\.hookspath$/i.test(x))) {
      const chiDoc = con.some((x) =>
        /^(--get|--get-all|get|--unset|--unset-all|unset)$/.test(x),
      )
      if (!chiDoc && con.filter((x) => !x.startsWith('-')).length > 1)
        loi.add('đổi core.hooksPath')
    }
    if (t[k] !== 'push') continue
    day = true
    // Nhánh việc thì được đẩy đè; không ghi rõ đích thì coi như có thể trúng nhánh bảo vệ.
    const ref = con.filter((x) => !x.startsWith('-')).slice(1)
    const dich = ref.map((x) => x.replace(/^\+/, '').split(':').pop())
    const chamBaoVe =
      !dich.length ||
      dich.some((x) => laNhanhBaoVe(x) || x === 'HEAD' || x === 'CHU' || /[$*]/.test(x))
    for (const x of con) {
      if (x.startsWith('--no-v')) loi.add('tắt kiểm tra trước khi đẩy (--no-verify)')
      if (/^--(mir|prune)/.test(x))
        loi.add('đẩy kiểu xoá nhánh trên GitHub (--mirror / --prune)')
      const de =
        (/^--forc/.test(x) && x !== '--force-if-includes') ||
        /^-[a-z0-9]*f[a-z0-9]*$/i.test(x) ||
        /^\+./.test(x)
      if (de && chamBaoVe)
        loi.add('đẩy đè lên nhánh bảo vệ, hoặc không ghi rõ nhánh đích')
    }
    const xoa = con.some((x) => x === '-d' || x.startsWith('--del'))
    for (const x of con) {
      const dich = x.startsWith(':') ? x.slice(1) : xoa ? x : null
      if (dich && laNhanhBaoVe(dich)) loi.add(`xoá nhánh ${dich} trên GitHub`)
    }
  }
  return { day, loi: [...loi] }
}
