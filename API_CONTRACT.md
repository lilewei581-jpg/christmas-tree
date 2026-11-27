# UI ↔ 3D 引擎 API 契约

## 契约目的与状态
拆分前的 index.html 使用经典内联脚本，以下「当前已有」与 A0 基线章节记录该源码事实。现已提取 src/main.js、内部场景适配层与 Shader 模块；下文公共 EngineController 的实现仍按 A1–A4/I1 逐步接入，批准契约不等于全部实现。

本文区分：
1. **当前已有的 DOM 接点、行为和私有函数**：源码事实，不是可 import 的公共 API。
2. **建议未来 API**：用于双方讨论的草案，尚未实现，不得当作现状。
3. **确认后的公共契约**：Codex 与 Antigravity 双方明确确认后，才成为开发依据。

## 公共 API 变更审批（强制）
公共 API 包括跨模块可调用的方法/函数、事件名和事件数据结构，以及名称、参数、返回值、语义和兼容性。

新增、删除或修改以上任何项目时：
1. Codex 先在本文件提交提案，列明旧/新签名或结构、语义、影响模块、兼容性和迁移方式。
2. Codex 与 Antigravity 必须对同一版提案明确确认；确认记录写入关联任务或 Pull Request。
3. 双方确认前，不得实施变更，不得让调用方依赖，也不得合入包含该变更的代码。
4. 任一方提出异议或尚未确认时，保留已确认契约，暂停依赖任务并记录阻塞点。
5. 确认后，Codex 更新本文件的「已确认公共 API」记录版本、签名、事件结构、确认日期和关联任务；实现和调用方按该版开发。若实现中需要改签名，重新走审批流程。

不影响跨模块 API 的私有实现调整不需双方 API 批准，但仍遵守目录所有权。

## 一、当前已有：DOM 接点与行为

### DOM 接点
| 接点 | 当前源码用途 |
|---|---|
| #webgl-canvas | Three.js WebGLRenderer 使用的 Canvas |
| #bgm-audio | loop、preload="auto" 的 audio，音源为内嵌 data:audio/mpeg Base64 |
| #btn-touch-mode | 切换智能触控/锁定视角，更新文字和 active class |
| #btn-regrow | 绑定私有 triggerRegrow() |
| #btn-auto-heal | 翻转 autoHeal 并更新文字/class |
| #btn-music | 绑定私有 toggleMusic() |
| #btn-hide-ui | 切换 body.ui-hidden |
| #btn-restore-ui | 阻止事件冒泡并移除 body.ui-hidden |
| .hud-controls | 控件容器，输入处理据此排除 UI |
| #gesture-toast | showToast(message) 写入并显示约 1.8 秒 |
| viewport meta / safe-area CSS | 当前已有 `viewport-fit=cover` 和 HUD `env(safe-area-inset-*)` 定位；迁移必须保留 |

### 当前输入与行为
- mousemove：跳过触控合成鼠标事件，做屏幕坐标映射、光标星尘、局部炸裂和画圈轨迹采集。
- touchstart/move/end：树上单指互动；树外单指启用 OrbitControls；双指交给 OrbitControls；HUD 内触控排除。
- pointerdown/up：位移小于 8 CSS px 视为点击；有效点击累计三次后尝试自动播放 BGM；星顶附近（世界距离 < 2.4）重生，否则局部炸粒子。
- Space 重生，M 音乐开关，H 隐藏 UI。
- 背景小烟花约 3.8–6.6 秒间隔随机发射；画圈满足轨迹半径/角度后触发三枚错位大型烟花。
- resize 更新相机、渲染尺寸、DPR 和星/树材质 uPixelRatio。
- HTMLAudio 播放 BGM；Web Audio 提供大型烟花升空/绽放音效。

### 当前私有函数（不是模块 API）
| 函数 | 职责 |
|---|---|
| triggerRegrow() | 重置树粒子状态与生长计时 |
| toggleMusic() / startBgmMusic() | 切换或启动内嵌 BGM |
| explodeTreeParticlesNear(worldPoint, radius, power) | 扫描树粒子并赋予飞散状态/速度/寿命 |
| launchBackgroundFirework(targetX, targetY, sizeMode, customZ) | 创建并登记烟花；sizeMode 为 small/grand |
| launchSurroundGrandFireworks() | 通过定时器错开发射三枚大型烟花 |
| updateBackgroundFireworks(dt) | 更新烟花相位/几何体并在结束时释放资源 |
| handleMoveInteraction(clientX, clientY) | 协调坐标、拖尾、局部炸裂、画圈与提示 |
| screenToTreePlaneWorld(clientX, clientY) | Raycaster 将屏幕坐标映射到相机朝向平面 |
| isPointOnTreeArea(worldPt) | 用近似树轮廓判断触点是否位于树区域 |
| showToast(message) | 操作 Toast DOM |

这些函数及闭包状态位于内联脚本作用域，其他文件无法 import 或安全调用。

## A0 源码行为基线（Codex 审查，2026-11-26）

以下记录来自当前 `index.html` 自定义应用脚本；前三个 `<script>` 包含内嵌 Three.js r128、OrbitControls 和应用脚本。第三方库及 Base64 音轨仍是现有源码的一部分，不属于本轮迁移对象。

