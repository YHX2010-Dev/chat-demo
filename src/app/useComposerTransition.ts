import { useLayoutEffect, useRef } from 'react'

/** 首页输入框的下标位置；用于记录"位移前"的位置 */
const HOME_SELECTOR = '[data-chat-input="home"]'
/** 会话输入框；用于取"位移后"的位置 */
const SESSION_SELECTOR = '[data-chat-input="session"]'

/** 与 theme.css 的 --ds-duration-layout 保持一致 */
const DURATION_MS = 420

const easing = () => {
  const value = getComputedStyle(document.body).getPropertyValue('--ds-ease-smooth').trim()
  return value || 'cubic-bezier(0.25, 0.1, 0.25, 1)'
}

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 首页输入框 → 会话输入框的位移过渡。
 *
 * 两者是不同组件里独立的 DOM 节点（首页居中、会话贴底），直接切换会"瞬移"。
 * 这里用 FLIP：切换前记录首页输入框的位置，切换后让会话输入框从旧位置
 * 平移到新位置，形成输入框一路下滑到底部的效果。
 */
export const useComposerTransition = (sessionId: string | null) => {
  const homeRectRef = useRef<DOMRect | null>(null)
  const previousIdRef = useRef(sessionId)

  // 停留在首页时持续刷新位置记录（窗口尺寸、侧栏开合都会影响它）
  useLayoutEffect(() => {
    if (sessionId === null) {
      const el = document.querySelector<HTMLElement>(HOME_SELECTOR)
      homeRectRef.current = el?.getBoundingClientRect() ?? null
    }
  })

  useLayoutEffect(() => {
    const wasHome = previousIdRef.current === null
    previousIdRef.current = sessionId

    if (!wasHome || sessionId === null || !homeRectRef.current) {
      return
    }

    const from = homeRectRef.current
    homeRectRef.current = null

    if (prefersReducedMotion()) {
      return
    }

    const el = document.querySelector<HTMLElement>(SESSION_SELECTOR)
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
