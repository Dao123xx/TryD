import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { ROOT_DIR } from "./env.mjs"

export function installForAgents({ copy = false } = {}) {
  const home = os.homedir()
  const skillSrc = path.join(ROOT_DIR, "skill")
  const targets = [
    { agent: "Codex", dir: path.join(home, ".codex", "skills", "framepin") },
    { agent: "Antigravity / Shared Agents", dir: path.join(home, ".agents", "skills", "framepin") },
    { agent: "Claude Code", dir: path.join(home, ".claude", "skills", "framepin") },
  ]

  const installed = []
  for (const t of targets) {
    const parent = path.dirname(t.dir)
    const rootFolder = path.dirname(parent)
    if (t.agent === "Claude Code" && !existsSync(rootFolder)) continue
    mkdirSync(parent, { recursive: true })
    if (existsSync(t.dir) || (() => { try { lstatSync(t.dir); return true } catch { return false } })()) {
      rmSync(t.dir, { recursive: true, force: true })
    }
    if (copy) {
      cpSync(skillSrc, t.dir, { recursive: true })
    } else {
      symlinkSync(skillSrc, t.dir, "dir")
    }
    installed.push({ agent: t.agent, path: t.dir })
  }

  return {
    ok: true,
    installedSkills: installed,
    mcpConfig: {
      mcpServers: {
        framepin: {
          command: "framepin",
          args: ["mcp"],
        },
      },
    },
  }
}