当前文件约 2.4 MB（2,397,203 bytes），含一个内联 `<style>`（约 4.6k 字符）、Three.js r128 内嵌脚本（约 603k 字符）、OrbitControls 脚本（约 27k 字符）、自定义应用脚本（约 48k 字符）及 Base64 音轨。应用脚本当前约 1,200 行。

### 场景、Shader 与渲染
- `THREE.Scene`、48° 透视相机（near 0.1、far 400）、透明抗锯齿 WebGLRenderer、`powerPreference: high-performance`。
- 初始 DPR 与 resize 后 DPR 都限制在 2.5；竖屏（aspect < 0.85）相机初始 z=45，否则 z=32；OrbitControls 阻尼 0.06、距离 12–68、目标 y=1。
- 星、树、地面环、流光、雪和鼠标拖尾使用 GLSL `ShaderMaterial`。Vertex Shader 使用 `uTime`、`uPixelRatio` 及每粒子 size/alpha/phase/twinkle speed；Fragment Shader 绘制亮核、十字星芒和柔和边缘，采用透明加色混合并关闭 depthWrite。
- resize 更新相机 aspect、投影矩阵、renderer 尺寸/DPR，以及星和树材质的 `uPixelRatio`。

### 粒子数量和生长/运动
- 树体 18,000；树顶五角星 1,200；地面光环 900；5 束 × 220 = 1,100 开场流光；雪花 750；固定槽鼠标拖尾 140。基础粒子点数合计 22,090（不含烟花独立 Line/Ring 几何）。
- 树为 8 层锯齿枝冠 A 字轮廓，树体中约 22% 分配为 3 条螺旋灯带；状态数组 `pState`、`pLit`、速度和寿命由动画循环更新。
- 开场/重生以 3.8 秒扫描树体；五束螺旋流光从树顶向下移动，树粒子依次点亮并从金色过渡到目标极光色。星和树持续旋转、Shader 持续闪烁；雪花持续下落并回到顶部。
- 鼠标/触控移动炸裂半径 1.75、power 0.85；点击炸裂半径 3.2、power 1.18。被炸粒子寿命随机 1.3–2.7 秒；自动重生开启时回到目标位置，关闭时淡出隐藏。Space、重生按钮、星顶点击都会重生。
- 主循环使用 `requestAnimationFrame`，单帧 `dt` 上限 0.05 秒；持续更新粒子 BufferAttribute、烟花、雪、OrbitControls 并渲染。

### 烟花
- 首次背景小烟花在动画开始约 3.5 秒后发射，之后间隔 3.8–6.6 秒随机；小烟花 30 条花冠线、升空 0.65–0.85 秒、绽放 1.6 秒。
- 画圈触发错时 0/150/300ms 的三枚大型烟花；大型花冠为 76+42+24=142 条弧线，升空约 0.78–1.00 秒、绽放 2.4 秒。烟花分布在树的前后景。
- 烟花有升空拖尾、升空/绽放相位、重力下垂和透明渐隐；结束时释放几何/材质并从活动数组移除。大型烟花触发 Web Audio 升空与绽放音。

### 鼠标、触控、按钮与快捷键
- 鼠标移动产生光标星尘、树体局部炸裂，并采集画圈轨迹；忽略带触控合成标记的 mousemove。
- 画圈采集最近 650ms、最多 48 个屏幕点；至少 14 个点，平均半径 18–280 CSS px，累计转角绝对值超过 1.6π 才触发；两次触发间隔至少 450ms。
- 手机智能模式：树区域单指互动，空白处单指交给 OrbitControls，双指交给 OrbitControls；锁定模式让单指全屏互动。触控与 HUD 命中会被区分。
- `pointerup` 与 `pointerdown` 距离小于 8 CSS px 算有效点击；累计三次（无时间窗口）后尝试播放 BGM。星顶距离小于 2.4 重生，否则在命中点炸裂。
- 屏幕坐标用 `window.innerWidth/innerHeight` 转 NDC；Raycaster 与经过 (0,1,0)、法线为相机方向的平面相交（并非固定水平 y=1 平面）。触控树区近似范围为世界 y=-11..14.5，水平半径 `u*7.4+2.4`。
- 按钮为触控模式、重生、自动重生、音乐、隐藏 UI、恢复 UI；快捷键 Space 重生、M 切换音乐、H 隐藏 UI。Toast 约 1.8 秒后隐藏。
- 当前输入监听器挂在 `window`；HUD 排除选择器为 `.hud-controls` 和 `#btn-restore-ui`。

### 音乐、音效和生命周期现状
- `#bgm-audio` 是循环、preload=auto 的内嵌 Base64 MP3；三击自动播放路径设音量为 0.85，手动 toggleMusic 路径未设置音量（沿用元素当前值）。按钮及 M 键切换，三次有效点击自动尝试播放。Web Audio 合成器产生大型烟花升空和绽放音。
- 手动播放分支会先于 `HTMLAudio.play()` 成功设置 `musicOn`；自动三击分支则在 Promise 成功后设置。浏览器拒绝播放时两条路径的 UI 状态可能不一致。`AudioContext.resume()` 未等待完成。
- 当前源码无显式 app `dispose()`：动画循环无停止入口，window 监听器和三连烟花 timeout 无统一清理。模块迁移需补齐生命周期清理，但不得改变可见行为。
- `screenToTreePlaneWorld()` 忽略 `Ray.intersectPlane()` 的交点或 null 返回值，并始终返回 hit Vector3（无交点时仍是默认零向量）；提案中的 `hitTest()` 应对无交点返回 `none`，避免把 (0,0,0) 当成有效触点。是否调整该边缘行为须在实现验收中确认。

