import { useSyncExternalStore } from 'react'
import { useSettings, type ThemePreference } from '../services/settings.js'

export type Theme = 'light' | 'dark'

/** 与 theme.css 的 --ds-duration-panel 保持一致，过渡结束后移除 change-theme */
const THEME_TRANSITION_MS = 320

const query = window.matchMedia('(prefers-color-scheme: dark)')

const subscribeOsTheme = (listener: () => void) => {
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

const getOsTheme = (): Theme => (query.matches ? 'dark' : 'light')

const resolveTheme = (preference: ThemePreference, osTheme: Theme): Theme =>
  preference === 'system' ? osTheme : preference

/** 当前实际生效的深浅色：手动选择优先，「跟随系统」时取系统设置 */
export const useTheme = (): Theme => {
  const preference = useSettings((state) => state.themePreference)
  const osTheme = useSyncExternalStore(subscribeOsTheme, getOsTheme)
  return resolveTheme(preference, osTheme)
}

const syncPageBackground = () => {
  const backgroundColor = getComputedStyle(document.body).backgroundColor
  document.documentElement.style.backgroundColor = backgroundColor
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', backgroundColor)
}

/**
 * 在一次颜色过渡窗口内执行变更。
 *
 * `change-theme` 期间 global.css 会对颜色类属性统一施加过渡，
 * 深浅色切换与强调色切换共用这套机制，切换才不会瞬间跳变。
 */
let transitionTimer = 0
const withColorTransition = (apply: () => void) => {
  const body = document.body
  window.clearTimeout(transitionTimer)
  body.classList.add('change-theme')
  apply()
  transitionTimer = window.setTimeout(() => {
    body.classList.remove('change-theme')
  }, THEME_TRANSITION_MS)
}

/** 同步页面主题、根画布背景和支持 theme-color 的浏览器栏。 */
const applyTheme = (theme: Theme) => {
  const body = document.body
  withColorTransition(() => {
    body.classList.toggle('dark', theme === 'dark')
    body.classList.toggle('light', theme === 'light')
    if (theme === 'dark') {
      body.setAttribute('data-ds-dark-theme', 'dark')
    } else {
      body.removeAttribute('data-ds-dark-theme')
    }
    document.documentElement.style.colorScheme = theme
  })
  // 首次背景色同步在样式表加载完成后执行，适配 WebKit 的 defer 脚本执行顺序。
  if (document.readyState === 'complete') {
    syncPageBackground()
  }
}

let appliedTheme: Theme | null = null

const syncTheme = () => {
  const theme = resolveTheme(useSettings.getState().themePreference, getOsTheme())
  if (theme !== appliedTheme) {
    appliedTheme = theme
    applyTheme(theme)
  }
}

/**
 * 把强调色方案写到 body 的 data 属性上，由 theme.css 的对应选择器切换整套色阶。
 *
 * 强调色会同时改变背景、按钮、边框等大批颜色，直接切换过于生硬，
 * 所以同样包在一次颜色过渡里。首屏那次由 `animate` 控制为瞬时，
 * 避免页面加载时出现一段从默认配色渐变过去的动画。
 */
let appliedAccent: string | null = null

const syncAccent = (options?: { animate?: boolean }) => {
  const accent = useSettings.getState().accentColor
  if (accent === appliedAccent) {
    return
  }
  const animate = options?.animate ?? appliedAccent !== null
  appliedAccent = accent
  const apply = () => {
    if (accent === 'mono') {
      document.body.removeAttribute('data-ds-accent')
    } else {
      document.body.setAttribute('data-ds-accent', accent)
    }
  }
  if (animate) {
    withColorTransition(apply)
  } else {
    apply()
  }
}

/**
 * 把毛玻璃开关写到 body 的 data 属性上。
 * 关闭时由 CSS 回退成实色背景 + 去掉背景模糊，保证低性能设备上的可读性。
 */
const syncGlass = () => {
  const enabled = useSettings.getState().frostedGlass
  if (enabled) {
    document.body.removeAttribute('data-ds-glass')
  } else {
    document.body.setAttribute('data-ds-glass', 'off')
  }
}

/** 首屏渲染前同步应用一次，之后随主题设置、强调色与系统深浅色变化更新 */
export const setupTheme = () => {
  syncTheme()
  // 首屏应用强调色时不做过渡，直接落到目标配色
  syncAccent({ animate: false })
  syncGlass()
  if (document.readyState !== 'complete') {
    window.addEventListener('load', syncPageBackground, { once: true })
  }
  query.addEventListener('change', syncTheme)
  useSettings.subscribe(() => {
    syncTheme()
    syncAccent()
    syncGlass()
  })
}
