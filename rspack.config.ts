import { createHash } from 'node:crypto'
import fs, { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@rspack/cli'
import { rspack, type Configuration } from '@rspack/core'

const dev = process.env.NODE_ENV !== 'production'
const targets = ['chrome >= 105', 'edge >= 105', 'safari >= 16', 'firefox >= 110']
const root = path.dirname(fileURLToPath(import.meta.url))

/** 开发服务器端口；8080/8090 等常用端口在开发机上容易被各种客户端占用 */
const DEV_SERVER_PORT = 6767

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as { version: string }

const cssLoader = {
  loader: 'builtin:lightningcss-loader',
  options: { targets },
}

type ConfigOptions = {
  /** 公开 API 的地址，注入为 __API_ORIGIN__ */
  apiOrigin?: string
  /** 开发服务器配置，支持本地接口代理 */
  devServer?: Configuration['devServer']
}

/**
 * 基于构建产物生成 Service Worker。
 *
 * 用 emitAsset 而不是直接写文件：dev server 只从内存读取资源，
 * 直接写磁盘会导致开发模式下 /sw.js 404，且不在 compilation.assets 里。
 *
 * 预缓存清单在 processAssets 末尾生成——此时 HtmlRspackPlugin 与 CopyRspackPlugin
 * 的输出已经就绪，可以从 assets 里直接枚举真实文件名。
 *
 * 预缓存只包含应用外壳（HTML、入口 JS/CSS、manifest、图标），
 * 字体等大量静态资源体积过大（>20MB），改由运行时缓存按需下载。
 */
class ServiceWorkerPlugin {
  apply(compiler: import('@rspack/core').Compiler) {
    const { RawSource } = compiler.rspack.sources

    compiler.hooks.thisCompilation.tap('ServiceWorkerPlugin', (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'ServiceWorkerPlugin',
          // REPORT 阶段：所有插件的产物都已写入 compilation.assets
          stage: compiler.rspack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
        },
        () => {
          const files = Object.keys(compilation.assets)
          // 图标由 CopyRspackPlugin 复制，运行时资源由各插件陆续产出；
          // 这里额外把复制插件的源文件也纳入清单，避免依赖插件间的执行顺序
          for (const icon of fs.readdirSync(path.resolve(root, 'src/static/icon'))) {
            if (icon.endsWith('.png')) {
              files.push(`static/icon/${icon}`)
            }
          }
          if (!files.includes('manifest.webmanifest')) {
            files.push('manifest.webmanifest')
          }

          // 开发模式下文件名不带 contenthash，路径规则保持一致
          const precache = [...new Set(files)].filter(
            (file) =>
              file === 'index.html' ||
              file === 'manifest.webmanifest' ||
              (/^static\/css\/[^/]+\.css$/.test(file) && !file.startsWith('static/css/async/')) ||
              (/^static\/js\/[^/]+\.js$/.test(file) && !file.startsWith('static/js/async/')) ||
              /^static\/icon\/.+\.png$/.test(file)
          )

          const manifest = precache.map((file) => `./${file}`)

          /*
           * 版本号由预缓存清单里各文件的实际内容派生，而不是时间戳。
           *
           * 用时间戳会让每次构建——哪怕产物一个字节都没变——都换一个缓存名，
           * 于是 Service Worker 重新安装、把几百 KB 的预缓存全量重下一遍。
           * 内容哈希只在实际产物变化时才改变，产物不变时连 sw.js 都逐字节相同，
           * 浏览器直接跳过更新。
           */
          const digest = createHash('sha256')
          for (const file of precache) {
            const content = compilation.getAsset(file)?.source.source()
            digest.update(file)
            // 分开调用以匹配 update() 的字符串 / 字节重载
            if (typeof content === 'string') {
              digest.update(content)
            } else if (content) {
              digest.update(new Uint8Array(content))
            }
          }
          const revision = digest.digest('hex').slice(0, 12)

          const template = fs.readFileSync(path.resolve(root, 'src/sw.js'), 'utf8')
          const source = template
            .replace('__SW_VERSION__', `${version}-${revision}`)
            .replace('__PRECACHE_MANIFEST__', JSON.stringify(manifest, null, 2))

          compilation.emitAsset('sw.js', new RawSource(source))
        }
      )
    })
  }
}

