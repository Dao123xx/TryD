import readline from "node:readline"
import { detectScenes } from "./media.mjs"
import { startReviewSession } from "./review-server.mjs"

const SERVER_INFO = {
  name: "framepin",
  version: "0.1.0",
}

const TOOLS = [
  {
    name: "open_review_stage",
    description:
      "Open the FramePin dark cinema review & annotation web UI for one or more local videos/images, wait for the human reviewer to drop timestamped notes, pixel coordinates, or global feedback, extract exact video frame snapshots, and return structured JSON.",
    inputSchema: {
      type: "object",
      properties: {
        files: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          description: "Absolute or workspace-relative paths to local video or image files to review.",
        },
        cwd: {
          type: "string",
          description: "Optional working directory where .framepin/reviews/ snapshots and JSON will be saved.",
        },
        openBrowser: {
          type: "boolean",
          default: true,
          description: "Automatically open the review stage in the default browser.",
        },
      },
      required: ["files"],
    },
  },
  {
    name: "detect_scenes",
    description:
      "Detect shot/scene cut boundaries in a local video file with 0 LLM tokens using FFmpeg scdet, returning exact startSec/endSec/durationSec for each shot (S01, S02, ...).",
    inputSchema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          description: "Path to the local video file.",
        },
        threshold: {
          type: "number",
          default: 10,
          description: "Scene cut sensitivity threshold (default 10.0).",
        },
        minSceneLen: {
          type: "number",
          default: 0.35,
          description: "Minimum scene length in seconds (default 0.35).",
        },
      },
      required: ["file"],
    },
  },
]

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`)
}

async function handleRequest(req) {
  const { id, method, params } = req
  if (method === "notifications/initialized" || id === undefined) return

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      })
      return
    }

    if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} })
      return
    }

    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } })
      return
    }

    if (method === "tools/call") {
      const toolName = params?.name
      const args = params?.arguments || {}
      if (toolName === "open_review_stage") {
        const files = Array.isArray(args.files) ? args.files : []
        if (!files.length) throw new Error("files must be a non-empty array of paths")
        const result = await startReviewSession(files, {
          cwd: args.cwd || process.cwd(),
          open: args.openBrowser !== false,
        })
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          },
        })
        return
      }

      if (toolName === "detect_scenes") {
        if (!args.file) throw new Error("file is required")
        const result = detectScenes(args.file, {
          threshold: args.threshold,
          minSceneLen: args.minSceneLen,
        })
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          },
        })
        return
      }

      throw new Error(`Unknown tool: ${toolName}`)
    }

    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    })
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: err.message || String(err) },
    })
  }
}

export function runMcpServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
  rl.on("line", (line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    try {
      const msg = JSON.parse(trimmed)
      void handleRequest(msg)
    } catch {}
  })
}
