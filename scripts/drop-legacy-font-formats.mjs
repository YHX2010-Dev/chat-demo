/**
 * 从 @font-face 的 src 列表中移除旧格式回退（woff、ttf、eot、svg）。
 *
 * 项目 target 是 chrome>=105 / edge>=105 / safari>=16 / firefox>=110，
 * 全部支持 woff2，因此 woff/ttf 这些回退永远不会被请求，却会随构建一起发布。
 * 以 @fontsource 为例，woff 回退占产物体积的 47%（12.69MB / 26.87MB）。
 *
 * 只处理同一声明里同时存在 woff2 的情况：若某条 src 只有 woff/ttf（没有 woff2），
 * 保持原样，避免删掉唯一的可用来源。
 */

/** 旧格式；按需删除，保留 woff2 */
const LEGACY_FORMATS = /\s*format\(\s*['"]?(woff|truetype|embedded-opentype|svg)['"]?\s*\)/i

const splitSources = (value) => {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    if (ch === '(') depth++
    else if (ch === ')') depth--
    else if (ch === ',' && depth === 0) {
      parts.push(value.slice(start, i))
      start = i + 1
    }
  }
  parts.push(value.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** 过滤单条 src 值，返回保留后的字符串；没有 woff2 时原样返回 */
export default function dropLegacyFontFormats(source) {
  if (!source.includes('src') || !source.includes('@font-face')) {
    return source
  }

  return source.replace(/(\bsrc\s*:\s*)([^;}]+)/gi, (match, prefix, value) => {
    const entries = splitSources(value)
    const hasWoff2 = entries.some((entry) => /format\(\s*['"]?woff2['"]?\s*\)/i.test(entry))
    if (!hasWoff2) {
      return match
    }
    const kept = entries.filter((entry) => !LEGACY_FORMATS.test(entry))
    return prefix + kept.join(', ')
  })
}