/** 创建构建配置，支持自定义 API 地址和开发服务器选项 */
export const createConfig = ({
  apiOrigin = 'https://api.deepseek.com',
  devServer,
}: ConfigOptions = {}): Configuration => ({
  mode: dev ? 'development' : 'production',
  entry: './src/main.tsx',
  output: {
    path: path.resolve(root, 'dist'),
    // 运行时按当前脚本地址推导资源路径，file:// 下异步 chunk、字体都按相对位置加载
    publicPath: 'auto',
    filename: 'static/js/[name].[contenthash:8].js',
    chunkFilename: 'static/js/async/[name].[contenthash:8].js',
    cssFilename: 'static/css/[name].[contenthash:8].css',
    cssChunkFilename: 'static/css/async/[name].[contenthash:8].css',
    assetModuleFilename: 'static/media/[name].[contenthash:8][ext]',
    clean: true,
  },
  devtool: dev ? 'cheap-module-source-map' : false,
  // 开发模式预编译异步模块，保持首次加载代码高亮和公式时的页面状态
  lazyCompilation: false,
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
    // 将 .js 导入路径解析到同名 .ts、.tsx 或 .js 文件
    extensionAlias: { '.js': ['.ts', '.tsx', '.js'] },
  },
  module: {
    // CSS Modules 使用默认导出：`import styles from './x.module.css'`
    parser: { 'css/module': { namedExports: false } },
    generator: { 'css/module': { localIdentName: '[local]-[hash:6]' } },
    rules: [
      // 过滤 @font-face 的旧格式回退，必须在 lightningcss 处理之前执行，
      // 否则被移除的 woff/ttf 已经作为资源输出到产物里了
      {
        test: /\.css$/,
        enforce: 'pre',
        loader: path.resolve(root, 'scripts/drop-legacy-font-formats.mjs'),
      },
      { test: /\.module\.css$/, type: 'css/module', use: [cssLoader] },
      { test: /\.css$/, exclude: /\.module\.css$/, type: 'css', use: [cssLoader] },
      {
        test: /\.(j|t)sx?$/,
        exclude: /[\\/]node_modules[\\/]/,
        loader: 'builtin:swc-loader',
        options: {
          jsc: {
            parser: { syntax: 'typescript', tsx: true },
            transform: { react: { runtime: 'automatic', development: dev } },
            externalHelpers: true,
          },
          env: { targets },
        },
        type: 'javascript/auto',
      },
      { test: /\.(woff2?|ttf)$/, type: 'asset/resource' },
    ],
  },
  plugins: [
    // 经典 defer 脚本支持 file:// 页面的资源加载
    new rspack.HtmlRspackPlugin({
      template: './src/index.html',
      scriptLoading: 'defer',
      meta: { 'application-version': version },
    }),
    new rspack.DefinePlugin({
      __API_ORIGIN__: JSON.stringify(apiOrigin),
      // 开发模式下不注册 Service Worker，避免缓存干扰热更新
      __DEV__: JSON.stringify(dev),
    }),
    new rspack.CopyRspackPlugin({
      patterns: [
        { from: path.resolve(root, 'LICENSE'), to: 'LICENSE', toType: 'file' },
        // PWA 图标与 manifest 原样发布
        { from: path.resolve(root, 'src/static'), to: 'static', toType: 'dir' },
        { from: path.resolve(root, 'src/manifest.webmanifest'), to: 'manifest.webmanifest', toType: 'file' },
      ],
    }),
    // 依赖上面复制的结果，必须排在 CopyRspackPlugin 之后
    new ServiceWorkerPlugin(),
  ],
  performance: { hints: false },
  devServer: {
    // 端口可用环境变量覆盖，便于端口冲突时临时换一个
    port: Number(process.env.PORT) || DEV_SERVER_PORT,
    host: '0.0.0.0',
    ...devServer,
  },
})

// eslint-disable-next-line import/no-default-export
export default defineConfig(createConfig())
