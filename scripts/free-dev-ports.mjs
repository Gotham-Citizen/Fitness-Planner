// scripts/free-dev-ports.mjs
// 启动前清理上一次残留的 dev 进程（Windows）：只结束本项目的 Vite / Wrangler（5173 / 8787），
// 避免 Vite 报 "Found another Vite dev process"。用法：node scripts/free-dev-ports.mjs [port...]

import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TAG = '[dev-ports]'
const DEFAULT_PORTS = [5173, 8787]

const argPorts = process.argv.slice(2).map(Number).filter(Boolean)
const PORTS = argPorts.length ? argPorts : DEFAULT_PORTS

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- 工具：执行命令，失败返回空串 ----------
const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

// ---------- 查询：监听该端口的 PID ----------
const listeners = (port) =>
  run('netstat', ['-ano', '-p', 'tcp'])
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter((cols) => cols.length === 5 && cols[3] === 'LISTENING' && cols[1].endsWith(`:${port}`))
    .map((cols) => Number(cols[4]))

// ---------- 查询：父进程 PID 与命令行 ----------
const inspect = (pid) => {
  const out = run('powershell.exe', [
    '-NoProfile',
    '-Command',
    `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; $p.ParentProcessId; $p.CommandLine`,
  ])
  const [ppid, ...command] = out.split(/\r?\n/)
  return { ppid: Number(ppid) || 0, command: command.join(' ') }
}

// 只把命令行指向本项目、且是本项目 dev 工具链的进程当作可结束对象
const normalize = (value) => value.replace(/\\/g, '/').toLowerCase()
const ROOT_NORMALIZED = normalize(ROOT)
const isProjectDevProcess = (command) => {
  const cmd = normalize(command)
  return cmd.includes(ROOT_NORMALIZED) && /vite|wrangler|workerd|dev-api/.test(cmd)
}

// ---------- 主流程 ----------
const main = async () => {
  // 先快照再动手：结束一半的 dev 会让 concurrently -k 连带杀掉另一半，
  // 边查边杀会把已属于本项目的进程误判成未知进程。
  const targets = []
  for (const port of PORTS) {
    for (const pid of listeners(port)) {
      const info = inspect(pid)
      if (!isProjectDevProcess(info.command)) {
        console.warn(`${TAG} 端口 ${port} 被 PID ${pid} 占用，未识别为本项目的 dev 进程，已跳过`)
        continue
      }

      // Wrangler 会重启它派生的 workerd，所以要结束的是 wrangler 父进程
      const parent = /workerd/.test(info.command) ? inspect(info.ppid) : { command: '' }
      targets.push({ port, pid: /wrangler/.test(parent.command) ? info.ppid : pid })
    }
  }

  for (const { port, pid } of targets) {
    run('taskkill', ['/F', '/T', '/PID', String(pid)])
    console.log(`${TAG} 已结束端口 ${port} 上残留的 dev 进程（PID ${pid}）`)
  }

  // 最多等 8 秒让端口释放
  for (let i = 0; i < 40; i += 1) {
    if (PORTS.every((port) => listeners(port).length === 0)) break
    await sleep(200)
  }

  const stuck = PORTS.filter((port) => listeners(port).length > 0)
  if (stuck.length) {
    console.error(`${TAG} 端口 ${stuck.join(', ')} 仍被占用，请先手动结束占用进程再启动（不要用 --bypass-lock）。`)
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
