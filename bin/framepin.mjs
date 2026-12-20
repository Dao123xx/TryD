#!/usr/bin/env node
import { existsSync } from "node:fs"
import path from "node:path"
import { getMediaBinaries } from "../lib/env.mjs"
import { installForAgents } from "../lib/installer.mjs"
import { runMcpServer } from "../lib/mcp-server.mjs"
import { detectScenes, extractFrame } from "../lib/media.mjs"
import { startReviewSession } from "../lib/review-server.mjs"

function parseFlags(argv) {
  const positional = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith("--")) {
      const eq = token.indexOf("=")
      if (eq > 0) {
        flags[token.slice(2, eq)] = token.slice(eq + 1)
      } else {
        const key = token.slice(2)
        const next = argv[i + 1]
        if (next && !next.startsWith("--")) {
          flags[key] = next
          i++
        } else {
          flags[key] = true
        }
      }
    } else {
      positional.push(token)
    }
  }
  return { positional, flags }
}

function printHelp() {
  console.log(`framepin — Zero-dependency dark cinema review & annotation stage for AI Agents

Usage:
  framepin review <file1> [file2 ...] [--port 0] [--no-open] [--cwd dir]
                                   Launch local review UI (type-to-pause, coordinate pins, scene rail, global notes)
  framepin scenes <video>          Detect shot/scene boundaries via FFmpeg (0 LLM tokens)
  framepin frame <video> --at <sec> --out <out.jpg>
                                   Extract an exact frame snapshot
  framepin mcp                     Start standard MCP Server over stdio (Codex / Antigravity / Claude Code / Cursor)
  framepin install [--copy]        Install Agent Skill into Codex / Antigravity / Claude Code and print MCP config
  framepin doctor                  Verify ffmpeg / ffprobe / node availability
`)
}

function outJson(data) {
  console.log(JSON.stringify(data, null, 2))
}

async function main() {
  const [, , cmd, ...rest] = process.argv
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    printHelp()
    return
  }

  const { positional, flags } = parseFlags(rest)

  if (cmd === "mcp") {
    runMcpServer()
    return
  }

  if (cmd === "doctor") {
    const bins = getMediaBinaries()
    outJson({
      ok: true,
      ffmpeg: bins.ffmpeg,
      ffmpegFound: path.isAbsolute(bins.ffmpeg) && existsSync(bins.ffmpeg),
      ffprobe: bins.ffprobe,
      ffprobeFound: path.isAbsolute(bins.ffprobe) && existsSync(bins.ffprobe),
      node: process.execPath,
      cwd: process.cwd(),
    })
    return
  }

  if (cmd === "install") {
    outJson(installForAgents({ copy: Boolean(flags.copy) }))
    return
  }

  if (cmd === "scenes") {
    const file = positional[0]
    if (!file) throw new Error("Please provide a video file path.")
    outJson(
      detectScenes(file, {
        threshold: flags.threshold,
        minSceneLen: flags["min-scene-len"],
      })
    )
    return
  }

  if (cmd === "frame") {
    const file = positional[0]
    if (!file || flags.at == null || !flags.out) {
      throw new Error("Usage: framepin frame <video> --at <sec> --out <out.jpg>")
    }
    const output = extractFrame(file, Number(flags.at), flags.out)
    outJson({ ok: true, input: path.resolve(file), atSec: Number(flags.at), output })
    return
  }

  if (cmd === "review") {
    if (!positional.length) {
      throw new Error("Please provide at least one video or image file path.")
    }
    const result = await startReviewSession(positional, {
      cwd: flags.cwd ? path.resolve(flags.cwd) : process.cwd(),
      port: flags.port ? Number(flags.port) : 0,
      open: !flags["no-open"],
      stayOpen: Boolean(flags["stay-open"]),
    })
    outJson(result)
    return
  }

  throw new Error(`Unknown command: ${cmd} (run "framepin --help")`)
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message }))
  process.exit(1)
})
