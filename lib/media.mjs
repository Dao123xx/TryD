import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"
import path from "node:path"
import { getMediaBinaries } from "./env.mjs"

function ensureExists(filePath) {
  const abs = path.resolve(filePath)
  if (!existsSync(abs)) {
    throw new Error(`Media file not found: ${abs}`)
  }
  return abs
}

export function probeMedia(filePath) {
  const abs = ensureExists(filePath)
  const { ffprobe, env } = getMediaBinaries()
  const res = spawnSync(
    ffprobe,
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", abs],
    { env, encoding: "utf8" }
  )
  if (res.status !== 0) {
    throw new Error(`ffprobe failed: ${(res.stderr || "").trim()}`)
  }
  return JSON.parse(res.stdout)
}

export function detectScenes(filePath, opts = {}) {
  const abs = ensureExists(filePath)
  const threshold = Number(opts.threshold ?? 10.0)
  const minSceneLen = Number(opts.minSceneLen ?? 0.35)
  const info = probeMedia(abs)
  const durationSec = Number(info?.format?.duration || 0)
  const videoStream = (info?.streams || []).find((s) => s.codec_type === "video")
  if (!videoStream || durationSec <= 0) {
    return { ok: true, durationSec, sceneCount: 0, scenes: [] }
  }

  const { ffmpeg, env } = getMediaBinaries()
  const res = spawnSync(
    ffmpeg,
    ["-hide_banner", "-i", abs, "-vf", `scdet=threshold=${threshold}`, "-an", "-f", "null", "-"],
    { env, encoding: "utf8" }
  )

  const stderr = res.stderr || ""
  const cuts = [0]
  const re = /lavfi\.scd\.time:\s*([0-9]+(?:\.[0-9]+)?)/g
  let m
  while ((m = re.exec(stderr)) !== null) {
    const t = Number(m[1])
    if (Number.isFinite(t) && t > cuts[cuts.length - 1] + minSceneLen && t < durationSec - 0.15) {
      cuts.push(Number(t.toFixed(3)))
    }
  }
  cuts.push(Number(durationSec.toFixed(3)))

  const scenes = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const startSec = cuts[i]
    const endSec = cuts[i + 1]
    scenes.push({
      index: i + 1,
      label: `S${String(i + 1).padStart(2, "0")}`,
      startSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(3)),
    })
  }

  return {
    ok: true,
    engine: `ffmpeg:scdet(threshold=${threshold})`,
    durationSec: Number(durationSec.toFixed(3)),
    width: videoStream.width,
    height: videoStream.height,
    sceneCount: scenes.length,
    scenes,
  }
}

export function extractFrame(filePath, timeSec, outPath) {
  const abs = ensureExists(filePath)
  const targetOut = path.resolve(outPath)
  mkdirSync(path.dirname(targetOut), { recursive: true })
  const { ffmpeg, env } = getMediaBinaries()
  const res = spawnSync(
    ffmpeg,
    [
      "-y",
      "-ss",
      String(Math.max(0, Number(timeSec) || 0)),
      "-i",
      abs,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      targetOut,
    ],
    { env, encoding: "utf8" }
  )
  if (res.status !== 0) {
    throw new Error(`extractFrame failed: ${(res.stderr || "").trim()}`)
  }
  return targetOut
}
