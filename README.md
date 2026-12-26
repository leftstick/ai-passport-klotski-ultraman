# 奥特曼·光之回廊 · ULTRA KLOTSKI

100 关奥特曼主题华容道。移动端优先的纯静态网页，带英雄技能、宝物、章节祝福和商店构成的轻肉鸽成长线。

在线游玩：[https://leftstick.github.io/ai-passport-Klotski-ultraman-/](https://leftstick.github.io/ai-passport-Klotski-ultraman-/)

![游戏截图](docs/screenshot-game.webp)

## 项目定位

- **手机网页 / GitHub Pages**：纯 HTML + CSS + JavaScript，无构建步骤、无 CDN、无外部字体与音频，可直接部署为静态站点。
- **AI Passport**：网页版按移动端竖屏 WebView 设计，320px 宽度起可用；设备固件版（ESP-IDF + LVGL）尚未实现，后续直接复用 `data/levels.json` 关卡数据。
- 进度保存在浏览器 `localStorage`，不上传服务器。

## 玩法

- 4×5 棋盘，2×2 奥特曼英雄，目标是把英雄送到棋盘底部的光之门。
- 一次单格滑动计 1 步；按住棋子向可移动方向滑动即可直接移动一格，也支持点选后点按落点、屏幕方向键、键盘方向键 / WASD。
- 键盘快捷键：`Z` 回溯、`H` 预知、`R` 重置、`1` 技能、`Esc` 暂停。
- 目标类型：逃脱、救援（把 1×1 盟友推上救援点）、星光收集、双人救援、限步、BOSS。
- 每关按步数给出 1–3 星；BOSS 关首次击破可从三件宝物中选择一件。

## 内容规模

- 10 章 × 10 关，共 100 关，其中 10 个 BOSS 关；最优步数从 4 严格递增到 123。
- 10 位可选英雄，各自带一个主动技能：回溯、预知、步数上限、护盾、免费步数、移除障碍、未来视、收集星光、引力放置、终极护盾。
- 20 件宝物、6 种章节祝福、3 种消耗道具（回溯符、预知符、星光护符），以及随章节和星光解锁的商店库存。
- 12 种怪兽与 2 位 1×1 盟友（佐菲、泰罗），图鉴可查看英雄、怪兽和宝物的背景资料。
- 通关特效：光门光束、粒子、闪光、震屏、金币飞散、技能特效；全部音效由 WebAudio 实时合成。
- 支持"减少动效"、"音效开关"、"键盘提示"设置。

## 难度与关卡生成

关卡不是手工排列后估算难度，而是用求解器反推：

1. `tools/klotski_core.py` 定义棋盘、棋子形状和规范化状态。
2. `tools/generate_levels.py` 对每章固定棋子组合做多源 BFS，得到所有可达状态到目标状态的最优步数距离图，再按目标距离采样布局。
3. 每章 10 关的普通关最优步数严格递增，章末 BOSS 关高于本章普通关；相邻章之间继续递增，全流程最优步数为 4 → 123。
4. 关卡镜像只改变视觉排布，不改变最优步数；每关都内置一条最优解，供预知系统和自动化回放使用。
5. `tools/verify_levels.py` 独立重建距离图，逐关校验棋子合法性、解法合法性、解法长度、星光/救援目标、步数上限与全局难度单调性。

## 目录结构

```text
.
├─ web/                    # GitHub Pages 站点根目录
│  ├─ index.html
│  ├─ css/styles.css
│  ├─ js/
│  │  ├─ levels-data.js    # 由 data/levels.json 生成
│  │  ├─ content.js        # 英雄、怪兽、宝物、祝福、机制文案
│  │  ├─ save.js           # localStorage 存档与商店
│  │  ├─ audio.js          # WebAudio 合成音效
│  │  ├─ game.js           # 华容道引擎、技能、提示、胜负判定
│  │  ├─ ui.js             # 屏幕、弹窗、商店、图鉴、特效
│  │  └─ app.js            # 启动与自动化回放自测
│  └─ assets/              # 处理后的 WebP 素材（97 个文件，约 6.88 MB）
├─ data/levels.json        # 100 关单一数据源（网页与未来固件共用）
├─ tools/                  # 求解器、关卡生成、校验、素材与数据构建脚本
├─ docs/                   # 关卡生成报告与截图
└─ .github/workflows/      # GitHub Pages 自动部署
```

## 本地运行

项目没有前端依赖，直接起一个静态服务器即可：

```bash
python -m http.server 8765 --directory web
```

然后访问 `http://127.0.0.1:8765/`。

## 数据与素材构建

```bash
# 重新生成 100 关（可选，耗时较长）
python tools/generate_levels.py

# 独立校验关卡数据
python tools/verify_levels.py

# 把 JSON 嵌入网页脚本
python tools/build_web_data.py

# 从原始素材目录重新构建 WebP 精灵图
python tools/build_web_assets.py --source D:/codes/game_assets
```

原始素材来自 `D:/codes/game_assets`，构建脚本会裁边、补透明边距并输出适合移动端清晰显示的 WebP。素材版权归原权利人所有，仅用于本项目演示。

## 部署

`.github/workflows/pages.yml` 在 `main` 分支的 `web/` 目录变化时自动发布：

1. GitHub 仓库 Settings → Pages → Source 选择 **GitHub Actions**。
2. 推送到 `main` 后等待 `Deploy web to GitHub Pages` 工作流完成。
3. 访问 [https://leftstick.github.io/ai-passport-Klotski-ultraman-/](https://leftstick.github.io/ai-passport-Klotski-ultraman-/)。

## 验证记录

最近一次本地验证结果：

- 100 关内置最优解全部回放通过，步数与评级均为 3 星：`100 / 100`。
- 移动端全流程 UI 检查：`36 / 36` 通过，覆盖首页、章节、关卡、BOSS、商店、图鉴、英雄切换、提示、回溯、技能、护盾复活、失败、存档持久化、320px 与桌面布局。
- 直接滑动手势检查：`13 / 13` 通过，覆盖触屏按住棋子滑动、点选不移动、非法方向与鼠标拖动。
- 视觉布局检查覆盖 545px / 390px / 320px / 桌面，四种尺寸均无横向溢出，棋盘与操作区完整落在视口内。
- `tools/verify_levels.py`：`OK: 100 levels verified`，最优步数范围 `4..123`。
- 站点素材：97 个 WebP / SVG 全部 HTTP 200，总计约 6.88 MB。
- GitHub Pages 线上验证：100 关回放 `100 / 100`；首页、第 1 关、键盘移动、4 步通关与胜利弹窗全部通过；106 个站点文件均返回 HTTP 200。

固件版不在本次交付范围内。
