import { existsSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT_DIR = path.resolve(__dirname, "..")

function candidateDirs() {
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean)
  const home = os.homedir()
  const extras = [
    process.env.FRAMEPIN_FFMPEG_DIR,
    path.join(home, ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/usr/bin",
  ].filter(Boolean)
  return [...new Set([...extras, ...pathDirs])]
}

export function findBinary(binaryName) {
  const names = process.platform === "win32" ? [`${binaryName}.exe`, binaryName] : [binaryName]
  for (const dir of candidateDirs()) {
    for (const name of names) {
      const full = path.join(dir, name)
      if (existsSync(full)) return full
    }
  }
  return binaryName
}

export function getMediaBinaries() {
  const ffmpeg = findBinary("ffmpeg")
  const ffprobe = findBinary("ffprobe")
  const extraDirs = [ffmpeg, ffprobe]
    .filter((p) => path.isAbsolute(p))
    .map((p) => path.dirname(p))
  const currentPath = process.env.PATH || ""
  const nextPath = extraDirs.length
    ? `${[...new Set(extraDirs)].join(path.delimiter)}${path.delimiter}${currentPath}`
    : currentPath
  return {
    ffmpeg,
    ffprobe,
    env: { ...process.env, PATH: nextPath },
  }
}
