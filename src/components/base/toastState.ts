import { create } from 'zustand'
import type { LinkedMessage } from '../../i18n/index.js'

/** 轻提示：同一时间只显示一条，新的替换旧的，到时自动消失；文案在渲染时按当前语言翻译 */
type ToastState = { id: number; message: LinkedMessage | string | null; leaving: boolean }

export const useToast = create<ToastState>(() => ({ id: 0, message: null, leaving: false }))

const DURATION = 3000
/** 带链接时多留一些时间，方便点击 */
const LINK_DURATION = 5000
/** 退场动画时长，需与 Toast.module.css 的 leave 动画一致 */
const LEAVE_MS = 180
let timer = 0
let leaveTimer = 0

export const showToast = (message: LinkedMessage | string) => {
  window.clearTimeout(timer)
  window.clearTimeout(leaveTimer)
  // 新提示直接顶替旧的，并立即取消可能正在进行的退场
  useToast.setState((state) => ({ id: state.id + 1, message, leaving: false }))
  const duration = typeof message !== 'string' && message.link ? LINK_DURATION : DURATION
  timer = window.setTimeout(() => {
    // 先进入退场状态，动画结束后再移除，避免提示"啪"地消失
    useToast.setState({ leaving: true })
    leaveTimer = window.setTimeout(() => useToast.setState({ message: null, leaving: false }), LEAVE_MS)
  }, duration)
}
