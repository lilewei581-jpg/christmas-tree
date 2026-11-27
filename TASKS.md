# 双 Agent 任务看板

## 协作与角色

### Codex — 集成负责人
负责 3D 引擎及集成，所有权目录：
- src/engine/
- src/particles/
- src/fireworks/
- src/audio/
- src/shaders/

Codex 是以下共同文件的指定维护人和唯一直接编辑者：index.html、src/main.js、PROJECT.md、TASKS.md、API_CONTRACT.md。Codex 负责集成接线、跨 Worktree 文档同步和协调回归。Antigravity 可提出修改或独立建议；如需更改上述文件，由 Codex 负责落地，避免两边同时编辑。

### Antigravity — UI/UX 负责人
负责：
- src/ui/
- src/styles/
- src/interaction/

Antigravity 通过已确认的公共 API 与引擎通信，不直接改 Three.js 场景、粒子内部状态或 Codex 所有的共同文件。对共同文件的建议通过任务/PR 审查意见提出。

### 文件与接口冲突规则
- 文件责任目录互不重叠；共享文件每次变更只有一位编辑者。
- 公共接口定义由 Codex 维护，Codex 与 Antigravity 共同确认。公共 API 的名称、参数、返回值、事件名或事件数据结构任何变化，必须先取得双方明确确认；未确认不得开始实现、调用或合入该变化。
- 无法取得确认或发现接口冲突时，将任务标为「阻塞」，记录差异并暂停依赖该接口的工作，不自行采用临时签名。

## Worktree 与公共文档同步
- main 是公共基线。两个 Worktree 的功能分支以 main 为共同来源，不把某个 Agent 未审查的工作区当作公共基线。
- PROJECT.md、TASKS.md、API_CONTRACT.md 更新须经本看板规定的 Git 流程；审查并获项目负责人批准后合入 main。
- 公共文档合入 main 后，由 Codex 协调两个 Worktree 同步到包含该文档提交的 main 基线。
- 同步前分别检查 Worktree 状态。若有未提交工作或冲突，暂停该 Worktree 同步并与对应 Agent 协调；不得 reset、clean 或覆盖文件。
- 同步后 Codex 对两个 Worktree 的三份文档逐一核对 SHA-256，并确认 Codex 与 Antigravity 两边值一致；记录 main 提交号和校验结果。两边确认后，才开始依赖新文档的并行任务。
- 校验不一致时暂停依赖该版本的工作，查明差异后重新同步和核验。

## 任务状态
- 待办：尚未开始。
- 进行中：正在实现。
- 阻塞：依赖未满足或发现风险，必须记录原因和解除条件。
- 完成：实现、测试/人工验收及交接信息齐全。
任务状态由负责人更新；无验收记录不得标为完成。

## 任务与依赖

