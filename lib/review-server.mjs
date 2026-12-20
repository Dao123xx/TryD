import { spawn } from "node:child_process"
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { detectScenes, extractFrame } from "./media.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UI_HTML_PATH = path.join(__dirname, "review-ui.html")

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"])
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"])

const MIME = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".m4v": "video/x-m4v",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
}

function classifyFile(filePath, index) {
  const absPath = path.resolve(filePath)
  if (!existsSync(absPath)) {
    throw new Error(`Review file not found: ${absPath}`)
  }
  const ext = path.extname(absPath).toLowerCase()
  const kind = VIDEO_EXTS.has(ext) ? "video" : IMAGE_EXTS.has(ext) ? "image" : null
  if (!kind) {
    throw new Error(`Unsupported media format (${ext}): ${absPath}`)
  }
  return {
    index,
    name: path.basename(absPath),
    absPath,
    ext,
    kind,
    mime: MIME[ext] || "application/octet-stream",
  }
}

function streamMedia(req, res, file) {
  const stat = statSync(file.absPath)
  const total = stat.size
  const range = req.headers.range
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range)
    const start = match?.[1] ? parseInt(match[1], 10) : 0
    const end = match?.[2] ? parseInt(match[2], 10) : total - 1
    if (start >= total || end >= total) {
      res.writeHead(416, { "Content-Range": `bytes */${total}` })
      res.end()
      return
    }
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": file.mime,
    })
    createReadStream(file.absPath, { start, end }).pipe(res)
  } else {
    res.writeHead(200, {
      "Content-Length": total,
      "Content-Type": file.mime,
      "Accept-Ranges": "bytes",
    })
    createReadStream(file.absPath).pipe(res)
  }
}

function openBrowser(url) {
  const cmd =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]]
  try {
    spawn(cmd[0], cmd[1], { detached: true, stdio: "ignore" }).unref()
  } catch {}
}

export function startReviewSession(filePaths, opts = {}) {
  const files = filePaths.map((fp, i) => classifyFile(fp, i))
  const cwd = path.resolve(opts.cwd || process.cwd())
  const port = Number(opts.port ?? 0)
  const autoOpen = opts.open !== false
  const stayOpen = Boolean(opts.stayOpen)
  const sceneCache = new Map()

  function getScenesForFile(file) {
    if (file.kind !== "video") return []
    if (sceneCache.has(file.index)) return sceneCache.get(file.index)
    try {
      const res = detectScenes(file.absPath)
      const list = res.scenes || []
      sceneCache.set(file.index, list)
      return list
    } catch {
      sceneCache.set(file.index, [])
      return []
    }
  }

  function findShotForTime(fileIndex, timeSec) {
    if (timeSec == null) return null
    const file = files[fileIndex]
    if (!file || file.kind !== "video") return null
    const scenes = getScenesForFile(file)
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i]
      const isLast = i === scenes.length - 1
      if (timeSec >= s.startSec - 0.005 && (isLast ? timeSec <= s.endSec + 0.05 : timeSec < s.endSec - 0.005)) {
        return { index: s.index, label: s.label, startSec: s.startSec, endSec: s.endSec }
      }
    }
    return null
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1")

      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        res.end(readFileSync(UI_HTML_PATH, "utf8"))
        return
      }

      if (req.method === "GET" && url.pathname === "/api/files") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" })
        res.end(JSON.stringify({ files }))
        return
      }

      if (req.method === "GET" && url.pathname.startsWith("/api/scenes/")) {
        const idx = Number(url.pathname.slice("/api/scenes/".length))
        const file = files[idx]
        if (!file) {
          res.writeHead(404)
          res.end(JSON.stringify({ ok: false, scenes: [] }))
          return
        }
        const scenes = getScenesForFile(file)
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" })
        res.end(JSON.stringify({ ok: true, fileIndex: idx, scenes }))
        return
      }

      if (req.method === "GET" && url.pathname.startsWith("/media/")) {
        const idx = Number(url.pathname.slice("/media/".length))
        const file = files[idx]
        if (!file) {
          res.writeHead(404)
          res.end("Not found")
          return
        }
        streamMedia(req, res, file)
        return
      }

      if (req.method === "POST" && url.pathname === "/api/submit") {
        let body = ""
        req.on("data", (chunk) => {
          body += chunk
        })
        req.on("end", () => {
          try {
            const payload = JSON.parse(body || "{}")
            const verdict = payload.verdict === "approved" ? "approved" : "changes_requested"
            const ts = new Date().toISOString().replace(/[:.]/g, "-")
            const reviewDir = path.join(cwd, ".framepin", "reviews", `review-${ts}`)
            mkdirSync(reviewDir, { recursive: true })

            const enriched = (payload.annotations || []).map((note, idx) => {
              const isGlobal = note.scope === "global"
              let frameSnapshot = null
              if (!isGlobal && note.mediaKind === "video" && note.timeSec != null) {
                try {
                  const framePath = path.join(reviewDir, `frame_${String(idx + 1).padStart(2, "0")}.jpg`)
                  frameSnapshot = extractFrame(note.filePath, note.timeSec, framePath)
                } catch {
                  frameSnapshot = null
                }
              }
              const shot = isGlobal ? null : (note.shot || findShotForTime(note.fileIndex, note.timeSec))
              return { ...note, scope: isGlobal ? "global" : "point", shot, frameSnapshot }
            })

            const reviewFile = path.join(reviewDir, "review.json")
            const result = {
              ok: true,
              verdict,
              submittedAt: new Date().toISOString(),
              files: files.map((f) => ({
                name: f.name,
                kind: f.kind,
                absPath: f.absPath,
                scenes: f.kind === "video" ? getScenesForFile(f) : undefined,
              })),
              annotationCount: enriched.length,
              annotations: enriched,
              reviewFile,
            }
            writeFileSync(reviewFile, `${JSON.stringify(result, null, 2)}\n`, "utf8")

            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" })
            res.end(JSON.stringify({ ok: true, reviewFile }))

            if (!stayOpen) {
              setTimeout(() => {
                server.close(() => resolve(result))
              }, 250)
            }
          } catch (err) {
            res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" })
            res.end(JSON.stringify({ ok: false, error: err.message }))
          }
        })
        return
      }

      res.writeHead(404)
      res.end("Not found")
    })

    server.on("error", reject)
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address()
      const reviewUrl = `http://127.0.0.1:${addr.port}/`
      console.error(`[framepin] Review stage ready: ${reviewUrl}`)
      console.error(`[framepin] Waiting for annotations to be submitted...`)
      if (autoOpen) openBrowser(reviewUrl)
      if (opts.onReady) opts.onReady(reviewUrl, server)
    })
  })
}
