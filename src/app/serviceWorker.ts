/**
 * 注册 Service Worker，为应用提供离线访问与静态资源缓存。
 *
 * 以下情况跳过注册：
 * - 浏览器不支持 Service Worker；
 * - 页面在 file:// 下打开：浏览器不允许在该协议注册，而项目支持双击 index.html 使用；
 * - 开发模式：SW 会缓存资源干扰热更新，dev server 下的产物也没有 contenthash。
 */
export const registerServiceWorker = () => {
  if (!('serviceWorker' in navigator)) {
    return
  }
  const { protocol } = window.location
  if (protocol !== 'https:' && protocol !== 'http:') {
    return
  }
  if (__DEV__) {
    return
  }

  // 等页面加载完成再注册，避免与首屏资源竞争带宽
  window.addEventListener('load', () => {
    // 用相对当前文档的 URL：站点可能部署在子路径（如 GitHub Pages 的 /chat-demo/）下，
    // 这样 sw.js 与 scope 都会落在子路径内，否则会 404 或注册越界。
    const swUrl = new URL('./sw.js', window.location.href)
    // scope 用 sw.js 所在目录，与文件位置保持一致
    const scope = new URL('./', swUrl).href
    navigator.serviceWorker.register(swUrl, { scope }).catch(() => {
      // 注册失败（如不支持、私密模式限制）不影响应用正常使用
    })
  })
}