### 已确认模块加载策略（v0.2-r2）
- 使用浏览器原生 ES Modules，不引入 bundler、新依赖或 npm 脚本；由 `index.html` 继续承载现有 HTML/CSS/音轨及内嵌 Three.js r128、OrbitControls 经典脚本，在它们之后加载 `src/main.js` 作为 `type="module"` 入口。
- `src/main.js` 通过 `src/engine/three.js` 的统一桥接读取 `globalThis.THREE`，创建引擎、UI 和交互模块；应用自有代码以 `import/export` 拆分。桥接模块在模块求值时校验全局对象存在、`THREE.REVISION === '128'`，且 `THREE.OrbitControls` 为构造函数；缺失或版本不匹配时抛带稳定 `code` 的初始化错误（建议 `THREE_BRIDGE_UNAVAILABLE`），不得悄悄加载第二份 Three.js。`index.html` 保留内嵌第三方经典脚本及顺序，模块入口在它们之后加载；所有自有模块只从桥接模块取得 Three.js，保证单一对象实例。错误码纳入本版契约。
- 原生浏览器不能直接 `import` `.glsl` 文本。无 bundler 方案由 `src/shaders/diamondShaders.js` 导出原始 GLSL 字符串；不规划原生模块直接导入 `.glsl` 文件。
- ES Modules 通常需通过 HTTP(S) 加载，双击 `file://` 的现有单页运行方式若被依赖将不再兼容。已采用 HTTP 本地服务验证；可运行 `python -m http.server 8765 --bind 127.0.0.1`，浏览器访问 http://127.0.0.1:8765/。

## 二、已确认公共 API v0.2-r2（实现按任务逐步交付）

2026-11-26，项目负责人在本对话明确转述 Antigravity 已正式批准 A0，并授权登记 v0.2-r2；Codex 接受该版并启动 A1。以下签名、类型及语义作为双 Agent 开发基线。D1 的具体取值仍待补录；D2 已由负责人 2026-11-27 的 A3 指令明确，见末尾记录；Codex 不用内部适配层的现状代替双方最终决定。

| 初审主题 | v0.2-r1 已覆盖的约定 | v0.2-r2 处理 |
|---|---|---|
| `InteractionOptions.root` 与监听目标 | `root` 是 Document，监听目标取 `root.defaultView`，canvas 属于同一 Document | 保留；补充捕获阶段与 OrbitControls 原生监听顺序，待浏览器复核 |
| 智能触控、双指、取消和控制权 | 单指归属、第二指交给 Orbit、2→1、cancel/blur 清理已有规则 | 保留；双指沿用 r128 DOLLY_PAN，HUD handler 只跳过场景动作 |
| MusicState 与拒播恢复 | starting/playing/blocked/unavailable、显式重试、过期请求与状态同步 | 保留；补充 HUD keyboard isolation 交界，不改变音乐转换 |
| FireworkRequest.target | r1 已撤回整组三连锚点，保留原随机三连和私有单枚位置参数 | 保留撤回；2026-11-27 负责人在 A3 要求中明确保留 `surround-grand`，见 D2 登记 |
| WebGL fatal 生命周期 | failed 终态、controls 禁用、state/error 顺序、显式重建 | 保留，不重复实现 |
| 同步异常、Promise 和 error 去重 | 单一主通道、error id、main 唯一展示者 | 保留；dispose 后调用策略列为待决定，不自行选 no-op 或抛错 |

v0.2-r2 新增：`src/engine/three.js` 全局桥接、`diamondShaders.js` 原生模块加载、现有 viewport-fit/safe-area 保留要求及 HUD 事件隔离。源码中已存在 `#btn-restore-ui`、`viewport-fit=cover`、safe-area CSS 和对 `.hud-controls, #btn-restore-ui` 的触控/pointer 输入排除；这部分是现状保留。窗口捕获阶段对全部场景输入统一识别 HUD 路径，以及键盘焦点隔离，是拟议新增要求，不得标成现有行为。

