---
name: framepin
description: "Launch a dark cinema local review & annotation stage for videos and images. Use whenever a creator needs to review video cuts or generated images, drop type-to-pause timestamped notes, pin exact (x, y) screen coordinates, jump across auto-detected shots, or submit global feedback as structured JSON back to the agent."
---

# FramePin — Local Review & Annotation Stage for AI Agents

Use `framepin` whenever the user wants to visually review, annotate, or approve generated images or video cuts instead of manually typing vague descriptions like "around second 8 top-left".

## Core Workflow

1. **Launch the interactive review stage**:
   - Via CLI:
     ```bash
     framepin review ./path/to/cut.mp4 ./path/to/keyframe.png
     ```
   - Or via MCP tool: `open_review_stage` with `{ "files": ["./path/to/cut.mp4"] }`.
2. **Wait for human submission**:
   - The command opens a local dark cinema stage in the browser and blocks until the reviewer clicks **提交批注回传 Agent** or **通过锁定**.
   - Reviewers can type directly to auto-pause and lock the current timestamp, press Space to save & resume playback, click anywhere on the frame to pin exact `(x, y)` coordinates, jump across auto-detected shots (`S01`, `S02`, ...), or switch to **全篇意见** for whole-asset feedback.
3. **Act precisely on the returned JSON**:
   - `verdict`: `"approved"` or `"changes_requested"`.
   - `annotations[]`:
     - `scope: "global"` → whole-video / whole-image direction (pacing, color grade, BGM volume).
     - `scope: "point"` → localized edit with exact `timeSec`, `shot` (`{ index, label, startSec, endSec }`), normalized `x`/`y`, `pixelX`/`pixelY`, and an auto-extracted `frameSnapshot` JPEG path.
   - Read `frameSnapshot` before modifying video shots so edits target the exact frame and shot without disturbing neighboring shots.

## Extra 0-Token Command
- Detect shot boundaries before recutting or analyzing a reference video:
  ```bash
  framepin scenes ./video.mp4
  ```
