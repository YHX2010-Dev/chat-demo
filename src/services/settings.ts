import { create } from 'zustand'
import type { TtsVoice } from './api/speech.js'
import type { ChatModel } from './api/types.js'
import { normalizeLocation, type UserLocation } from './location.js'

export type Locale = 'zh-CN' | 'en-US'

/** 主题偏好；默认跟随系统 */
export type ThemePreference = 'light' | 'dark' | 'system'

/** 强调色方案；默认无彩色（纯黑白） */
export type AccentColor =
  | 'mono'
  | 'blue'
  | 'violet'
  | 'green'
  | 'teal'
  | 'cyan'
  | 'orange'
  | 'olive'
  | 'pink'

/** 本机设置，存 localStorage：API Key、语言、主题、强调色、毛玻璃、位置、朗读音色、深度思考与智能搜索开关、侧边栏收起状态 */
type Settings = {
  apiKey: string | null
  locale: Locale
  themePreference: ThemePreference
  accentColor: AccentColor
  location: UserLocation | null
  ttsVoice: TtsVoice
  thinking: boolean
  search: boolean
  /** 生成所用的模型；默认 flash（同时支持深度思考与图片输入） */
  model: ChatModel
  siderCollapsed: boolean
}

const KEYS = {
  apiKey: 'chat-demo:api-key',
  locale: 'chat-demo:locale',
  location: 'chat-demo:location',
  themePreference: 'chat-demo:theme-preference',
  accentColor: 'chat-demo:accent-color',
  ttsVoice: 'chat-demo:tts-voice',
  thinking: 'chat-demo:thinking',
  search: 'chat-demo:search',
  model: 'chat-demo:model',
  siderCollapsed: 'chat-demo:sider-collapsed',
} as const

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // 存储不可用时只在内存中生效
  }
}

/** 位置选择模式跟随浏览器语言，与应用内选择的界面语言无关。 */
export const isChineseBrowser = (): boolean =>
  (typeof navigator === 'undefined' ? 'zh' : navigator.language).toLowerCase().startsWith('zh')

const initialLocale = (): Locale => {
  const saved = read(KEYS.locale)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return isChineseBrowser() ? 'zh-CN' : 'en-US'
}

const initialLocation = (): UserLocation | null => {
  try {
    const location = normalizeLocation(JSON.parse(read(KEYS.location) ?? 'null'))
    if (!location) {
      return null
    }
    return isChineseBrowser()
      ? location.region === 'CN' && location.province
        ? location
        : null
      : { region: location.region }
  } catch {
    return null
  }
}

/** 未保存过时跟随系统 */
const initialThemePreference = (): ThemePreference => {
  const saved = read(KEYS.themePreference)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** 强调色可选值；用于持久化读回时的白名单校验 */
/** 按色相铺开的顺序，与设置里的色块顺序一致 */
export const ACCENT_COLORS: readonly AccentColor[] = [
  'mono',
  'orange',
  'olive',
  'green',
  'teal',
  'cyan',
  'blue',
  'violet',
  'pink',
] as const

const isAccentColor = (value: string | null): value is AccentColor =>
  value !== null && (ACCENT_COLORS as readonly string[]).includes(value)

/**
 * 旧版本支持过、现已移除的强调色。
 * 已保存的设置直接丢弃会让用户莫名其妙回到黑白，这里映射到最接近的保留色。
 */
const LEGACY_ACCENTS: Record<string, AccentColor> = { red: 'pink', amber: 'olive' }

/** 未保存过时使用黑白（无彩色强调） */
const initialAccentColor = (): AccentColor => {
  const saved = read(KEYS.accentColor)
  if (isAccentColor(saved)) {
    return saved
  }
  return (saved !== null && LEGACY_ACCENTS[saved]) || 'mono'
}

/** 未保存过时使用服务端默认音色 stella（海星） */
const initialTtsVoice = (): TtsVoice => (read(KEYS.ttsVoice) === 'tide' ? 'tide' : 'stella')

/** 未保存过时用 flash：它同时支持深度思考与图片输入 */
const initialModel = (): ChatModel => {
  const saved = read(KEYS.model)
  return saved === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash'
}

export const useSettings = create<Settings>(() => ({
  apiKey: read(KEYS.apiKey),
  locale: initialLocale(),
  location: initialLocation(),
  themePreference: initialThemePreference(),
  accentColor: initialAccentColor(),
  ttsVoice: initialTtsVoice(),
  thinking: read(KEYS.thinking) === 'true',
  search: read(KEYS.search) === 'true',
  model: initialModel(),
  siderCollapsed: read(KEYS.siderCollapsed) === 'true',
}))

export const setLocale = (locale: Locale) => {
  write(KEYS.locale, locale)
  useSettings.setState({ locale })
}

export const setLocation = (value: UserLocation | null) => {
  const location = normalizeLocation(value)
  write(KEYS.location, location ? JSON.stringify(location) : null)
  useSettings.setState({ location })
}

export const setThemePreference = (themePreference: ThemePreference) => {
  write(KEYS.themePreference, themePreference)
  useSettings.setState({ themePreference })
}

export const setAccentColor = (accentColor: AccentColor) => {
  write(KEYS.accentColor, accentColor)
  useSettings.setState({ accentColor })
}

export const setTtsVoice = (ttsVoice: TtsVoice) => {
  write(KEYS.ttsVoice, ttsVoice)
  useSettings.setState({ ttsVoice })
}

export const setApiKey = (apiKey: string | null) => {
  write(KEYS.apiKey, apiKey)
  useSettings.setState({ apiKey })
}

export const setThinking = (thinking: boolean) => {
  write(KEYS.thinking, String(thinking))
  useSettings.setState({ thinking })
}

export const setSearch = (search: boolean) => {
  write(KEYS.search, String(search))
  useSettings.setState({ search })
}

export const setModel = (model: ChatModel) => {
  write(KEYS.model, model)
  useSettings.setState({ model })
}

export const setSiderCollapsed = (siderCollapsed: boolean) => {
  write(KEYS.siderCollapsed, String(siderCollapsed))
  useSettings.setState({ siderCollapsed })
}