### 基础类型与状态
```ts
type Vec3 = Readonly<{ x: number; y: number; z: number }>;
type TouchMode = 'smart' | 'locked';
type PointerType = 'mouse' | 'touch' | 'pen';
type PointerAction = 'move' | 'click';

type PointerSample = Readonly<{
  clientX: number;      // 视口 CSS px，不乘 DPR
  clientY: number;      // 视口 CSS px，不乘 DPR
  pointerType: PointerType;
  timestampMs: number;  // performance 时间轴毫秒值
}>;

type ViewportSize = Readonly<{
  width: number;        // CSS px
  height: number;       // CSS px
  pixelRatio: number;   // 有限正数；引擎最终限制到 2.5
}>;

type InteractionHit = Readonly<{
  worldPoint: Vec3 | null;
  region: 'tree' | 'outside' | 'none'; // 平面交点在树区外=outside；无交点=none
  onStar: boolean;
}>;

type MusicState = Readonly<{
  desiredEnabled: boolean; // 用户最后一次请求，不等于已成功播放
  status: 'paused' | 'starting' | 'playing' | 'blocked' | 'unavailable';
}>;

type EngineState = Readonly<{
  lifecycle: 'created' | 'running' | 'failed' | 'disposed';
  autoHeal: boolean;
  touchMode: TouchMode;
  orbitEnabled: boolean; // 当前手势的实际控制门禁，与 touchMode 偏好分开
  music: MusicState;
}>;

type MusicResult = MusicState;

type EngineErrorCode =
  | 'WEBGL_UNAVAILABLE' | 'WEBGL_INIT_FAILED' | 'WEBGL_RUNTIME_FAILED'
  | 'AUDIO_UNAVAILABLE' | 'AUDIO_PLAY_BLOCKED' | 'AUDIO_CONTEXT_FAILED'
  | 'ENGINE_FAILED' | 'INVALID_ARGUMENT' | 'INTERNAL_ERROR'
  | 'THREE_BRIDGE_UNAVAILABLE'; // 已确认的桥接初始化错误码

type EngineErrorInfo = Readonly<{
  id: string; // 每个失败原因在本控制器内唯一；同一原因的通知共用 id
  code: EngineErrorCode;
  message: string;
  recoverable: boolean;
}>;

type EngineError = Error & EngineErrorInfo;

type EngineEvent =
  | { type: 'state'; state: EngineState }
  | { type: 'toast'; message: string; durationMs: number }
  | { type: 'error'; subsystem: 'engine' | 'webgl' | 'audio'; error: EngineErrorInfo };

type InteractionEvent =
  | { type: 'toast'; message: string; durationMs: number };

type FireworkRequest = Readonly<{
  mode: 'ambient' | 'surround-grand'; // ambient=随机小烟花一枚；surround-grand=原随机三连布局；2026-11-27 已按负责人 A3 要求登记此命名
}>; // 不含 target；保留原私有发射函数的位置参数

type InteractionResult = Readonly<{
  hit: InteractionHit;
  effects: readonly ('cursor-spark' | 'tree-exploded' | 'regrown')[];
}>;

type EngineOptions = {
  canvas: HTMLCanvasElement;
  bgmAudio: HTMLAudioElement | null;
  onEvent?: (event: EngineEvent) => void;
};

type EngineController = {
  getState(): EngineState;
  start(): void;
  resize(size: ViewportSize): void;
  regrow(): void;
  setAutoHeal(enabled: boolean): void;
  setTouchMode(mode: TouchMode): void;
  setOrbitEnabled(enabled: boolean): void;
  cancelOrbitGesture(): void; // 清理当前手势，不重置相机构图
  hitTest(sample: PointerSample): InteractionHit;
  interactAt(sample: PointerSample, action: PointerAction): InteractionResult;
  launchFireworks(request: FireworkRequest): void;
  setMusicEnabled(enabled: boolean): Promise<MusicResult>;
  dispose(): void;
};

function createEngine(options: EngineOptions): EngineController;

type InteractionController = {
  setState(state: EngineState): void;
  dispose(): void;
};

type UiInitializationError = Error & {
  code: 'UI_MISSING_ELEMENT';
  missingSelector: string;
};
```

### UI 与交互模块接线（已确认）
```ts
type UiBindings = {
  onRegrow(): void;
  onAutoHealChange(enabled: boolean): void;
  onTouchModeChange(mode: TouchMode): void;
  onMusicChange(enabled: boolean): Promise<MusicResult>;
  onHideUi(): void;
  onRestoreUi(): void;
};

type UiController = {
  setState(state: EngineState): void;
  showToast(message: string, durationMs?: number): void;
  dispose(): void;
};

function mountUi(options: {
  root: Document; // DOM 查询与 UI 节点归属
  initialState: EngineState;
  bindings: UiBindings;
  onError?: (error: EngineErrorInfo) => void;
}): UiController;

type InteractionOptions = {
  root: Document; // DOM 查询、HUD 判断及 defaultView 来源；不是监听目标
  canvas: HTMLCanvasElement; // 必须与 EngineOptions.canvas 为同一元素
  engine: EngineController;
  initialState: EngineState;
  onEvent?: (event: InteractionEvent) => void;
  onError?: (error: EngineErrorInfo) => void;
};

function mountInteraction(options: InteractionOptions): InteractionController;
```

