/*
 * Service Worker：应用外壳预缓存 + 静态资源运行时缓存。
 *
 * 缓存策略
 * ---------
 * 1. 导航请求（HTML）：网络优先。确保用户总能拿到最新版本；离线时才回退到缓存的外壳。
 * 2. 带 contenthash 的资源（/static/ 下的 js、css、字体、图片）：缓存优先。
 *    这些文件名随内容变化，同一 URL 的内容永不改变，因此可以长期缓存。
 * 3. 其他同源请求：网络优先，失败回退缓存。
 * 4. 跨域请求（API、外部资源）：完全不拦截，交给浏览器直接处理。
 *
 * file:// 兼容
 * ------------
 * 浏览器不支持在 file:// 下注册 Service Worker。页面侧会先判断协议再注册，
 * 本文件仅在 http(s) 下生效，双击 index.html 的使用方式不受影响。
 */

const VERSION = '__SW_VERSION__'
/** 预缓存的应用外壳：入口 HTML 与构建产物清单在构建时注入 */
const PRECACHE_MANIFEST = __PRECACHE_MANIFEST__
const PRECACHE = `chat-demo-precache-${VERSION}`
const RUNTIME = `chat-demo-runtime-${VERSION}`

/** 预缓存的单个资源失败不应导致整次安装失败，逐个落在缓存里 */
const precache = async () => {
  const cache = await caches.open(PRECACHE)
  /*
   * 版本号由构建产物的内容派生，只要产物不变，新 SW 与旧 SW 逐字节相同，
   * 浏览器不会触发安装——因此这里只处理"产物确实变了"的情况。
   *
   * 文件名带 contenthash 的资源，同一个 URL 的内容永远相同，
   * 可以直接从上一版缓存搬过来，不必重新下载（主包有 400KB+）。
   * 不带 hash 的 index.html、manifest、图标则必须重新取。
   */
  const isHashed = (url) => /\.[0-9a-f]{8,}\.(js|css)$/.test(url)
  const previousCaches = (await caches.keys()).filter((key) => key !== PRECACHE)

  /** 在旧版本缓存里找同名文件，命中就搬进当前缓存 */
  const reuse = async (url) => {
    if (!isHashed(url)) {
      return false
    }
    for (const key of previousCaches) {
      const oldCache = await caches.open(key)
      const hit = await oldCache.match(url)
      if (hit) {
        await cache.put(url, hit)
        return true
      }
    }
    return false
  }

  await Promise.all(
    PRECACHE_MANIFEST.map(async (url) => {
      if (await reuse(url)) {
        return
      }
      try {
        // 用 cache: 'reload' 绕过 HTTP 缓存，确保拿到的是本次构建的真实文件
        const response = await fetch(new Request(url, { cache: 'reload' }))
        if (response.ok) {
          await cache.put(url, response)
        }
      } catch {
        // 单个资源失败时继续，使用时再按需回填
      }
    })
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precache().then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 清理旧版本缓存
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key !== PRECACHE && key !== RUNTIME)
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })()
  )
})

/** 判断是否为构建产物：这些 URL 带 contenthash，内容永不变化 */
const isImmutableAsset = (url) => url.pathname.includes('/static/')

/** 缓存优先：命中即返回，未命中则请求并写入缓存 */
const cacheFirst = async (request) => {
  const cached = await caches.match(request)
  if (cached) {
    return cached
  }
  const response = await fetch(request)
  if (response.ok && response.type === 'basic') {
    const cache = await caches.open(RUNTIME)
    // 克隆响应后再写入缓存，原始响应继续返回给页面
    await cache.put(request, response.clone())
  }
  return response
}

/** 网络优先：优先拿最新内容，失败时才回退缓存 */
const networkFirst = async (request, cacheName) => {
  try {
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(cacheName)
      await cache.put(request, response.clone())
    }
    return response
  } catch (error) {
    const cached = await caches.match(request)
    if (cached) {
      return cached
    }
    throw error
  }
}

/** 导航失败时的外壳兜底：优先精确匹配，再退回预缓存中的 index.html */
const fallbackToShell = async (request) => {
  const exact = await caches.match(request)
  if (exact) {
    return exact
  }
  // 访问根路径 `/` 时请求 URL 与缓存的 `./index.html` 不一致，需要显式兜底
  const shell = await caches.match('./index.html')
  if (shell) {
    return shell
  }
  return Response.error()
}

/** 导航专用：网络优先，失败时回退到应用外壳，保证离线仍可打开 */
const navigationHandler = async (request) => {
  try {
    const response = await fetch(request)
    // 只缓存成功的 HTML 文档，避免把错误页写进缓存
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(PRECACHE)
      await cache.put(request, response.clone())
    }
    return response
  } catch {
    return fallbackToShell(request)
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event

  // 只处理 GET；跨域请求（API 调用等）不拦截
  if (request.method !== 'GET') {
    return
  }
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    return
  }

  // 页面导航：网络优先，离线回退外壳
  if (request.mode === 'navigate') {
    event.respondWith(navigationHandler(request))
    return
  }

  // 构建产物：缓存优先
  if (isImmutableAsset(url)) {
    event.respondWith(cacheFirst(request))
    return
  }

  // 其他同源资源（manifest、图标等）
  event.respondWith(networkFirst(request, RUNTIME))
})

/** 允许页面主动请求跳过等待，用于新版本立即生效 */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})
