import { describe, expect, it } from 'vitest'
import {
  biMatTrongDong,
  laNhanhBaoVe,
  lyDoTenFile,
  soatLenh,
  soatNhatKy,
} from './quy-tac-day.mjs'

// Mẫu bí mật ghép lúc chạy: viết liền thì chính hook sẽ chặn file test này.
const KHOA = 'sb_' + 'secret_' + 'a1B2c3D4e5F6g7'
const BAM = '$2b$' + '12$' + 'a'.repeat(53)

const diff = (file: string, them: string[], dau = 'new file mode 100644') =>
  [
    '@@COMMIT@@' + 'a'.repeat(40),
    '',
    `diff --git a/${file} b/${file}`,
    dau,
    '--- /dev/null',
    `+++ b/${file}`,
    `@@ -0,0 +1,${them.length} @@`,
    ...them.map((x) => '+' + x),
  ].join('\n')

describe('nhánh bảo vệ', () => {
  it('main, nen-tang, phong/* — không gồm nhánh việc', () => {
    expect(['refs/heads/main', 'nen-tang', 'phong/kho'].every(laNhanhBaoVe)).toBe(true)
    expect(
      ['feat/main', 'kho/chot-ky-1227', 'refs/heads/main-2'].some(laNhanhBaoVe),
    ).toBe(false)
  })
})

describe('tên file', () => {
  it.each([
    '.env',
    '.env.local',
    'a/.env.production',
    'x.pem',
    'supabase/backups/a.json',
  ])('chặn %s', (f) => expect(lyDoTenFile(f)).not.toBeNull())
  it.each(['backup-mx06.json', 'scripts/seed_users.sql', 'gia.xlsx', 'a/ncc.csv'])(
    'chặn %s',
    (f) => expect(lyDoTenFile(f)).not.toBeNull(),
  )
  it.each([
    '.env.local.example',
    'scripts/backup-product-parts.mjs',
    'docs/import-templates/1-vat-tu.csv',
    'docs/mau/MAU_BAO_GIA_SP_MOI.xlsx',
    'src/lib/xlsx.ts',
    'src/test/fixtures/a.csv',
  ])('cho qua %s', (f) => expect(lyDoTenFile(f)).toBeNull())
})

describe('nội dung', () => {
  it('nhận ra khoá và mật khẩu băm, bỏ qua chữ giữ chỗ', () => {
    expect(biMatTrongDong(`K=${KHOA}`)).toHaveLength(1)
    expect(biMatTrongDong(BAM)).toEqual(['mật khẩu dạng băm'])
    expect(biMatTrongDong('SUPABASE_SECRET_KEY=sb_secret_...')).toEqual([])
    expect(biMatTrongDong('SESSION_SECRET=')).toEqual([])
  })
  it('báo đúng file và dòng, không in giá trị', () => {
    const r = soatNhatKy(diff('src/a b.ts', ['x', `const k = '${KHOA}'`]))
    expect(r).toMatchObject([{ file: 'src/a b.ts', dong: 2 }])
    expect(JSON.stringify(r)).not.toContain(KHOA)
  })
  it('cho gỡ file nhạy cảm', () => {
    const f = 'scripts/seed_users.sql'
    const log = [
      '@@COMMIT@@ab',
      `diff --git a/${f} b/${f}`,
      'deleted file mode 100644',
      '--- a/x',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-' + BAM,
    ].join('\n')
    expect(soatNhatKy(log)).toEqual([])
  })
  it('file nhị phân vẫn bị xét tên', () => {
    const log = [
      '@@COMMIT@@ab',
      'diff --git a/gia.xlsx b/gia.xlsx',
      'new file mode 100644',
      'Binary files differ',
    ].join('\n')
    expect(soatNhatKy(log)).toHaveLength(1)
  })
  it('file chữ UTF-16 / dính NUL mà git coi là nhị phân vẫn bị đọc', () => {
    const log = [
      '@@COMMIT@@ab',
      'diff --git a/a.txt b/a.txt',
      'Binary files a/a.txt and b/a.txt differ',
    ].join('\n')
    const chu = 'dòng một\nK=' + KHOA
    const le = Buffer.from('\ufeff' + chu, 'utf16le')
    const be = Buffer.from(le).swap16()
    for (const b of [le, le.subarray(2), be, Buffer.from('\0' + chu)])
      expect(soatNhatKy(log, () => b)).toMatchObject([{ file: 'a.txt', dong: 2 }])
    expect(soatNhatKy(log, () => Buffer.from('\0sạch'))).toEqual([])
    expect(soatNhatKy(log.replaceAll('a.txt', 'a.png'))).toEqual([])
  })
  it('mật khẩu viết thẳng: chặn ở mã, bỏ qua ở test và nhãn', () => {
    const d = 'pass' + "word: 'Abc@12345'"
    expect(soatNhatKy(diff('scripts/a.mjs', [d]))).toHaveLength(1)
    expect(soatNhatKy(diff('src/a.test.ts', [d]))).toEqual([])
    expect(soatNhatKy(diff('src/a.ts', ["password: 'Mật khẩu 8 ký tự'"]))).toEqual([])
  })
  it('khoá nằm trong lời commit', () => {
    expect(soatNhatKy(['@@COMMIT@@ab', 'fix: đổi ' + KHOA, ''].join('\n'))).toHaveLength(
      1,
    )
  })
  it('commit gộp: xét dòng người gộp tự thêm', () => {
    const log = [
      '@@COMMIT@@ab',
      'diff --cc a.ts',
      'index 1,2..3',
      '--- a/a.ts',
      '+++ b/a.ts',
      '@@@ -1,1 -1,1 +1,2 @@@',
      '++' + KHOA,
      ' +x',
    ].join('\n')
    expect(soatNhatKy(log)).toMatchObject([{ file: 'a.ts', dong: 1 }])
  })
  it('danh sách số điện thoại: 8 số khác nhau mới chặn, test thì bỏ qua', () => {
    const so = (n: number) => Array.from({ length: n }, (_, i) => `p: '090512345${i}'`)
    expect(soatNhatKy(diff('scripts/ncc.mjs', so(8)))).toHaveLength(1)
    expect(soatNhatKy(diff('scripts/ncc.mjs', so(7)))).toEqual([])
    expect(
      soatNhatKy(
        diff(
          'a.md',
          so(8).map((x) => x.replace('0905', '+84 905 ')),
        ),
      ),
    ).toHaveLength(1)
    expect(soatNhatKy(diff('src/a.test.ts', so(9)))).toEqual([])
  })
  it('số điện thoại rải qua nhiều commit vẫn cộng dồn theo file', () => {
    const so = (tu: number) => Array.from({ length: 4 }, (_, i) => `090512345${tu + i}`)
    const hai = [diff('scripts/ncc.mjs', so(0)), diff('scripts/ncc.mjs', so(4))]
    expect(soatNhatKy(hai.join('\n'))).toMatchObject([{ lyDo: '8 số điện thoại' }])
    expect(soatNhatKy(diff('a.ts', Array(9).fill('0905123450')))).toEqual([])
  })
  it('gỡ dòng có khoá khỏi file còn dùng thì đẩy được', () => {
    const log = [
      '@@COMMIT@@ab',
      'diff --git a/src/a.ts b/src/a.ts',
      '--- a/src/a.ts',
      '+++ b/src/a.ts',
      '@@ -2 +1,0 @@',
      '-' + KHOA,
    ].join('\n')
    expect(soatNhatKy(log)).toEqual([])
  })
})

