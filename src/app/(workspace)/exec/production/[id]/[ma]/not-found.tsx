import { Btn, Empty } from '@/components/kit'
import { ExecKitFrame } from '../../../_shell/KitFrame'

export default function KhongThayMa() {
  return (
    <ExecKitFrame screen>
      <Empty
        headline="Lệnh này không có mã sản phẩm đó"
        reason="Mã có thể đã được đổi hoặc gỡ khỏi lệnh, hoặc đường dẫn bị chép thiếu."
        next={
          <Btn icon="lenh" primary href="/exec/production">
            Về danh sách lệnh
          </Btn>
        }
      />
    </ExecKitFrame>
  )
}
