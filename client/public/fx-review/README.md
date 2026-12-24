# 动效评审素材放置说明

评审模式支持两种动效格式：**InkFX 原生 PNG 图集 + JSON**（推荐）与**逐帧 PNG 序列**。

## 1. 图集包（InkFX 墨谱及同格式）

把每个效果放在 `client/public/fx-review/<pack>/<slug>/`，目录内保留 `sheet.png` 与 `<slug>.json`（评审清单里用 `atlas` 指向它）：

```json
{
  "id": "inkfx-crane-wing",
  "group": "InkFX 墨谱 · 剑式",
  "name": "鶴翼斬",
  "source": "InkFX 墨谱 (Apache-2.0 · Malilion)",
  "fps": 30,
  "loop": false,
  "size": 224,
  "anchor": "target",
  "blend": "source-over",
  "frameCount": 36,
  "sheet": "/fx-review/inkfx/crane-wing/sheet.png",
  "atlas": "/fx-review/inkfx/crane-wing/sheet.json",
  "sheetW": 1792,
  "sheetH": 1120,
  "note": "默认松烟古墨（songyan）；可重导出其他矿物色。"
}
```

- `sheet`：整张图集 PNG；`atlas`：Aseprite 风格 JSON（`frames` 对象 + `meta.inkfx`）。
- 评审播放器会读取并排序 `frames` 的 key，按 `meta.inkfx.fps`（缺失回退 `fps`）裁切绘制，`loop` 取 `meta.inkfx.loop`（缺失回退顶层 `loop`）。
- `size`：基准 CSS 宽度（InkFX 多为 224 或 256）。
- `sheetW / sheetH`：图集像素尺寸，用于列表里的首帧缩略图（首帧在 0,0）。
- `anchor`：默认落点 `center` / `general` / `target` / `skill` / `hand`，评审时可改。

当前 `inkfx/` 目录即按此格式导出了全部 132 式，随目录保留 `LICENSE` 与 `NOTICE`（InkFX 为 Apache-2.0，Copyright 2026 Malilion）。

## 2. 逐帧序列包

把候选动效解压到 `client/public/fx-review/<pack>/<effect>/`，逐帧命名 `0.png, 1.png, ...`：

```json
{
  "id": "qs-huogong",
  "group": "内置示例（QS 现有素材）",
  "name": "火攻",
  "fps": 24,
  "size": 360,
  "blend": "screen",
  "anchor": "target",
  "frames": ["/fx-review/qs/huogong/0.png", "/fx-review/qs/huogong/1.png"]
}
```

- `frames`：按播放顺序排列的 URL 数组；`fps` 默认 24；`size` 省略则用首帧自然宽度。
- `blend`：`source-over`（默认） / `lighter` / `screen`。

## 3. 使用

1. 在 `manifest.json` 的 `clips` 数组登记条目后刷新页面。
2. 游戏内按 `F9` 或打开 `?review=1` 进入「素材评审模式」→「动效试装」，支持分类筛选、搜索、换落点、调大小/速度/混合/循环，并在真实牌桌上播放（不拦截鼠标）。
3. 评分和备注保存在本机 `localStorage`（键 `sgsoffline.asset-review.v1`），可导出 JSON 或复制 Markdown 表格。