| ID | 任务 | 负责人 | 状态 | 依赖 | 验证方式 |
|---|---|---|---|---|---|
| M0 | 建立双 Agent 协作文档、文件所有权、接口审批、Worktree 同步与 Git 流程 | Codex | 完成 | 无 | 三份文档已审查并合入公共 main；同步后确认两 Worktree 的 Git 文档对象一致 |
| A0 | 固定源码行为基线、脚本加载策略、评审并确认公共 API v0.2-r2 | Codex；Antigravity 确认 | 完成（批准已收到） | M0 | 源码基线、加载策略与 v0.2-r2 审阅已完成；负责人转述 Antigravity 正式批准，Codex 登记；D1 取值等待补录，D2 已登记 |
| A1 | 建立 Scene/Camera/Renderer/Controls、resize 和生命周期模块 | Codex | 进行中（内部模块已完成并测试） | A0 已批准 | node scripts/test-browser.cjs；已通过桌面1440×900、移动390×844及独立模块检查；后续公共控制器接线依赖 A2–A4 |
| A2 | 迁移树、星、环、流光、雪粒子与状态逻辑，保留数量 | Codex | 完成（内部粒子模块） | A1 基础组件已交付 | node scripts/test-browser.cjs；42/42 通过，含六类粒子、渐进生长、爆散/淡出、自动重生、雪回收、拖尾寿命、DPR 与共享资源释放 |
| A3 | 迁移烟花相位、触发入口与资源回收 | Codex | 完成 | A0；A1 基础模块 | node scripts/test-browser.cjs；52/52 通过，含原始烟花18个状态哈希、三连数量/150与300ms延迟、音效阶段、自然/取消/部分创建失败释放及桌面/移动回归 |
| A4 | 迁移 BGM / Web Audio 控制器和状态反馈 | Codex | 待办 | A0 | 人工：用户手势后播放/暂停 BGM，触发烟花音效并核对 UI 状态 |
| B1 | 迁移控件、Toast、CSS、viewport-fit 与安全区布局 | Antigravity | 已解锁，待 Antigravity 启动 | A0 已批准；不等待 A1 | 人工：操作按钮、Toast、隐藏/恢复 `#btn-restore-ui`，保留 `viewport-fit=cover` 并核对安全区；确认 HUD 操作不触发场景输入 |
| B2 | 迁移鼠标/触控/键盘适配、画圈识别与 HUD 输入隔离 | Antigravity | 已解锁，待 Antigravity 启动 | A0 已批准、公共签名已确认；不等待 A1 | 人工：鼠标移动/点击/画圈、单/双指及 pointercancel/touchcancel/blur、Space/M/H；验证 `.hud-controls` 和 `#btn-restore-ui` 点击/键盘操作不触发场景命令或烟花 |
| I1 | 建立 main.js 与 HTML 加载接线，完成跨模块集成 | Codex | 待办 | A1–A4、B1–B2 | 人工：按项目约定启动整页，检查模块加载、控制台错误和模块连接 |
| I2 | 桌面/触控/音乐/烟花/resize 完整回归并记录结果 | Codex 协调；双方执行 | 待办 | I1 | 按本表验收清单逐项人工回归；有正式自动化测试后再运行已记录的脚本 |

## A0 完成与本轮并行开发
- 2026-11-26：项目负责人明确转述 Antigravity 正式批准 A0，Codex 接受 v0.2-r2；A0 标为完成。D1 最终取值仍待补录；D2 已按负责人 2026-11-27 的 A3 指令登记，见 API_CONTRACT.md。
- A1：Codex 已交付 camera.js、renderer.js、controls.js、resources.js、lifetime.js、errors.js，并接入现有 scene.js/main.js；保持实际页面可运行。36 项真实 Chrome/CDP 检查通过，模块边界继续推进；完整公共 EngineController 还需后续粒子/烟花/音频模块接入。源码提交：8bf919f；可运行拆分基线：ca8e310。
- B1/B2 可立即并行，不等待 A1 完成。Antigravity 只写 src/ui/、src/styles/、src/interaction/ 及自己模块的测试；Codex 只写引擎相关目录、scripts/test-browser.cjs 和独占公共文件。
- 当前没有可调用的 Antigravity 任务连接，未替它执行或声称其已开工。Antigravity 应读取 Codex 本轮已确认文档快照，按 API 以测试替身独立开发；公共入口接线只由 Codex 完成。
- 暂不合并 main 时，允许负责人本轮批准的并行开发使用 Codex 提交的公共文档快照；交接记录提交号与文档 SHA-256。不要直接覆盖 Antigravity 工作区；之后合入 main 时仍执行原 Worktree 同步流程。
- 2026-11-27 A2：star/tree/ring/stream/snow/cursorTrail 均已独立到 src/particles/，TypedArray 与物理状态只由粒子模块持有；main.js 只调用内部编排入口。原 22,090 基础粒子、随机生成顺序、Shader、运动公式与烟花前后更新顺序保持。公共 EngineController 仍随 A1/I1 接线，不把内部方法当作已完成的公共实现。
- 2026-11-27 A3：背景烟花、花冠几何、配色、surround-grand 布点和系统调度已移入 src/fireworks/。由应用唯一 RAF 驱动，烟花子 lifetime 管理三连 timeout；每枚烟花跟踪自己的 Geometry/Material 并在自然结束、应用卸载和部分创建失败时释放。
- 每个完成模块先测试并检查完整 diff，再独立本地提交。本轮不 Push、不 Merge、不创建 PR。