- `root` 统一表示页面 Document。`mountInteraction` 从 `root.defaultView` 得到唯一的窗口监听目标 `inputTarget: Window`，不在 Document 上额外绑定同类输入事件；UI 节点仅在 root 中查询，OrbitControls 仍绑定 canvas。
- 要求 `root.defaultView !== null` 且 `canvas.ownerDocument === root`，main 保证它与引擎使用同一 canvas；不满足时挂载同步抛 `INVALID_ARGUMENT`，不遗留监听器。当前契约只支持现有全视口 canvas，不引入容器偏移坐标。
- interaction 在 inputTarget 上以捕获阶段监听 touchstart/move/end/cancel、pointerdown/up/cancel、keydown 和 blur；mousemove 保留窗口采样。鼠标、笔和触控不重复生成一次语义动作：触控移动只走 touch 路径，Pointer Events 用于点击候选和取消；继续跳过有触控合成标记的 mousemove。
- touch 监听器保持 passive，不伪造触控事件、不调用 OrbitControls 的私有处理函数。仲裁必须先于 canvas 上的原生事件处理完成；由 controls 自己处理其拥有的原生事件及 preventDefault。
- 新触控/点击候选以及新增的场景命令输入，在捕获阶段先检查 `event.composedPath()`（不支持时检查 target/祖先）是否包含 `.hud-controls` 或 `#btn-restore-ui`；命中后只跳过场景动作，不调用 `stopPropagation()`/`preventDefault()`，确保按钮点击、焦点和浏览器默认操作正常。抬起落在 HUD 不算点击。现有源码已对触控/pointer 的这些节点作排除；统一捕获阶段隔离属于拟议扩展。窗口 mousemove 的星尘采样是否跳过 HUD，沿用原实现，不扩大到新规则。
- 新增的全局快捷键仅在焦点不位于 HUD 控件、button/input/select/textarea 或 contenteditable 元素时响应；键盘焦点隔离是迁移验收要求，不是当前源码已具备的行为。
- 保留 `index.html` 的 `viewport-fit=cover` 和 `env(safe-area-inset-*)` HUD 布局；验收需检查 `#btn-restore-ui` 在 UI 隐藏状态下仍可触达且安全区内可见。不得为布局迁移删除或覆盖这些声明。
- main 先创建 engine，再以 `getState()` 的快照挂载 UI 和 interaction，最后 `start()`。每个 state 事件按相同快照转给两者；Toast 请求交给 UI；不逐帧同步状态，也不让 UI/interaction 读写粒子数组或 controls 实例。`setState()` 仅在 touchMode/lifecycle 相关变化时仲裁，不能因 orbitEnabled 状态回传形成调用循环。
- UI 缺少必需节点时，`mountUi` 抛 `UiInitializationError` 并移除已绑定监听器。main 处理挂载失败和已创建模块的清理。正常卸载顺序为 interaction、UI、engine；各自 dispose 幂等，卸载后忽略已排队的 UI 回调。

### 智能触控、取消与 OrbitControls 控制权（已确认）
源码事实：应用 touch 监听器在 window 冒泡阶段，晚于 canvas 上的 OrbitControls；内嵌 r128 默认单指 ROTATE、双指 DOLLY_PAN（缩放/平移），没有应用级 pointercancel/touchcancel 清理。源码虽有“双指缩放/旋转”注释，不能据此把默认双指配置改成 DOLLY_ROTATE。以下捕获仲裁和取消规则纳入已确认契约，运行细节仍须实现测试。

| 输入阶段 | interaction 的动作 | OrbitControls 门禁 |
|---|---|---|
| 无活动触控 | smart 模式待命；locked 模式单指全屏互动 | smart=true；locked=false |
| 首个单指 touchstart | smart 用 hitTest：tree 归粒子互动，outside/none 归 Orbit；locked 归粒子互动 | 粒子拥有时 false；Orbit 拥有时 true；须在该原生事件到达 canvas 前设置 |
| 单指 touchmove | 沿用 touchstart 的归属，不因划过树边界切换；粒子拥有时才炸裂/采集画圈 | 保持当前归属 |
| 第二指 touchstart | 两模式都交给 Orbit；终止单指画圈并使本次点击候选失效 | 在 canvas 处理该事件前启用，保留 r128 的 DOLLY_PAN |
| 双指降为单指 | 本轮不重新进入粒子互动，不产生点击；让 r128 的 touchend 结束其内部手势 | 保持 true 到触点全部离开；不合成新的 touchstart 强行续接 |
| 全部触点正常离开 | 清除活动会话/候选，下一次单指才重新判区 | 回到模式待命门禁；保留正常结束的阻尼行为 |
| pointercancel / touchcancel / 窗口 blur | 幂等取消本会话：清点击候选、触点/画圈缓存并调用 cancelOrbitGesture | 不把取消当点击、音乐计数或烟花触发；有残余触点则暂停两类动作直到全部离开，再回模式待命门禁 |
| 模式在手势中切换 | 取消旧会话并清理 Orbit 状态，当前残余触点不继续互动；新模式用于下一完整手势 | 有残余触点先禁用；全部离开后按新模式待命 |

- `setTouchMode` 更新偏好并同步发 state；`setOrbitEnabled` 只设置本轮实际门禁，不更改偏好，重复相同设置不发新 state。模式通知和触点计数必须由同一 interaction 会话状态统一仲裁，避免按钮与手势互相写回。
- `cancelOrbitGesture()` 是新增的引擎适配层草案，不是 r128 已有 API。引擎负责清掉内部拖拽/触控状态、临时 document 监听器和取消手势的残留增量；保持当前相机/target 及控制参数，不调用会恢复初始构图的 controls.reset()。适配层可使用 dispose 后重建 controls 的方式实现，不能修改内嵌第三方库。单纯赋值 controls.enabled=false 不算完成取消。
- blur 后可能不再收到 touchend：清空活动 ID，下一次原生 touchstart/pointerdown 建立新会话，不无限等待旧触点。pointercancel/touchcancel 若仍有可观测的剩余触点，则等该会话结束再重新判区。`cancelOrbitGesture()` 保持当前门禁，取消方随后按会话状态调用 setOrbitEnabled。
- pointer 点击候选按 pointerId 关联；多指会话或取消后全部失效，重复的 pointercancel/touchcancel 不重复调用业务动作。正常单指/鼠标点击仍用源码的抬起位移 <8 CSS px，不追加新的时间限制。
- engine 进入 failed/disposed 时已经禁止 controls；interaction 收到 state 只清本地会话，不再调用已失效的引擎命令。interaction 独立卸载且引擎仍存活时，应先取消活动手势并恢复待命门禁，再移除自己的监听器。
- 验收需覆盖树上/空白单指、单指转双指、双指减为单指、两模式的双指、取消后再按下、HUD、模式中途切换和 blur。事件先后及取消细节以浏览器人工验证为准，不声称已完成运行验证。

