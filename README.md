# FramePin

**Zero-dependency dark cinema review & annotation stage for AI Agents (Codex, Antigravity, Claude Code, Cursor, OpenCode).**

给所有 AI Agent 配上极速本地审片与精准标注台：看视频直接打字自动暂停、按空格保存并继续播放（中文输入法选词不误触）、点击画面戳精确像素坐标、自动切镜轨道跳镜、支持全篇意见与自定义快捷键，提交后自动抽帧并回传结构化 JSON 给 Agent 精准改片。

---

## 核心特性 / Features

- **零鼠标移动极速打点**：播放视频时直接打字即自动暂停并锁定当前秒数；写完按空格保存批注并继续播放（原生兼容中文 IME 选词不误触）。
- **像素级坐标标注**：图片与视频暂停帧均支持直接点击画面戳坐标，精确回传归一化 `(x, y)` 与原图像素 `(pixelX, pixelY)`。
- **内置自动切镜轨道（0 LLM Token）**：打开视频后后台自动识别所有镜头切点（`S01` / `S02` ...），横向可滚动胶囊轨道（30+ / 100+ 镜头不拥挤），支持点击跳镜、上一镜/下一镜切换，每条批注自动绑定所属镜头号与起止时间。
- **全篇总体意见**：一键切换「当前点位 / 全篇意见」，整片调色、BGM 音量、整体节奏类意见以 `scope: "global"` 清晰归类。
- **人性化细节**：二次点击防误触「一键清空」、可视化按键录制「自定义快捷键」（本地持久记忆）、提交时自动为每条视频批注抽取高清参考帧（`frameSnapshot`）。
- **零外部 npm 依赖**：纯 Node.js 原生实现，同时提供 **CLI**、**Agent Skill (`SKILL.md`)** 与 **标准 MCP Server (`framepin mcp`)**，全网 Agent Harness 通吃。

---

## 快速安装 / Quick Install

前置环境：Node.js >= 18，以及本机已安装 `ffmpeg` / `ffprobe`（用于自动切镜与批注抽帧；未安装也可正常审图和打点）。

```bash
npm install -g github:Dao123xx/framepin
framepin install
```

`framepin install` 会自动把 `SKILL.md` 安装到本机的 **Codex** (`~/.codex/skills/framepin`)、**Antigravity / Shared Agents** (`~/.agents/skills/framepin`) 与 **Claude Code** (`~/.claude/skills/framepin`)，并输出标准 MCP 配置。

---

## 一句话接入任意 Agent Harness / One-Prompt Setup

直接复制下面这段话发给 **Codex / Antigravity / Claude Code / Cursor / OpenCode**：

> 帮我安装并配置开源工具 `github:Dao123xx/framepin`：运行 `npm install -g github:Dao123xx/framepin && framepin install`，并按输出把 `framepin mcp` 配进你的 MCP（或直接调用 `framepin` CLI）。以后凡是我要审片、看图提修改意见，一律调用 `framepin` 打开审片台，拿到回传 JSON 后再精准修改。

### 标准 MCP 配置（Claude Code / Cursor / Antigravity / Codex 通用）

```json
{
  "mcpServers": {
    "framepin": {
      "command": "framepin",
      "args": ["mcp"]
    }
  }
}
```

MCP 暴露两个标准工具：
- `open_review_stage`：传入 `{ "files": ["./cut.mp4", "./hero.png"] }` 弹出审片台并等待人类提交结构化批注 JSON。
- `detect_scenes`：传入 `{ "file": "./cut.mp4" }` 零 Token 获取全部镜头切点列表。

---

## CLI 用法 / CLI Usage

```bash
# 弹出暗夜审片台（支持同时传入多个视频和图片）
framepin review ./cut.mp4 ./hero.png

# 0-token 自动识别视频镜头切点
framepin scenes ./cut.mp4

# 检查本机 ffmpeg / ffprobe 环境
framepin doctor

# 启动标准 MCP Server (stdio)
framepin mcp
```

### 回传给 Agent 的结构化 JSON 示例

```json
{
  "ok": true,
  "verdict": "changes_requested",
  "annotationCount": 2,
  "annotations": [
    {
      "scope": "global",
      "fileName": "cut.mp4",
      "comment": "整体色调偏暗，BGM 声音减 2dB"
    },
    {
      "scope": "point",
      "fileName": "cut.mp4",
      "timeSec": 2.4,
      "shot": { "index": 2, "label": "S02", "startSec": 2, "endSec": 4 },
      "x": 0.5406,
      "y": 0.4496,
      "pixelX": 519,
      "pixelY": 243,
      "comment": "第 2.4 秒切镜过硬，加 0.3 秒淡入",
      "frameSnapshot": "/path/to/.framepin/reviews/.../frame_02.jpg"
    }
  ]
}
```

## License

MIT
