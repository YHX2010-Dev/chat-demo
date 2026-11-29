/**
 * 记录当前打开的移动端弹层，统一驱动「背景后退」这个状态。
 *
 * 为什么要分两种而不是一个布尔：
 * - 抽屉是应用内部的一层，它滑出时只有身后的主区域该后退，
 *   抽屉本身要保持原尺寸覆盖上去；
 * - 设置面板挂在应用之外，它出现时整个应用（含还没收起的抽屉）
 *   应该作为一个整体缩小后退。
 * 两者缩放的 DOM 不一样，所以要把"哪一层在最上面"记下来。
 *
 * 为什么要用集合而不是各弹层自己增删标记：
 * 从抽屉里打开设置时两层会短暂共存，各自增删会让标记中途消失一帧，
 * 背景先弹回原大小再缩回去，看起来就是闪一下。
 */

const layers = new Set<string>()
let frame = 0

const current = () => {
  // 设置面板盖在抽屉之上，同时存在时以它为准
  if (layers.has('sheet')) {
    return 'sheet'
  }
  return layers.has('sider') ? 'sider' : null
}

const sync = () => {
  window.cancelAnimationFrame(frame)
  const next = current()
  const applied = document.body.getAttribute('data-ds-occluded')
  if (next === applied) {
    return
  }
  if (next === null) {
    document.body.removeAttribute('data-ds-occluded')
    return
  }
  if (applied !== null) {
    // 已经处于遮挡状态，直接换标记即可，不需要重新起步
    document.body.setAttribute('data-ds-occluded', next)
    return
  }
  /*
   * 首次进入遮挡时延后一帧再上标记：让"未遮挡"的一帧先绘制出来，
   * 浏览器才有过渡起点，否则会在同一帧内直接跳到缩小后的终态。
   */
  frame = window.requestAnimationFrame(() => {
    document.body.setAttribute('data-ds-occluded', next)
  })
}

export const addOverlayLayer = (name: string) => {
  layers.add(name)
  sync()
}

export const removeOverlayLayer = (name: string) => {
  layers.delete(name)
  sync()
}
