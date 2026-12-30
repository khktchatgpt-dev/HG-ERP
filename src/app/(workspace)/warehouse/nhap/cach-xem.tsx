import { URL_MON_CHO } from '@/lib/kho-mon-cho'
import { TabNgang } from '../_erp/khung'

/**
 * Hai cách xem Nhận hàng (30/12/2026): biết số đơn thì xem theo đơn; hàng về không
 * có số đơn, chỉ biết tên hàng + NCC thì xem theo mặt hàng. Mỗi cách một URL.
 */
export function CachXem({ dang }: { dang: 'don' | 'mon' }) {
  return (
    <TabNgang
      label="Cách xem"
      tabs={[
        { key: 'don', label: 'Theo đơn', href: '/warehouse/nhap', on: dang === 'don' },
        { key: 'mon', label: 'Theo mặt hàng', href: URL_MON_CHO, on: dang === 'mon' },
      ]}
    />
  )
}
