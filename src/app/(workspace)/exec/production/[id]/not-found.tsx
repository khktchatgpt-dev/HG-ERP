import { Btn, Empty } from '@/components/kit'
import { ExecKitFrame } from '../../_shell/KitFrame'

export default function KhongThayLenh() {
  return (
    <ExecKitFrame screen>
      <Empty
        headline="Không tìm thấy lệnh sản xuất này"
        reason="Lệnh có thể đã bị xoá, hoặc đường dẫn bị chép thiếu."
        next={
          <Btn icon="lenh" primary href="/exec/production">
            Về danh sách lệnh
          </Btn>
        }
      />
    </ExecKitFrame>
  )
}