### 引擎方法、坐标与烟花（已确认，D1 取值待补录）
- `createEngine` 同步创建资源，初始状态为 created、autoHeal=true、touchMode=smart、orbitEnabled=true；有 BGM 元素则 music={desiredEnabled:false,status:'paused'}，否则 status=unavailable。失败抛 EngineError，清理半成品，工厂未返回控制器时不调用 onEvent。
- `start()` 仅从 created 进入 running、启动一条 RAF 并发 state；running 下重复调用幂等。disposed 后的 `getState()` 和重复 `dispose()` 行为也需要按下方待决项共同确认。
- **批准内容待补录 D1：**`dispose()` 完成后再调用普通同步/查询方法，究竟无副作用 no-op（Promise 仍按该方法约定的返回类型结算），还是以 `ENGINE_DISPOSED` 同步抛错、异步 reject？两种方案不得混用。需同时明确 `getState()` 是否仍可读、重复 `dispose()` 是否仍幂等；实现前 Codex 与 Antigravity 必须在同一版本明确选定。`ENGINE_DISPOSED` 仅在双方选择异常方案后加入错误码。此处保留两种原审阅选项，待负责人补录批准的最终选择，不代表重开审批。
- 在 D1 最终取值补录前不得依赖 disposed 后调用任何引擎命令；disposed 生命周期仍阻止资源和回调恢复。failed 下命令的 `ENGINE_FAILED` 规则保持不变。
- `resize(size)` 接收视口 CSS px 和有限正 DPR；DPR 最终不超过 2.5。零/负/非有限尺寸抛 INVALID_ARGUMENT，不修改相机或渲染尺寸；零尺寸忽略方案需另提变更。
- `hitTest(sample)` 无副作用；与经过 (0,1,0)、法线为相机方向的平面求交，平面并非固定水平 y=1。交点在树区外为 outside，射线不相交为 none/null；树区 y=-11..14.5，u=clamp((12.2-y)/20.8,0,1)，水平半径 u*7.4+2.4；星顶距离阈值 <2.4。输入单位为视口 CSS px，内部再转世界/树局部坐标。
- `interactAt` 的 move 保持拖尾、炸裂半径 1.75/power 0.85；click 保持星顶重生或半径 3.2/power 1.18 的炸裂。effects 可同时包含 cursor-spark 和 tree-exploded，无效果返回空数组。HUD、点击识别及画圈属于 interaction。
- `launchFireworks({mode:'ambient'})` 保持原随机小烟花一枚；`surround-grand` 映射原函数无参数的三枚错时布局（2026-11-27 负责人 A3 要求明确保留）；画圈中心不用于发射，源代码的 0/150/300ms、布点、随机范围和回收保持不变。
- 原私有 `launchBackgroundFirework(targetX,targetY,sizeMode,customZ)` 支持单枚位置参数：targetX 夹到 [-24,24]，targetY 夹到 [5,19]，customZ 为原样使用的深度；省略值走原随机规则。xPos 是升空基准，实际绽放 x 还含原有摆动偏移，不承诺精确落在指定 apex。
- v0.2 的“grand target 为整组锚点”没有源码依据，本轮撤回该设计。FireworkRequest 不接收 target；传入时视为 INVALID_ARGUMENT，不静默忽略。不删除私有单枚定位能力；若将来 UI 需要公开它，须独立提案并经双方确认，不纳入本次行为等价迁移。

### MusicState 转换与恢复（已确认）
此状态只描述 HTMLAudio BGM；Web Audio 烟花音效的可用性和 AudioContext 不与 BGM 播放状态混为一项。保留循环音轨、按钮/M 键切换、三次有效点击的一次性自动尝试及现有音效；以下状态反馈与恢复策略是已确认的迁移契约。

| 原状态/触发 | desiredEnabled / status | 结果与恢复 |
|---|---|---|
| 初始化，有 BGM 元素 | false / paused | 沿用源音轨及属性，不主动自动播放 |
| 请求 true（paused/blocked） | true / starting | 在当前用户手势调用栈立即调用 audio.play()，不先等待其他异步任务 |
| 当前有效 play() 成功 | true / playing | 发 state；MusicResult resolve 为当前快照 |
| 当前有效 play() 被策略拒绝（NotAllowedError） | true / blocked | resolve blocked 并发 state；不用 error event 重复报同一失败；按钮不显示播放中 |
| 音源/解码不受支持或缺少元素 | 请求值 / unavailable | resolve unavailable 并发变化后的 state；不影响 3D 场景 |
| 请求 false | false / paused（无可用音源时仍 unavailable） | 立即 pause，不重置 currentTime；使待播放请求过期 |
| 播放中被外部/浏览器暂停 | 保留用户期望 / paused | 按实际媒体状态发 state；不由 RAF 或 timer 自动重新播放 |
| blocked 后用户再次按音乐按钮或 M | true / starting，再按结果转换 | 即使 desiredEnabled 已为 true，也执行新尝试，不把本次操作误当关闭 |

