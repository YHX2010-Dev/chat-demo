/**
 * 记录当前打开的移动端弹层，统一驱动「背景后退」这个状态。
 *
 * 为什么不用单个布尔：
 * 从抽屉里打开设置时，抽屉正在收起、设置面板同时出现。
 * 如果两个弹层各自增删 body 上的标记，中间会有一帧既没有标记、
 * 背景先弹回原大小再缩回去，看起来就是闪一下。
 * 用集合记录，只有最后一个弹层关闭时才真正撤销标记。
 */

const layers = new Set<string>()
let frame = 0

const sync = () => {
  window.cancelAnimationFrame(frame)
  const active = layers.size > 0
  const applied = document.body.hasAttribute('data-ds-occluded')
  if (active === applied) {
    return
  }
  if (!active) {
    document.body.removeAttribute('data-ds-occluded')
    return
  }
  /*
   * 延后一帧再上标记：让"未遮挡"的一帧先绘制出来，
   * 浏览器才有过渡起点，否则会在同一帧内直接跳到缩小后的终态。
   */
  frame = window.requestAnimationFrame(() => {
    document.body.setAttribute('data-ds-occluded', '')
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
