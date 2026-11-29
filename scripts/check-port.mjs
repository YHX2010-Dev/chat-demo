#!/usr/bin/env node
/*
 * 启动开发服务器前检查端口是否被占用。
 *
 * 背景：dev server 在端口被别的程序占着时仍可能报"启动成功"
 * （对方只占了 IPv4 或 IPv6 一侧），浏览器随后打到那个程序上，
 * 表现为难以排查的 404。这里提前拦住并指出占用进程。
 */
import { createServer } from 'node:net'
import { execSync } from 'node:child_process'

const port = Number(process.env.PORT) || 6767

/** 尝试在指定地址监听，能监听说明该地址上端口空闲 */
const tryListen = (host) =>
  new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, host)
  })

/** 找出占用该端口的进程名，便于用户判断是哪个程序 */
const describeOwner = () => {
  try {
    if (process.platform === 'win32') {
      const output = execSync(`netstat -ano | findstr LISTENING | findstr :${port}`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      const pids = [...new Set(output.split('\n').map((line) => line.trim().split(/\s+/).pop()))].filter(
        (pid) => pid && /^\d+$/.test(pid)
      )
      const names = pids
        .map((pid) => {
          try {
            return execSync(`tasklist /FI "PID eq ${pid}" /NH`, {
              encoding: 'utf8',
              stdio: ['ignore', 'pipe', 'ignore'],
            })
              .trim()
              .split(/\s+/)[0]
          } catch {
            return ''
          }
        })
        .filter(Boolean)
      return names.length ? `${names.join(', ')} (PID ${pids.join(', ')})` : ''
    }
    const output = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return output.trim() ? `PID ${output.trim().split('\n').join(', ')}` : ''
  } catch {
    return ''
  }
}

const [ipv4Free, ipv6Free] = await Promise.all([tryListen('0.0.0.0'), tryListen('::')])

if (!ipv4Free || !ipv6Free) {
  const owner = describeOwner()
  const side = !ipv4Free && !ipv6Free ? 'IPv4 与 IPv6' : !ipv4Free ? 'IPv4' : 'IPv6'
  console.error(`\n端口 ${port} 已被占用（${side}）。${owner ? `占用进程：${owner}` : ''}`)
  console.error(`请先关闭该程序，或换一个端口启动：PORT=7000 pnpm dev\n`)
  process.exit(1)
}