- 音乐按钮/M 键在 playing 或 starting 时请求 false；在 paused、blocked、unavailable 时请求 true。只有 playing 显示播放中；starting 可显示等待，不提前 active。blocked 后保留恢复入口；无音源不能靠重试制造成功状态。
- 三次有效点击的计数与“已经尝试”标记由 interaction 持有；第三次在用户手势栈请求 true，成功后才提示“已播放”。被拒绝后不在后续普通点击中无限重试，仍可通过按钮/M 明确恢复；不新增自动重试任务。
- 音频控制器为每次有效请求编号，以最后一次意图为准。starting 下重复 true 共用在途请求；true→false 或新请求使旧回调过期。过期回调不得改状态、弹提示、发错误或重启音轨，其 Promise 正常结束时 resolve 当时的当前快照；若最新意图为 false 而旧播放迟到成功，立即维持暂停。
- 同步更新 desired/status 后，先发去重后的 state，再结算请求 Promise；媒体 play/pause/error 事件与 play Promise 必须汇总成一次状态转换，内容未变不重复发 state。未预期程序错误使用 Promise rejection，保留可核实的媒体状态。
- 请求播放时可在同一用户手势尝试 AudioContext.resume()；Web Audio 不可用不阻断可播放的 BGM。升空/绽放音效失败由音效控制器作为独立原因报告一次 AUDIO_CONTEXT_FAILED，不能把它伪装成 BGM 被拒绝。保留源码中 AudioContext 已创建后，BGM 暂停仍可能播放烟花音效的语义。
- 无元素的 unavailable 需重建并提供元素才能恢复；音源不受支持不自动换曲或替换资源。failed/disposed 后不得因迟到的 play Promise 恢复声音；待完成请求按生命周期取消规则结算。

### WebGL 不可恢复失败与生命周期（已确认）
源码当前没有统一失败生命周期。本节只提出迁移后的资源安全约定，不把它记为已存在功能。

- 状态路径为 created→running→failed→disposed，也允许 created→failed，以及任一存活状态→disposed。createEngine 失败不返回可用控制器；failed 不会回到 running，start 也不能重启它。恢复须由项目入口显式 dispose 后重新 createEngine，不自动重建资源或音轨。
- 对已创建控制器的不可恢复 WebGL 故障，先原子置 failed，停止/取消 RAF、背景/三连烟花任务和 controls 输入，暂停 BGM并置 desiredEnabled=false；使所有在途音频请求过期，阻止新资源/音效任务。
- 先发包含 lifecycle=failed、orbitEnabled=false 和已暂停音乐状态的 state，再发该原因唯一的 WEBGL_RUNTIME_FAILED error（recoverable=false）。即使多个底层回调报告同一故障，也只完成一次失败转换和一次 error event。
- failed 保留故障可观测性与尚待 dispose 的资源，不等于已释放完毕。main 据 state 禁用场景命令，interaction 仅清本地状态；getState/dispose 仍可用。用户明确重建前不调用其他命令。
- dispose 最终取消全部任务，移除引擎及 controls 监听器，释放几何/材质/renderer、停止音频节点并关闭自建 AudioContext；只暂停借用的 bgmAudio，不改它的 src、不删除 DOM 或全局 THREE。完成后为 disposed，发最终 state 后不再发引擎事件。
- failed/disposed 都禁止在途回调写回状态或恢复 RAF。dispose 重复调用不再次发 state。待完成 Promise 必须结算而非悬挂，按下节的单一责任边界取消。

### 异常、Promise 与 error event 的去重（已确认）
由最接近失败的模块确定错误类别；不把同一命令失败同时同步抛出、Promise reject 和发送 error event。

| 失败来源 | 唯一主要通道 | 报告与去重责任 |
|---|---|---|
| 工厂/挂载或同步命令的参数、生命周期错误 | 同步 throw；EngineError 带 id/code | 引擎不另发 error event；main 或当前调用模块捕获一次 |
| setMusicEnabled 的参数/生命周期/程序错误 | Promise reject(EngineError)，不在调用处同步 throw | 引擎不另发同因 error event；按钮路径由 UI、键盘/三击路径由 interaction 捕获一次 |
| NotAllowedError / 已知无音源 | resolve MusicResult + 去重的 state | 用 blocked/unavailable 展示可恢复状态，不再发同因 error event、不重复 Toast |
| 无对应在途请求的运行期故障 | 一个 error event；必要时先转换 state | engine/audio 是产生方，main 是唯一全局展示方；内部监听器不各自报错 |
| fatal/dispose 导致在途请求取消 | fatal 取消共用故障 id；dispose 主动卸载时 Promise 如何结算依赖双方对 disposed 后策略的决定 | 清理方必须结算 Promise；fatal 已报告时不重复展示；主动卸载不追加用户错误提示。ENGINE_DISPOSED 仅在异常方案获双方确认后使用 |
| 消费方 onEvent/onError 自身抛错 | 边界捕获，console 记录回调故障一次 | 不递归发送 error、不把展示失败当成引擎故障 |

