import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { buildTonBtpExcel } from './ton-btp-excel'
import type { TonDong } from '@/lib/ton-btp'

const dong = (o: Partial<TonDong>): TonDong => ({
  key: `${o.lsx_id}|${o.stage}|${o.ct}`,
  ct: 'x',
  lsx_id: 'L1',
  lsx_code: '02/26-27 - ROSCO',
  customer_name: 'ROSCO',
  stage: 'phoi',
  product_code: 'SP1',
  cum: 'Cụm chân',
  name: 'Chân bàn',
  spec: null,
  unit: 'cái',
  kind: 'part',
  done: 10,
  kha_dung: 10,
  cho_giao: 10,
  dang_giao: 0,
  dang_sua: 0,
  ton: 10,
  ...o,
})

const p = {
  ton: [
    dong({ ct: 'a', cho_giao: 100, ton: 100 }),
    dong({ ct: 'b', stage: 'han', unit: 'cụm', cho_giao: 7, ton: 9, dang_giao: 2 }),
    dong({
      ct: 'c',
      lsx_id: 'L2',
      lsx_code: '06/26-27 - MX',
      customer_name: 'MX',
      product_code: 'SP9',
      cho_giao: 5,
      ton: 5,
    }),
  ],
  lsx: [
    {
      id: 'L1',
      code: '02/26-27 - ROSCO',
      customer_name: 'ROSCO',
      ship_date: '2027-03-17',
      closed: false,
    },
    {
      id: 'L2',
      code: '06/26-27 - MX',
      customer_name: 'MX',
      ship_date: '2026-11-29',
      closed: false,
    },
  ],
  stages: [
    { code: 'phoi', label: 'Phôi' },
    { code: 'han', label: 'Hàn' },
  ],
  sp: [
    {
      lsx_id: 'L1',
      product_code: 'SP1',
      name: 'IBIZA Bàn vuông',
      customer_code: null,
      qty: 2040,
      unit: 'bộ',
    },
  ],
  today: '2026-12-10',
}

const doc = async (buf: Buffer) => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  return (r: number) => (ws.getRow(r).values as unknown[]).slice(1)
}

describe('buildTonBtpExcel', () => {
  it('tầng 1: lệnh xếp theo hạn (trễ trước), cột = công đoạn còn số, chân cột cộng dọc', async () => {
    const { buf, ten } = await buildTonBtpExcel(p, null, 'cho_giao')
    expect(ten).toBe('ton-btp_2026-12-10.xlsx')
    const row = await doc(buf)
    expect(row(3)).toEqual([
      'Lệnh',
      'Khách',
      'Hạn xuất',
      '',
      'Mã SP còn hàng',
      'Phôi (cái)',
      'Hàn (cụm)',
    ])
    expect(row(4)).toEqual(['06/26-27', 'MX', '29/11/2026', 'trễ 11 ngày', 1, 5])
    expect(row(5)).toEqual(['02/26-27', 'ROSCO', '17/03/2027', 'còn 97 ngày', 1, 100, 7])
    expect(row(6)).toEqual(['2 lệnh', '', '', '', 2, 105, 7])
  })
  it('tầng 2 + Tồn: mã SP của một lệnh kèm tên + SL đơn, số Tồn gồm đang giao đi', async () => {
    const { buf } = await buildTonBtpExcel(p, 'L1', 'ton')
    const row = await doc(buf)
    expect(row(3)).toEqual([
      'Mã SP',
      'Tên sản phẩm',
      'Mã khách',
      'SL đơn',
      'Phôi (cái)',
      'Hàn (cụm)',
    ])
    expect(row(4)).toEqual(['SP1', 'IBIZA Bàn vuông', '', 2040, 100, 9])
  })
})