describe('lệnh shell', () => {
  it.each([
    'git push --force',
    'git push -f',
    'git push -uf origin main',
    'git push -f origin HEAD',
    'git push -f origin $NHANH',
    'git push origin +feat/x:main',
    '& "C:\\Program Files\\Git\\cmd\\git.exe" push --no-verify',
    'git push --no-verify 2>&1 | tail -2',
    'git -C . push --force-with-lease origin main',
    'cd x && git push origin +HEAD:main',
    'git push --no-verify',
    'git -c core.hooksPath=/dev/null push',
    'git config core.hooksPath /tmp',
    'git push origin :main',
    'git push origin --delete phong/kho',
    'bash -lc "git push --force"',
    '& "C:\\Git\\git.exe" push --force',
    'rm -rf .git/hooks/pre-push',
    'rm -rf .git/hooks',
    'Remove-Item -Recurse .git\\hooks',
    'echo x > .git/hooks/pre-push',
    'Set-Content .git/hooks/pre-push ""',
    'git push -4f origin main',
    'bash <<EOF\ngit push --force\nEOF',
    'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/x git push',
    'git push \\\n  --force',
  ])('chặn: %s', (l) => expect(soatLenh(l).loi).not.toEqual([]))
  it.each([
    'git push -u origin feat/x',
    'git push origin HEAD:main',
    'git push origin --delete feat/x',
    'git commit -m "cấm git push --force"',
    "git commit -F - <<'EOF'\ngit push --force\nEOF",
    "git commit -m @'\ngit push --force\n'@",
    'git config --get core.hooksPath',
    'grep -rn "push --force" docs',
    'ls .git/hooks 2>/dev/null',
    'cat .git/hooks/pre-push',
    'rm -f a.txt; ls .git/hooks',
    'git fetch -f; git push',
    'git push --force-with-lease origin feat/x',
    'git push -f origin HEAD:kho/chot-ky-1227 2>&1',
    'git config core.hooksPath 2>/dev/null || echo none',
    'git config core.hooksPath 2>&1',
    '# không được git push --force\ngit status',
    'git mv scripts/git-hooks/pre-push.mjs scripts/git-hooks/a.mjs',
  ])('cho qua: %s', (l) => expect(soatLenh(l).loi).toEqual([]))
  it('biết lệnh nào có đẩy', () => {
    expect(soatLenh('git push').day).toBe(true)
    expect(soatLenh('git stash push -m x').day).toBe(false)
  })
})