- Promise 管理器与媒体原生 error 监听器识别同一播放尝试：已有在途命令时交给该 Promise 通道；没有在途命令时才发运行期 error event。state 只是事实快照，不另造一次错误报告。
- UI/interaction 捕获自己发起的命令 throw/rejection 后，统一通过各自 options.onError 转给 main；不再 throw、reject 或另发 InteractionEvent 重报。没有 onError 时只回退 console。main 直接调用的工厂/resize 则由 main 自己 catch；bindings 不再加第二层重复展示。
- main 的统一错误呈现入口接收 onError 与 EngineEvent.error，按 error.id 去重；UI 仅被调用 showToast/状态展示，不自己额外重复弹错。引擎为同一故障的关联通知保留 id，新一次明确重试的失败取得新 id；不能永久按 code 去重以吞掉后续独立故障。
- 非错误取消（请求被新的音乐意图替代、浏览器结束多指或输入取消）不进入错误通道。只有资源不再存活时才用生命周期 rejection；fatal 已经有全局 error、主动 dispose 已经是已知清理，不追加用户错误提示。
- 除末尾 D1 最终取值需补录外，本节签名/状态/坐标与错误通道已确认。不得把内部 createSceneEngine 私有适配层直接宣称为完整公共 EngineController。

### A0 审查事项结论
- 原生 ES Modules、内嵌 r128/OrbitControls 单对象桥接、diamondShaders.js 字符串、HTTP 运行方式已纳入基线。
- root/defaultView/canvas 归属、捕获仲裁、DOLLY_PAN、cancel/blur、2→1 等待下一完整手势已确认。
- MusicState、拒播显式恢复、最新请求优先及 BGM/音效分离已确认。
- 不增加公共 target，保留原随机三连布局和私有单枚定位；hitTest 无交点返回 none。
- viewport-fit、safe-area、恢复按钮与 HUD 事件隔离按本版验收。
- A0 已获项目负责人转述的 Antigravity 正式批准；A1 与 B1/B2 不互相等待。D1 是批准内容的记录补录，不自行重开审批或选择取值；D2 已登记为 ambient / surround-grand。

## 三、共同遵守的数据约定

### 粒子存储（引擎私有，不属于公共 API）
当前使用：
- Float32Array(count × 3)：位置、颜色、目标坐标、速度等向量。
- Float32Array(count)：尺寸、透明度、相位、闪烁速度、寿命和高度比例等标量。
- Uint8Array(count)：pState、pLit 等状态。
- BufferAttribute 名称包括 position、aColor、aSize、aAlpha、aPhase、aTwinkleSpeed。

这些数组和 BufferAttribute.needsUpdate 只由 engine/particles 模块拥有；UI 与 interaction 不得缓存或写入。

### 烟花状态（引擎私有，不属于公共 API）
当前 activeRockets 是私有数组，条目包含 rising/blooming 相位、计时、位置、运动参数和 Three.js Line/Group/Geometry/Material 引用。UI 不得依赖这些内部对象。

当前 `launchBackgroundFirework` 使用位置参数，sizeMode 字符串为 small 或 grand。跨模块 `FireworkRequest` 见上方 v0.2-r2；公共模式为 ambient/surround-grand，内部 small/grand 不变。

### 坐标约定
- DOM 输入坐标为 CSS 像素 clientX/clientY。
- Raycaster 将视口坐标转换为 NDC，再与相机朝向平面相交；粒子爆炸逻辑接收世界坐标 THREE.Vector3。
- 树粒子位置储存在 treeGroup 局部坐标中；爆炸前经 treeGroup.worldToLocal(...) 转换。
- 跨模块数据须区分屏幕 CSS 坐标、世界坐标和粒子局部坐标，不得混用。

## 已确认公共 API 登记
- 版本：v0.2-r2；登记日期：2026-11-26；关联任务：A0。
- 确认来源：项目负责人本轮明确说明「A0 已获得 Antigravity 正式批准」并授权登记；Codex 在本轮接受同版并实施 A1。未虚构独立审阅消息、签名或确认日期。
- 签名/数据结构：本文件第二节的 createEngine、EngineController、EngineOptions、EngineState、EngineEvent、FireworkRequest、PointerSample、InteractionHit/Result、MusicState/Result、mountUi/UiBindings/UiController、mountInteraction/InteractionOptions/InteractionController，以及错误结构。
- 最终决策 D1（dispose 后调用）：批准消息未附具体选择；待负责人补录 no-op 或 ENGINE_DISPOSED，以及 getState/重复 dispose 例外和在途 Promise 的结算方式。此前两个 Worktree 均未找到最终选择，已在对话请求补录。依赖该选择的公共控制器分支暂不落地。
- 最终决策 D2（烟花模式名称）：2026-11-27，项目负责人在 A3 要求中明确「保留 surround-grand 模式」，据此登记公共模式 ambient / surround-grand；内部单枚 sizeMode 仍是 small / grand，不增加公共 target。此记录来源为负责人本轮指令，不虚构额外的 Antigravity 确认消息。
- B1/B2 可按已确认的签名和数据结构并行开发并使用各自测试替身；D1 相关分支待取值补录，D2 已登记，不能让 A1 的内部实现成为隐含决策。