## 当前可运行的检查
- 本地服务：在 Codex 工作区执行 `python -m http.server 8765 --bind 127.0.0.1`。
- 浏览器回归：另一个终端执行 `node scripts/test-browser.cjs`，要求 Node 22+ 与已安装 Chrome；可用 CHROME_PATH/TEST_URL 覆盖路径与站点。
- 2026-11-26：36/36 通过，包含桌面1440×900、移动390×844、粒子数量/生长、按钮/音乐/烟花、DPR、Controls取消、共享GPU资源、lifetime取消、WebGL故障处理。产物由脚本写入系统临时目录。
- 2026-11-27：粒子提取后 42/42 通过；沿用桌面1440×900/移动390×844回归，新增6项 A2 独立行为检查。
- 2026-11-27 A3：52/52 通过。scripts/test-fireworks.js 使用 scripts/fixtures/fireworks-a3f4fb6.json（从拆分前提交 a3f4fb6 的真实烟花函数生成、固定种子1701）比对18个时点的完整几何/颜色/位置/材质哈希，并独立检查定时与资源释放；原始运行结果保留在临时目录 christmas-browser-P3oxzD。
- 测试为 Chrome headless/SwiftShader；移动画圈使用合成 TouchEvent；音频检查播放状态与时间，未人工听音。favicon 404、截图/软件渲染警告及预期故障注入日志保留，未宣称真机 Safari 或零控制台警告。

## 测试规则
- 仓库现有 scripts/test-browser.cjs（Node 原生 CDP，无新增依赖）；没有 npm 依赖清单或 npm test，不能编造这些命令。
- 每项任务开始前，负责人须写明具体自动测试方法，或具体人工步骤、设备/浏览器和预期结果；当前任务表已列人工验证方法。
- 若后续发现或引入正式测试脚本，先记录真实来源与运行方式，再更新对应任务的验证方式。
- 没有可运行脚本时必须执行并记录人工验收；不能以「无法测试」或仅凭代码阅读标记完成。
- diff 检查和代码审查不能替代功能测试；git diff --check 只检查差异空白错误，不算项目自动化测试。

## Git 工作流程
每项功能在所属独立分支/Worktree 完成，按顺序执行：

1. **独立开发：**只修改责任目录；公共 API 变化先完成双边确认。
2. **检查 Git diff：**查看完整差异、确认文件归属并排除无关改动；记录 git diff --check 结果。
3. **本地测试：**按任务表中的真实自动化测试或人工步骤执行并记录。当前无正式脚本时采用人工测试，不伪造命令。
4. **Commit：**任务负责人创建范围清楚的提交，说明变更和验证结果。
5. **Push：**推送到对应远程功能分支。
6. **创建 Pull Request：**目标为 main，描述范围、接口变化、测试结果和风险。
7. **审查：**由另一 Agent 审阅文件边界、diff、契约兼容性和验收证据；有意见则修改并重新验证。
8. **批准与 Merge：**项目负责人（项目所有者）批准后，由指定集成负责人合入 main。未经批准不得合并；审查通过不等于项目负责人批准。

本轮已由项目负责人批准本地模块提交；不执行 Push、PR 或 Merge。

## 行为基线与整体验收
迁移不得删改原功能。集成时核对：树 18,000、星 1,200、地面环 900、流光 1,100、雪 750、拖尾容量 140；开场生长、局部炸裂、自动/手动重生、星顶点击、鼠标/触控模式、空白旋转/双指控制、画圈三连烟花、背景烟花、BGM/音效、M/H/Space、Toast、resize/DPR。

## 当前任务
- M0、A0 完成；批准依据与待补录决策见 API_CONTRACT.md。
- A1 进行中，已完成内部引擎基础模块；A2 粒子迁移、A3 烟花迁移均已完成。本轮52项回归通过；后续 A4 音频模块尚未迁移。
- B1/B2 已解锁，由 Antigravity 独立启动；尚未收到执行结果。
- D2 已按负责人 A3 指令登记 ambient / surround-grand；D1 仍待真实取值补录。本轮未擅自决定公共 dispose 后调用语义。
