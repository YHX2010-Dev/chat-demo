import { create } from 'zustand'

/**
 * 移动端侧边栏抽屉：顶栏菜单按钮打开，点遮罩、切换会话或开启新对话后关闭。
 *
 * `closing` 用于退场：先播放滑出动画，动画结束后再真正卸载，
 * 否则抽屉会瞬间消失，没有收起的过程。
 */
export const useMobileSider = create(() => ({ open: false, closing: false }))

/** 与 Sider.module.css 里抽屉的过渡时长（--ds-duration-drawer）保持一致 */
const CLOSE_MS = 330
let closeTimer = 0

export const openMobileSider = () => {
  window.clearTimeout(closeTimer)
  useMobileSider.setState({ open: true, closing: false })
}

export const closeMobileSider = () => {
  window.clearTimeout(closeTimer)
  useMobileSider.setState({ closing: true })
  closeTimer = window.setTimeout(() => {
    useMobileSider.setState({ open: false, closing: false })
  }, CLOSE_MS)
}
