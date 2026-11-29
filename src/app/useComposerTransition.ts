import { useLayoutEffect, useRef } from 'react'

/** 首页输入框的下标位置；用于记录"位移前"的位置 */
const HOME_SELECTOR = '[data-chat-input="home"]'
/** 会话输入框；用于取"位移后"的位置 */
const SESSION_SELECTOR = '[data-chat-input="session"]'

/** 与 theme.css 的 --ds-duration-layout 保持一致 */
const DURATION_MS = 420

/** 位移用的曲线：起步快、收尾长，大跨度的位移用 sheet 曲线落位最自然 */
const easing = () => {
  const value = getComputedStyle(document.body).getPropertyValue('--ds-ease-sheet').trim()
  return value || 'cubic-bezier(0.32, 0.72, 0, 1)'
}

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 首页输入框 ↔ 会话输入框的位移过渡（双向）。
 *
 * 两者是不同组件里独立的 DOM 节点（首页居中、会话贴底），直接切换会"瞬移"。
 * 这里用 FLIP：切换前记录当前输入框的位置，切换后让新的输入框从旧位置
 * 平移到新位置——开始对话时一路滑到底部，新建对话时再弹回中间。
 */
export const useComposerTransition = (sessionId: string | null) => {
  /** 两个输入框最近一次的位置，切换后用来做位移起点 */
  const homeRectRef = useRef<DOMRect | null>(null)
  const sessionRectRef = useRef<DOMRect | null>(null)
  const previousIdRef = useRef(sessionId)

  // 停留在某一侧时持续刷新该侧的位置记录（窗口尺寸、侧栏开合都会影响它）
  useLayoutEffect(() => {
    if (sessionId === null) {
      homeRectRef.current =
        document.querySelector<HTMLElement>(HOME_SELECTOR)?.getBoundingClientRect() ?? null
    } else {
      sessionRectRef.current =
        document.querySelector<HTMLElement>(SESSION_SELECTOR)?.getBoundingClientRect() ?? null
    }
  })

  useLayoutEffect(() => {
    const previous = previousIdRef.current
    previousIdRef.current = sessionId

    // 同一侧内的变化（如切换会话）不涉及位移过渡
    if ((previous === null) === (sessionId === null)) {
      return
    }

    const goingToSession = sessionId !== null
    const from = goingToSession ? homeRectRef.current : sessionRectRef.current
    const selector = goingToSession ? SESSION_SELECTOR : HOME_SELECTOR

    // 用掉即清空，避免下次误用旧位置
    if (goingToSession) {
      homeRectRef.current = null
    } else {
      sessionRectRef.current = null
    }

    if (!from || prefersReducedMotion()) {
      return
    }

    const el = document.querySelector<HTMLElement>(selector)
    if (!el) {
      return
    }

    const to = el.getBoundingClientRect()
    // 只处理垂直位移；两者宽度由各自容器决定，不做缩放以免文字变形
    const deltaY = from.top - to.top
    if (Math.abs(deltaY) < 8) {
      return
    }

    el.animate(
      [{ transform: `translateY(${deltaY}px)` }, { transform: 'translateY(0)' }],
      { duration: DURATION_MS, easing: easing(), fill: 'backwards' }
    )
  }, [sessionId])
}
