[English](README.md) | [中文](README.zh.md)

# Fitness Planner

一个围绕 1,325 个动作库搭建的全栈健身训练规划器。按 身体部位 → 目标肌肉 浏览动作、观看动画演示、创建自己的训练列表、配合休息计时器记录训练组数，并追踪恢复状态、体重与力量均衡分析。支持中文、英文与西班牙语界面，动作库也内置西语名称。
[![Demo](https://fitness-planner.fit/media/demo.gif)](https://fitness-planner.fit/)

## ▶️ 在线体验

<a href="https://fitness-planner.fit/">
  <img src="https://fitness-planner.fit/media/demo.png" alt="Fitness Planner 截图" width="600">
</a>

点击链接立即体验！部署在前端页面的请求会打到运行于 [Cloudflare Worker](https://fitness-planner.myenglishnameisbennie.workers.dev/api/health) 上的 API（数据库为 Cloudflare D1）。游客可以直接浏览动作库；注册登录后即可创建训练列表、记录训练并追踪进度。

## 快速开始

### 前置要求

- Node.js（v24+）
- 可选：Cloudflare 账号 —— 仅在需要部署自己的 API 或连接远程 D1 数据库时需要

### 安装

```bash
npm install
npm run fetch:data        # 下载数据集 + 动作媒体文件到 public/ 和 server/data/
npm run db:gen           # 从数据集生成 server/sql/generated/seed.sql
npm run db:schema:local  # 创建本地（Miniflare）D1 表结构
npm run db:data:local    # 导入种子数据
npm run db:test:gen      # 重新生成 server/sql/generated/test-data.sql（日期相对当天计算）
npm run db:test:local    # 导入测试数据（六个月训练历程，4 个近期会话）
npm run dev              # Vite（网页端，:5173）+ wrangler dev --local（API，:8787）
```

打开 `http://localhost:5173`，完全离线可用。

> `server/data/` 和 `server/sql/generated/` 按设计被 gitignore —— 新 clone 的仓库通过 `npm run fetch:data`、`npm run db:gen` 和 `npm run db:test:gen` 重新生成。人工整理的本地化动作名保存在已跟踪的 `server/curated/` 中。登录功能还需要 `JWT_SECRET`：本地开发请在 `server/.dev.vars`（已 gitignore）中配置，例如 `JWT_SECRET=任意长随机字符串`。

本地开发的所有配置项均可省略（模板见 `.env.example`）：

| 变量 | 说明 |
| --- | --- |
| `VITE_API_BASE` | 前端部署在其他域名（如 GitHub Pages）时的 Worker API 绝对地址；同源部署可省略 |
| `VITE_BASE` | 应用被托管的基础路径 —— 默认 `/`，GitHub Pages 项目页为 `/<仓库名>/`（由部署工作流自动设置） |
| `CORS_ORIGIN` | Worker 允许调用 API 的精确来源，逗号分隔 —— 绝不使用 `*` |
| `PUBLIC_API_ORIGIN` | 受信任的 Worker 地址，用于生成上传媒体链接及默认封面主机 |
| `GIF_COVER_HOSTS` | `/api/gif-cover` 允许抓取的额外主机（逗号分隔） |
| `SESSION_SAME_SITE` / `COOKIE_SECURE` | Cookie 策略 —— 同站用 `Lax`，跨站用 `None`（追加 `Secure; Partitioned`，即 CHIPS）；`COOKIE_SECURE=off` 仅限本地 http 开发 |
| `API_TARGET` | Vite 开发代理 `/api` 的目标 —— 默认指向本地 wrangler 开发服务器（`http://localhost:8787`） |
| `RESEND_API_KEY` | 月报邮件（Resend）的 Worker 密钥，绝不使用 `VITE_*` 变量 |
| `REPORT_FROM_EMAIL` | Resend 已验证的发件地址，例如 `Fitness Planner <reports@yourdomain.com>` |
| `MONTHLY_REPORTS` | 设为 `off` 即可停用每月 1 日的月报 cron，而无需删除它 |

### 部署 Worker

```bash
npx wrangler login
npx wrangler d1 create fitness-db
#    将返回的 database_id 填入 server/wrangler.jsonc

npm run db:schema:remote
npm run db:data:remote

# 本次改动之前建好的数据库用迁移即可，不必重置表结构：
npm run db:migrate:remote   # 0001_pk_throw.sql
npx wrangler d1 execute fitness-db --config server/wrangler.jsonc \
  --remote --file=server/sql/migrations/0002_points_shop.sql

npx wrangler secret put JWT_SECRET --config server/wrangler.jsonc
# 月报（每月 1 日 01:00 UTC）—— 两个都是 Worker 密钥：
npx wrangler secret put RESEND_API_KEY --config server/wrangler.jsonc
npx wrangler secret put REPORT_FROM_EMAIL --config server/wrangler.jsonc
npm run deploy                     # 构建前端，并把整套应用部署为一个 Worker
```

该 Worker 将前端产物、全部媒体和 API 部署在同一域名下（`nodejs_compat` + SPA 回退的静态资源）。月报 cron 在每月 1 日 01:00 UTC 运行，用每位注册用户自己的界面语言发送其上个月的训练统计（训练次数、训练天数、组数、次数、总容量、估算消耗、体重变化、连续天数）；发送记录写入 `monthly_report_log`，因此 cron 重试不会重复发送同一个月，未配置上面两个密钥时该任务直接跳过。也可以只运行网页端：

```bash
npm run dev:web   # 仅 Vite —— /api 走代理（默认本地 Worker，设置了 API_TARGET 则代理到已部署的 Worker）
npm run dev:api   # 仅 wrangler dev --local（端口 8787）
```

### 将前端部署到 GitHub Pages

GitHub Pages 只能托管静态文件，因此 API 继续留在 Cloudflare Workers 上：

1. 先部署 Worker（见上一步），记下它的地址，例如 `https://fitness-planner.<你的子域>.workers.dev`。
2. 将仓库推送到 GitHub，并添加一个名为 `VITE_API_BASE` 的仓库**变量**，值为该 Worker 地址。
3. 在 **Settings → Pages** 中将 Source 设为 **"GitHub Actions"**。
4. 推送到 `main` 分支。[部署工作流](.github/workflows/deploy-pages.yml) 会从域名根构建（base 为 `/`，即 `vite.config.ts` 的默认值）并带上 `VITE_API_BASE`，然后发布 `dist/`。`public/CNAME` 会在每次部署时固定自定义域名；若改用 `https://<用户>.github.io/<仓库>/` 项目站点，则需要 `VITE_BASE=/<仓库名>/`。

跨域请求要求 Worker 上配置精确的 `CORS_ORIGIN` 白名单（逗号分隔的多个来源、禁止通配符 —— 浏览器发送的 `Origin` 不带路径；本仓库同时列出了 `https://gotham-citizen.github.io` 和 `https://fitness-planner.fit`），并把 `SESSION_SAME_SITE=None`、将 `PUBLIC_API_ORIGIN` 设为 Worker 地址。浏览器请求会携带凭证，并在 `X-CSRF-Token` 中回传 `/api/auth/csrf` 下发的令牌。跨站 Cookie 会以 `SameSite=None; Secure; Partitioned`（CHIPS）下发，使浏览器在 GitHub Pages → Worker 之间保留它们。修改上述任一变量后**必须重新部署 Worker** —— Pages 工作流只构建前端。若登录仍返回 `CSRF token missing or invalid`，请在 DevTools 中确认 `fitplan_csrf` 已保存并随登录请求一起发送。

### 生产构建

```bash
npm run build
npm run preview
```

## 功能特性

- **1,325 个动作的动作库** —— 按 身体部位 → 目标肌肉 → 动作 逐级浏览，附循环播放的 GIF 演示、缩略图、器械、目标/主要/次要肌肉和分步讲解
- **支持中文的搜索** —— 同时匹配英文、中文或拼音（输入 `wo tui` 即可找到 腿部 动作）；搜索框做了 IME 安全处理，拼音输入过程中不会误触发
- **预设训练计划** —— 共 147 个：41 个科学依据扎实的编排（负荷/组数/间歇/频率遵循 ACSM 立场声明），另含 106 个为「目标 × 器械 × 重点部位」空白组合自动生成的补充计划，按目标（力量、增肌、减脂塑形、耐力）、器械（健身房/哑铃/徒手/弹力带）与重点部位分组；可在动作库的 **计划** 标签页按目标/器械/肌群筛选并搜索
- **训练目标问卷** —— 注册完成后立刻询问（可跳过），并可随时在 账号 → 目标与计划 中重新填写；答案（目标、经验、每周天数、器械、重点部位、单次时长）驱动计划标签页的推荐，也可自动生成每周训练计划——每个训练日一个训练清单，训练时直接显示计划组数与次数
- **每周计划排程** — 账号 → 排程 提供两种模式：**固定**（为每周几指定具体列表）或 **轮换**（有序的训练/休息列表自动循环）；当天激活的列表会在首页和开始训练入口自动浮现
- **器械浏览** —— 23 张实拍卡片（每种器械一张 PNG，位于 `public/equipment/`，"其他"固定在末尾），点击进入该器械的动作列表；可按数量、A→Z 或难度排序
- **自定义动作** —— 创建、编辑、删除自己的动作（名称、分类、目标肌肉、器械）；自动并入动作库，仅对你的账号可见；可上传自定义 GIF（base64 编码，原始文件上限 1.4 MB 以适配 D1 2 MB 行限制）或粘贴 GIF 链接；讲解文字支持中文、英文与西班牙语
- **账号体系** —— 邮箱 + 密码注册/登录（Cookie 中的 JWT 会话）；个人资料含昵称、性别、体重+体重单位（kg/lb）、训练/组重量通用单位（kg/lb）、力度量表、计时器提醒设置和界面语言
- **训练列表** —— 命名列表，支持添加/移除动作、逐动作休息计时配置、重命名和删除；大小写不敏感的重复名检测；编辑列表时可拖拽调整动作顺序
- **实时训练** —— 从任意列表开始训练；逐组记录次数、重量、kg/lb 和力度；可编辑或删除某组；**结束训练** 时拦截"有重量但没填次数"的组
- **RIR / RPE 力度记录** —— 组可按 RIR（0–4，0 = 力竭）或 RPE（6–10，10 = 力竭）评分；平均值、正式组划分和每周力度统计设有最低评分数门槛；逐组保存所用量表，旧数据也能正确渲染
- **休息计时器** —— 逐动作休息配置，支持声音（哔声 / 钟声 / 铃声）、振动和闪光提醒，全部可在 账户 → 计时器提醒 中设置
- **训练总结** —— 结束后展示逐动作的组数统计与段位进阶（坚韧 → 王者，以 StrengthLevel 全社区 1RM 均值校准），并与你之前的训练对比
- **体积与热量对比图片** —— 每个体积或消耗热量档位一张图片（`<slug>.<ext>` 放入 `public/comparisons/`，支持 `.png`/`.jpg`/`.jpeg`/`.webp`/`.gif`）；总结页显示达到的最高档位对应图片，缺图时仅显示文字
- **训练量趣味对比** —— 单次训练总量（Σ 次数 × 公斤）映射为趣味物体（一台马桶 → 2×一辆校车），显示在总结与日志中
- **单列表历史** —— 回看任意一次历史训练的总结；可删除单次记录或清空整个列表的历史
- **训练日志** —— 按天记录、按列表筛选，含个人记录（卡片 + 完整页面），另有体重打卡、趋势曲线和目标体重
- **连续打卡** —— 日志中的连续打卡卡片与训练结束后的完整页面展示连续训练周数、累计训练天数、每周打卡和下一个里程碑
- **肌肉均衡** —— 已练/未练肌肉地图，以及 **结构均衡**：你的估算 1RM（Epley 类公式）对照按体重折算的力量标准，区分性别
- **恢复追踪** —— 根据近期训练计算每个目标肌肉的恢复、训练疲劳与保留力量状态，展示在训练页
- **最近肌肉** —— 最近浏览/训练过的目标会重新出现在动作库的"最近"标签里，并标注"尚未探索"
- **体重追踪** —— 打卡记录、趋势图、目标体重、单位切换（kg/lbs）；最新打卡自动同步到个人资料
- **好友** —— 按邮箱或好友码查找、收发与同意好友请求、删除好友；面对面时用邀请链接或二维码添加训练伙伴（`qrcode` 生成、`jsqr` 从摄像头或相册图片识别）；待处理请求与新邀请会实时出现在头部徽标上
- **PK 对战** —— 向好友发起对战，双方提议与反提议动作、准备，然后各自训练并对比；分数由**服务端**根据你记录的训练组对照段位基准计算，客户端无法上报没练出来的成绩（详见 [`docs/pk-scoring.md`](docs/pk-scoring.md)）
- **积分商店** —— 训练赚积分（当天首次训练 20 分、每项个人记录 5 分、打开商店 1 分），用来兑换投掷道具（鸡蛋 2、番茄 3、卷心菜 5、玫瑰 5）；每一笔变化都是 `point_events` 中一条只追加的记录
- **投掷** —— 向已是好友的人扔出 1–10 个已兑换的道具；道具横跨界面飞出、命中爆开，并停在对方的收件箱里等待开启 —— 兑换进行中只有被点的那张卡片处于忙碌状态
- **梗模式** —— 训练结束与升段后可选的猫/狗反应页，可在注册时或 账号 → 偏好 中选择；关闭后缺席日只显示文字提醒
- **实时更新** —— 一个 Durable Object 房间配合短时 websocket ticket，把好友请求、PK 邀请与进度、投掷和积分变化推送给双方，无需轮询
- **三语、主题、响应式** —— 中文 / English / Español 界面（浏览器检测，登录后跟随账号设置），动作库内置人工整理的西语名称、预设计划文案也已本地化；六套主题（Azure、Ember、Forest、Violet、Rose、Sakura Fields）与移动端底部标签栏布局
- **无追踪、媒体本地打包** —— 种子动作库无第三方追踪器、无外部媒体 CDN，全部 GIF、缩略图和器械照片均随应用本地打包（自定义动作可选粘贴 GIF 链接，封面通过 `/api/gif-cover` 解码）

## 工作原理

1. 动作库通过 API（`/api/exercises`）加载精简列表 —— 1,325 个动作来自 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)，GIF 和缩略图全部本地打包在 `public/` 中；完整详情按需从 `/api/exercises/:id` 获取。
2. 游客可自由浏览（该接口使用可选鉴权）；登录后解锁自定义动作、训练列表和记录功能。
3. 从列表创建实时训练（`POST /api/workoutlists/:id/sessions`）；每一组都即时单独保存，因此刷新页面训练不丢，还能在训练中修改。
4. 结束训练（`PUT /api/sessions/:id/complete`）会校验各组、保存总结，并驱动日志、历史、恢复、均衡和段位等全部由客户端根据历史计算的功能。
5. 同一个 Express 应用（`server/app.ts`）既能跑在 Cloudflare Worker 上（`server/worker.ts` + D1），也能在本地运行（`wrangler dev --local` + Miniflare D1）—— 两套环境一条代码路径。

### API 参考

| 方法 | 路由 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 存活检查 |
| GET | `/api/auth/csrf` | 下发 CSRF Cookie/令牌（登录或写操作前调用） |
| POST | `/api/auth/signup` | 注册 `{ email, password, name, gender..., language..., memeMode..., questionnaire... }` —— language 为 `en`/`zh`/`es`，memeMode 为 `off`/`cat`/`dog`/`both`；可在注册时一并保存问卷答案 |
| POST | `/api/auth/login` | 登录 `{ email, password }`，会话写入 HttpOnly Cookie |
| POST | `/api/auth/logout` | 服务端撤销会话并清除 Cookie |
| GET | `/api/auth/me` | 当前用户（含问卷答案 `questionnaire`） |
| PUT | `/api/auth/questionnaire` | 保存目标问卷答案 `{ answers: { goal, experience, scheduleMode, daysPerWeek, workoutDays, restDays, equipment, focus..., sessionMinutes... } }` |
| PUT | `/api/auth/profile` | 更新 `{ email..., name..., gender..., bodyweight..., bodyweightUnit..., unit..., effortScale..., timerSound..., timerPlaySound..., timerVibrate..., timerFlash..., showMuscleBubbles..., memeMode..., theme..., language..., schedule..., plan... }` |
| DELETE | `/api/auth/me` | 注销账号 |
| GET | `/api/exercises` | 精简版动作列表（游客获得种子动作库；登录用户额外包含其自定义动作），完整详情见 `/api/exercises/:id` |
| POST | `/api/exercises` | 创建自定义动作 `{ name, category, target, equipment..., gifUrl..., instructions..., instructionSteps..., instructionsLang... }` |
| GET | `/api/exercises/:id` | 单个动作详情 |
| PUT | `/api/exercises/:id` | 更新自定义动作 `{ name..., instructions..., instructionSteps..., instructionsLang... }` |
| DELETE | `/api/exercises/:id` | 删除自定义动作（同时删除其上传的 GIF） |
| POST | `/api/media` | 上传自定义动作 GIF（原始 `image/gif` 请求体，上限 1.4 MB）→ `{ id, url }` |
| GET | `/api/media/:id` | 提供自定义动作 GIF |
| GET | `/api/gif-cover...url=…` | 将粘贴的 GIF 链接解码为缓存的 PNG 封面 |
| GET | `/api/workoutlists` | 全部训练列表及其动作 |
| POST | `/api/workoutlists` | 创建列表 `{ name, exerciseId... }`，或按预设/计划创建 `{ name, exercises: [{ exerciseId, prescribedSets..., prescribedReps..., restSecs... }] }` |
| PUT | `/api/workoutlists/:id` | 重命名列表 `{ name }` |
| DELETE | `/api/workoutlists/:id` | 删除列表（历史记录仍保留在日志中） |
| POST | `/api/workoutlists/:id/exercises` | 添加动作 `{ exerciseId, prescribedSets..., prescribedReps..., restSecs... }` |
| DELETE | `/api/workoutlists/:id/exercises/:exerciseId` | 从列表移除动作 |
| PUT | `/api/workoutlists/:id/exercises/:exerciseId` | 更新逐动作设置 `{ restSecs..., restEnabled..., rirEnabled..., prescribedSets..., prescribedReps... }` |
| PUT | `/api/workoutlists/:id/exercises/reorder` | 保存拖拽排序后的完整 `order` |
| POST | `/api/workoutlists/:id/sessions` | 开始一次训练 |
| GET | `/api/workoutlists/:id/sessions` | 单个列表的训练历史 |
| DELETE | `/api/workoutlists/:id/sessions` | 清空列表历史 |
| GET | `/api/sessions` | 你的全部训练记录（含已删除列表） |
| GET | `/api/sessions/:sessionId` | 单次训练及其组记录 |
| DELETE | `/api/sessions/:sessionId` | 删除一次训练 |
| PUT | `/api/sessions/:sessionId/complete` | 校验并结束训练 |
| PUT | `/api/sessions/:sessionId/bodyweight` | 训练中记录体重 |
| POST | `/api/sessions/:sessionId/sets` | 记录一组 `{ exerciseId, setNumber, reps, weight, weightUnit, rir, effortScale }` |
| PUT | `/api/sessions/:sessionId/sets/:setId` | 修改一组 |
| DELETE | `/api/sessions/:sessionId/sets/:setId` | 删除一组 |
| GET | `/api/bodyweight` | 体重打卡历史 |
| POST | `/api/bodyweight` | 记录体重 `{ weight, unit, loggedAt }` |
| DELETE | `/api/bodyweight/:id` | 删除一条体重记录 |
| PUT | `/api/bodyweight/goal` | 设置目标体重 |
| GET | `/api/friends` | 已通过的好友，以及待处理的收/发请求 |
| GET | `/api/friends/lookup...email=…` / `...code=…` | 发请求前按邮箱或好友二维码码返回资料卡 |
| POST | `/api/friends/requests` | 发送好友请求 `{ email }` 或 `{ code }` |
| POST | `/api/friends/requests/:id/accept` | 同意收到的请求 |
| DELETE | `/api/friends/requests/:id` | 拒绝收到的请求，或撤回自己发出的请求 |
| DELETE | `/api/friends/:id` | 删除好友 |
| POST | `/api/pk/matches` | 向好友发起对战 `{ friendId }` |
| GET | `/api/pk/matches` | 你的对战列表（进行中 + 已结束） |
| GET | `/api/pk/matches/:id` | 单场对战：参与者、动作提议与比分 |
| DELETE | `/api/pk/matches/:id` | 从双方的记录中移除已结束的对战 |
| POST | `/api/pk/matches/:id/respond` | 同意或拒绝对战邀请 `{ accept }` |
| POST | `/api/pk/matches/:id/cancel` | 取消自己发起的对战 |
| POST | `/api/pk/matches/:id/exercises` | 提议一个动作 `{ exerciseId }` |
| POST | `/api/pk/matches/:id/exercises/:proposalId/respond` | 通过或驳回提议 `{ approve }` |
| POST | `/api/pk/matches/:id/ready` | 将自己标记为已准备；双方都准备后开赛 |
| POST | `/api/pk/matches/:id/finish` | 提交已结束的训练 `{ sessionId }` —— 由服务端计分 |
| POST | `/api/throws` | 向好友投掷 `{ toUserId, type, count, source..., matchId... }`，消耗库存 |
| GET | `/api/throws/inbox` | 待开启的投掷 |
| POST | `/api/throws/:id/played` | 标记一次投掷已开启 |
| GET | `/api/points` | 积分余额、投掷库存与商店价格 |
| POST | `/api/points/redeem` | 兑换道具 `{ type }` |
| GET | `/api/realtime/ticket...room=…` | 用于 `/api/realtime` websocket 升级的短时 ticket |

## 技术栈

### 前端

- **React 19** —— UI 组件与 hooks
- **Vite** —— 开发服务器、代理与构建工具
- **TypeScript** —— 前端与服务端 API 全部为 `.ts`/`.tsx`，处于 `strict` 下（含 `noImplicitAny`），CI 跑 `npm run typecheck`；应用、Vite 配置与 `server/`+`shared/` 各有独立 tsconfig，`src/`、`shared/`、`server/` 下所有模块均为 TypeScript
- **i18next + react-i18next** —— 完整的国际化方案（`en`/`zh`/`es`），含浏览器语言检测与按账号记忆语言；翻译文件位于 `src/utils/locales/{en,zh,es}/`（按命名空间拆分，由 `translation.ts` 合并）
- **pinyin-pro** —— 拼音转换，使中文搜索也能匹配输入的拼音
- **qrcode + jsqr** —— 生成好友邀请二维码，并从摄像头或相册图片中扫识别
- **原子化组件架构** —— `src/components/` 按 atoms → molecules → organisms → templates 分层，每层提供桶文件 `index.ts`
- **原生 CSS** —— 组件样式随组件就近存放，全局令牌/主题在 `src/styles/`（由 `src/index.css` 级联加载）
- **ESLint flat 配置** —— import 排序、React hooks、refresh 与 simple-import-sort 规则

### 后端 / 基础设施

- **Express 5** —— API 路由，通过 `server/worker.ts` 运行在 Cloudflare Workers（`nodejs_compat`）上
- **Cloudflare D1**（SQLite）—— 动作、自定义动作、用户、训练列表、训练记录、组数、体重打卡、好友关系、PK 对战、投掷与积分流水（`server/sql/schema.sql`，迁移见 `server/sql/migrations/`）
- **jose** —— JWT 签发/校验（HS256），密钥仅保存在服务端
- **Web Crypto PBKDF2** —— 密码哈希（10 万次迭代，SHA-256，每用户独立盐值）
- **imagescript** —— 将粘贴的 GIF 链接解码为缓存的 PNG 封面（`/api/gif-cover`）
- **Cloudflare Durable Objects** —— 一个 `RealtimeRoom` 类（绑定 `PK_REALTIME`，迁移 tag `v1-pk-realtime`）把 PK、投掷和好友事件分发到用户房间与对战房间；浏览器用短时 `/api/realtime/ticket` 完成升级
- **Resend** —— 由 Worker 发送月报邮件；缺少 `RESEND_API_KEY` / `REPORT_FROM_EMAIL` 时 cron 会直接跳过
- **Cron 定时任务** —— `0 3 * * 1` 每周示例数据重置与 `0 1 1 * *` 月报，按 `controller.cron` 分支
- **Wrangler** —— Workers/D1 命令行工具，用于本地开发（Miniflare）与部署（`^4.170.0`）
- **GitHub Actions** —— CI/CD 流水线，构建并部署到 GitHub Pages

## 项目结构

```
├── index.html                       # HTML 外壳
├── vite.config.ts                   # Vite 配置（/api 开发代理、VITE_BASE）
├── eslint.config.js                 # ESLint flat 配置
├── .env.example                     # 可选 .env 配置模板
├── docs/
│   └── pk-scoring.md                # PK 计分规则（服务端）
├── .github/workflows/
│   └── deploy-pages.yml             # GitHub Actions：构建并部署到 Pages
├── public/                          # 原样托管的静态媒体
│   ├── images/                      # 1,325 张动作缩略图
│   ├── videos/                      # 1,325 个动作 GIF 演示
│   ├── equipment/                   # 器械卡片照片（<slug>.png，共 23 张卡片）
│   ├── comparisons/                 # 体积/热量对比图片（<slug>.<ext>，共 28 档）
│   ├── icons.svg                    # 内联 SVG 精灵图供 UI 图标使用
│   └── favicon.svg
├── media/                           # README 演示素材（demo.gif / demo.png / demo.mp4）
├── scripts/
│   ├── download-assets.mjs          # 下载数据集 + 媒体到 public/ 和 server/data/
│   ├── generate-seed.mjs            # 生成 server/sql/generated/seed.sql（补充拼音、中文名、西班牙语名、难度）
│   ├── generate-test-data.mjs       # 生成 server/sql/generated/test-data.sql（生成文件，已 gitignore）
│   └── create-permanent-test-data.mjs # 把该测试数据转为远程 QA 账号（perm-* id，不含 DELETE）
├── shared/                          # 客户端与服务端共用模块
│   ├── normalize.ts                 # 力度量表 / 语言 / 单位归一化
│   ├── equipment.ts                 # 客户端与服务端共用的器械 slug/卡片
│   ├── setRules.ts                  # 组有效性规则（有重量无次数等）
│   ├── calories.ts                  # 训练总结与日志共用的热量估算
│   └── types.ts                     # 跨客户端/服务端边界的类型
├── server/
│   ├── app.ts                       # Express 应用：CORS、鉴权、全部 API 路由
│   ├── worker.ts                    # Cloudflare Workers 入口
│   ├── db.ts                        # D1 数据访问层（用户、动作、列表、训练、体重、好友、PK、投掷、积分）
│   ├── realtime.ts                  # RealtimeRoom Durable Object + websocket ticket 升级
│   ├── pkScoring.ts                 # 服务端 PK 计分（对照段位基准）
│   ├── email.ts                     # 月报的 Resend 客户端
│   ├── reporting.ts                 # 月报聚合 + monthly_report_log 去重
│   ├── auth.ts                      # PBKDF2 哈希 + JWT 签发/校验（jose）
│   ├── authMiddleware.ts            # requireAuth / optionalAuth 鉴权中间件
│   ├── cookies.ts                   # Cookie 解析/序列化 + CSRF Cookie 策略
│   ├── ssrf.ts                      # GIF 封面抓取白名单 + 逐跳重定向校验
│   ├── validate.ts                  # 邮箱 / 性别 / 数字校验
│   ├── curated/                     # 已跟踪的人工本地化动作名（exercise-names-es.json）
│   ├── sql/
│   │   ├── schema.sql               # D1 表结构（破坏性重置 —— 仅用于全新数据库）
│   │   ├── migrations/              # 0001_pk_throw.sql + 0002_points_shop.sql（用于已有数据库）
│   │   └── generated/               # 生成的 seed.sql + test-data.sql + permanent-test-data.sql（已 gitignore）
│   ├── wrangler.jsonc               # Worker 配置（静态资源、D1 绑定、nodejs_compat）
│   ├── .dev.vars                    # 本地密钥（gitignored）—— JWT_SECRET
│   └── data/                        # 生成的数据集与中文名（gitignored）
└── src/
    ├── main.tsx                     # React 挂载入口
    ├── index.css                     # 全局样式表：按顺序导入 styles/ 级联
    ├── styles/                      # base、tokens、themes、typography、gestures、overlays、utilities（wheel-sheet.css）
    ├── app/                         # 轻量页面壳 —— 每个视图一个文件夹
    │   ├── App.tsx                  # 组合根：外壳布局 + 加载门
    │   ├── AppView/                 # 视图 key → 渲染器映射（appViewProps + viewRenderers）
    │   ├── AppOverlays.tsx          # 从 App 拆出的遮罩层（对话框、吐司、投掷效果）
    │   ├── appViews.ts              # 视图元数据：层级、各视图标记与 tab 映射
    │   ├── useAppRuntime.ts         # 状态/数据编排（鉴权、动作库、列表、训练、社交）
    │   ├── useAppFlows.ts           # 训练/社交流程、离开守卫与 PK
    │   ├── useAppRouting.ts         # 视图栈、滑动标签与页面转场
    │   ├── HomePage/                # 今日卡片（排程）+ 搜索入口 + 未训练提醒
    │   ├── PlannerPage/             # 动作库浏览 + 计划标签页（层级 / 搜索 / 器械）；
    │   │                            #   PlannerMain / PlannerToolbar / PlannerModeTabs + plannerFilters
    │   ├── WorkoutsPage/            # 训练列表 + 恢复面板
    │   ├── SessionPage/             # 实时训练记录
    │   ├── SummaryPage/             # 训练后总结（段位、历史最佳、训练量对比）
    │   ├── HistoryPage/             # 单列表训练历史
    │   ├── WorkoutHistoryPage/      # 全部训练记录视图
    │   ├── JournalPage/             # 按天日志 + 体重卡片
    │   ├── PersonalRecordsPage/     # 完整的个人记录页
    │   ├── StreakPage/              # 连续打卡详情（训练结束后或从日志进入）
    │   ├── BalancePage/             # 肌肉均衡 + 结构均衡
    │   ├── PlanSchedulePage/        # 每周计划排程编辑器
    │   ├── AccountPage/             # 个人资料设置（问卷、排程、计时器提醒）
    │   ├── AuthPage/                # 登录 / 注册（含新用户问卷引导）
    │   ├── TimerAlertsPage/         # 休息计时器提醒设置
    │   ├── FriendsPage/             # 好友、请求、PK 邀请、投掷收件箱
    │   ├── AddFriendPage/           # 邮箱 / 好友码 / 二维码 添加好友流程
    │   ├── PkPage/                  # PK 对战：动作提议、准备、实时进度
    │   ├── PkHistoryPage/           # 进行中与历史 PK 对战
    │   ├── PkResultPage/            # 对战结果拆解（服务端计分）
    │   └── PointsShopPage/          # 积分余额、商店与投掷库存
    ├── components/
    │   ├── atoms/                   # 单一职责 UI（Button、TextInput、LineChart、
    │   │                            #   EquipmentImage、MemeMedia、SegmentedToggle、SegSelection、PagePush、Toast 等）
    │   ├── molecules/               # 原子组合（SearchBar、RestTimer、ExerciseBrowser、
    │   │                            #   CustomExerciseForm、MuscleBodyMap、WeighInsModal、QrScanner、
    │   │                            #   FriendRow、ThrowItemButtons 等）
    │   ├── organisms/               # 完整视图（ExerciseLibrary、MovementDetail、
    │   │                            #   WorkoutSessionView、StructuralBalance、RecoveryPanel、
    │   │                            #   FriendsView、PkMatchView、PointsShopView、ThrowHitOverlay、
    │   │                            #   ProgramsView、StreakView、MemeView、AllExercisesView、
    │   │                            #   AccountView + Account*Card/AccountPickers/useAccountEditor、
    │   │                            #   AuthView + SignupSteps/useSignupForm/authSignupConfig 等）
    │   └── templates/               # 页面骨架（AppShell、AuthTemplate、PlannerTemplate 等）
    ├── hooks/                       # 可复用 hook（抽屉、拖拽排序、滚动记忆、好友、PK、
    │                                #   实时房间、投掷、入视计数字动画等）
    ├── lib/                         # 领域逻辑（纯模块，可单元测试）
    │   ├── index.ts                 # 统一出口：客户端服务与领域辅助的单一导入面
    │   ├── api/                     # 按资源拆分的 API 客户端（client/auth/exercises/workouts/social）
    │   ├── muscles.ts               # 层级构建、搜索（英/中/拼音）、媒体地址
    │   ├── search.ts                # 拉丁字母动作搜索的容错匹配
    │   ├── exerciseIds.ts           # 预设动作名 → 动作库 id 映射
    │   ├── planGenerator.ts         # 问卷答案 -> 每周计划（每个训练日一个清单）
    │   ├── presets/                 # 预设训练库（精选 + 自动生成的补充计划）：
    │   │                            #   goals.ts、bodyParts.ts、localize.ts、coverage.ts、
    │   │                            #   strength.ts、build.ts、slim.ts、endurance.ts、focus.ts、
    │   │                            #   index.ts（解析、分组、本地化、构建载荷）
    │   ├── equipmentGroups.ts       # 器械归组（23 张卡片、"其他"桶）
    │   ├── throwItems.ts            # 投掷道具目录与单次上限（与服务端同一套规则）
    │   ├── memes.ts                 # 梗模式目录与反应生成
    │   ├── morph.ts                 # 页面切换的共享元素变形辅助
    │   ├── effort.ts                # RIR/RPE 换算 + 力度统计
    │   ├── ranks.ts                 # 坚韧→王者 段位表（StrengthLevel 校准）
    │   ├── onerm.ts                 # 1RM 估算公式（Epley、Brzycki 等）
    │   ├── personalRecords.ts       # 个人记录识别与历史
    │   ├── structuralBalance.ts     # 力量标准 vs 体重（区分性别）
    │   ├── structuralBalanceTemplates.ts # 结构均衡用的训练模板
    │   ├── recovery.ts              # 恢复、疲劳与保留力量的统一入口
    │   ├── recoveryCompute.ts       # 训练 → 逐肌肉训练量的共用辅助
    │   ├── recoveryMetrics.ts       # 衰减常量、色阶与文案标签
    │   ├── fatigue.ts               # 逐肌肉训练疲劳（36 小时半衰期模型）
    │   ├── strength.ts              # 逐肌肉保留力量与是否训练过
    │   ├── bodyweight.ts            # 体重换算 + 个人资料辅助
    │   ├── bodyweightChart.ts       # 体重趋势图数据
    │   ├── summary.ts               # 训练总结聚合 + 训练量对比
    │   ├── calories.ts              # 训练热量估算 + 食物对比阶梯
    │   ├── journal.ts               # 日志日期键 + 训练分组
    │   ├── timerAlert.ts            # 计时声音（哔/钟/铃）、振动、闪光
    │   ├── schedule.ts              # 每周计划排程（固定/轮换）归一化
    │   ├── dates.ts                 # 日期工具（周边界、格式化）
    │   ├── timeWindow.ts            # 近期时间窗辅助（恢复 / 统计）
    │   ├── muscleMap.ts             # 肌肉 → 身体部位共享映射
    │   ├── body-paths.ts            # 身体映射图用的肌肉正/背面区域路径
    │   ├── units.ts                 # kg/lbs 换算
    │   ├── storage.ts               # localStorage 辅助（主题、语言、最近）
    │   ├── recent.ts                # 最近浏览/训练肌肉追踪
    │   ├── streakFacts.ts           # 与累计训练天数挂钩的趣闻
    │   └── setValidation.ts         # 客户端组规则（镜像服务端）
    ├── types/                       # 共享领域类型
    │   ├── user.ts                  # 登录用户资料结构
    │   ├── social.ts                # 好友/查询资料结构
    │   ├── points.ts                # 积分余额与商店类型
    │   ├── throw.ts                 # 投掷道具类型
    │   ├── workout.ts               # Session、WorkoutList、体重与总结类型
    │   ├── exercise.ts              # 跨视图使用的动作库条目类型
    │   ├── pk.ts                    # PK 对战、提议与计分类型
    │   ├── i18next.d.ts             # react-i18next 的翻译键类型
    │   ├── css-vars.d.ts            # CSS 自定义属性的类型（--swipe-p 等）
    │   └── qrcode.d.ts              # `qrcode` 包的类型声明
    └── utils/
        ├── i18n.ts                  # i18next 初始化（en/zh/es）+ 语言持久化
        ├── locale.ts                # 应用语言 → Intl 区域映射
        ├── themes.ts                # 主题令牌
        ├── spring.ts                # 动效层的弹簧/插值工具
        ├── swipeMotion.ts           # 滑动面板绘制 + 滚轮手势辅助
        ├── friendInvite.ts          # 邀请链接 + 好友码载荷辅助
        ├── throwBurst.ts            # 投掷道具的命中爆开效果
        ├── throwFlight.ts           # 投掷道具的飞行轨迹
        ├── format.ts                # 数字/日期格式化
        ├── validation.ts            # 客户端表单校验
        └── locales/
            ├── en/                  # core、account、social、training、progress、library + translation.ts 合并
            ├── zh/                  # 同名文件，含肌肉/器械词典
            └── es/
```

### 架构约定

**路由（`src/app/`）** —— 每个视图都是模板与业务组件的轻量组合。`App.tsx` 是组合根；状态/数据编排在 `useAppRuntime`，训练/社交/路由流程在 `useAppFlows` 与 `useAppRouting`，遮罩层在 `AppOverlays.tsx`，视图 → 渲染器映射在 `AppView/`；路由不抓取视图专属数据，也不定义新的 UI 原语。共享 atoms 之外禁止直接写 `.primary-button` / `.ghost-button` / `.nav-button` / `.text-input` 标记（由 ESLint 强制）。上述目录树中的每个文件夹对应一个视图：

- `HomePage` —— 首页仪表盘 + 搜索入口 + 排程浮现
- `PlannerPage` —— 动作库浏览（搜索 / 目标 / 分类 / A–Z）+ 动作库侧栏，以及计划预设标签页
- `WorkoutsPage` —— 训练列表 + 恢复侧栏
- `SessionPage` —— 实时训练记录（含旧版动作库侧栏）
- `SummaryPage` —— `summary` 与 `history-summary` 两种模式
- `HistoryPage` —— 单个列表的训练历史（含旧版动作库侧栏）
- `WorkoutHistoryPage` —— 全部训练记录视图
- `JournalPage` —— 日志日历 + 体重/力度卡片
- `PersonalRecordsPage` —— 完整的个人记录页
- `StreakPage` —— 连续训练周数/累计训练天数详情（训练结束后或从日志进入）
- `BalancePage` —— `balance` 与 `structural-balance` 两种模式
- `PlanSchedulePage` —— 每周计划排程编辑器
- `AccountPage` —— 账号设置（问卷、排程、计时器提醒）
- `TimerAlertsPage` —— 计时器提醒设置
- `AuthPage` —— 登录 / 注册入口（含新用户问卷引导）
- `FriendsPage` / `AddFriendPage` —— 好友、请求、PK 邀请、投掷收件箱与添加好友流程
- `PkPage` / `PkHistoryPage` / `PkResultPage` —— 对战提议与进度、历史、服务端计分结果
- `PointsShopPage` —— 积分余额、商店与投掷库存

**模板（`src/components/templates/`）** —— 页面外壳 / 布局骨架，通过 props 与 children 提供插槽；不得抓取路由专属数据。每层通过桶文件 `index.ts` 对外暴露。

- `AppShell` —— 根外壳：header、主体、底部标签栏、浮层、错误提示；拥有 `geometric.css`
- `PlannerTemplate` —— banner + 主体 + 动作库侧栏
- `WorkoutsTemplate` —— banner + 主体 + 恢复侧栏
- `JournalTemplate` —— banner + 日志 + 统计卡片，无侧栏
- `AuthTemplate` —— banner + 单列居中内容

依赖方向单向：模板 → 业务组件 → 分子 → 原子。低层不得反向引用高层。

### 间距与布局令牌

所有间距值定义在 `src/index.css` 的 `:root` 中；组件通过就近样式表消费令牌，不写裸 `px` 间距值。

- **刻度** —— 8pt 基准 + 4px 半步（`--space-0p5` … `--space-24`），另有语义别名 `--gap-xs…xl`、`--padding-xs…lg`。
- **网格** —— 移动端 / 平板 / 桌面 4 / 8 / 12 列，`--grid-gutter: 24px`；`.container` 与 `.grid` 工具类宽上限 1200px / 1440px，左右留白 16 / 32 / 48px。
- **响应式** —— 移动优先的 `min-width` 覆盖，配对的 `-1px` 上界断点为 360/480/640/768/900/1024/1280/1440/1536px；跨宽度复用的组件优先使用容器查询。
- **节奏** —— `clamp()` 字号配无单位行高，长文本限制 `65ch`，组件内部 padding 不大于同级元素间距。
- **层叠** —— 只使用命名的 `--z-*` 令牌（header 20、tab bar 30、FAB 40、modal 50、panel 60、toast 9999 等）。

## 语言支持

未登录时，界面跟随浏览器语言。登录后切换为账号保存的语言（缓存在 `localStorage`，刷新不闪烁）；退出登录会清除缓存并回到浏览器语言。新账号默认使用注册时选择的界面语言。搜索同时匹配英文、中文和拼音。

| 语言 | UI 检测 | 搜索匹配 |
| --- | --- | --- |
| English | `navigator.language` 兜底（默认） | 英文文本 |
| 中文 | 浏览器以 `zh` 开头，或个人资料设置 | 中文字符 + 输入的拼音（`pinyin-pro`；种子库另有预计算 `name_pinyin` 列） |
| Español | 浏览器以 `es` 开头，或个人资料设置 | 英文文本（西语动作名仅用于展示） |

支持的语言统一在 `src/utils/i18n.ts` 的 `SUPPORTED_LANGUAGES` / `normalizeLanguage` 中声明；服务端在注册和资料更新时放行这些值。新增语言的方法：在 `src/utils/locales/<lang>/` 下添加按命名空间拆分的文案文件（core、account、social、training、progress、library）以及合并它们的 `translation.ts`（包含用于身体部位/器械名称的 `muscles.*` 词典），在 `src/utils/i18n.ts` 中注册，扩展 `src/utils/locale.ts` 的语言映射，并在 `server/app.ts` 的注册与资料更新接口中放行新语言值。拼音匹配仅限中文，可跳过。

## 开发工作流

### 数据流水线

1. **`npm run fetch:data`** —— 从上游数据集下载 `exercises.json` 及全部 1,325 个 GIF + 缩略图到 `public/videos/` 与 `public/images/`（保持数据集的相对路径），同时把 JSON 存到 `server/data/exercises.json`。
2. **`npm run db:gen`** —— 读取本地 JSON，合并 `server/data/exercise-names-zh.json` 中的人工中文名和 `server/curated/exercise-names-es.json` 中的人工西班牙语名，用 `pinyin-pro` 计算拼音与首字母，按确定性规则分配 1–3 难度档，输出 `server/sql/generated/seed.sql`（`exercises` 表的 `INSERT` 语句）。
3. **`npm run db:schema:local`** —— 把 D1 表结构应用到本地 Miniflare 数据库（破坏性重置）。
4. **`npm run db:data:local`** —— 导入种子数据。
5. **`npm run db:test:gen`** —— 生成确定性测试数据（`server/sql/generated/test-data.sql`，已 gitignore）：测试用户、3 个训练列表、跨六个月的 26 个会话（22 个按时间线分布 + 4 个近期）、26 条趋向 68 kg 目标的体重打卡、问卷与推/拉/腿轮换排程数据。脚本在写入前**断言**覆盖度：
   - 15 个里程碑会话按顺序命中每个对比档位，最终达到 2× 校车体积（公斤与磅阶梯一致）
   - 女性标准表覆盖全段位（坚韧 → 王者 + Unranked）
   - 分块力度设计（全未评分、旧数据硬核、简单偏向、全频段含 RPE）
   - 总体积与单动作重量单调递增（新最佳徽章持续触发）
   - 近期会话为 6–9 个本地日前（以便触发未训练提醒），且不会出现在未来
6. **`npm run db:test:local`** —— 应用测试数据（幂等：先删再插 `test-` 前缀行）。
7. **`npm run db:permanent:gen`** —— 把该测试数据改写为 `server/sql/generated/permanent-test-data.sql`（id 统一改为 `perm-` 前缀，去掉源文件中的 `DELETE`），保留一个用于远程 D1 的常驻 QA 账号；用 `npm run db:permanent:remote` 应用（登录 `permanent-test@example.com` / `123456`）。

   生成的 SQL 不提交到仓库：加载前先运行 `npm run db:gen` 和 `npm run db:test:gen`。`npm run db:schema:local/remote` 是破坏性操作 —— 它会删除所有表并重新应用 `server/sql/schema.sql`。仅对本地 Miniflare 或全新的远程 D1 使用；切勿对已有用户的远程数据库重复执行。现有数据库会在运行时补充新列，而 `es` 语言值等表结构变更通过迁移应用，而不是破坏性重置。

### 本地开发命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 并发运行 Vite（`:5173`）+ wrangler dev（`:8787`） |
| `npm run dev:web` | 仅 Vite —— `/api` 代理到本地 Worker（或 `API_TARGET`） |
| `npm run dev:api` | 仅 wrangler dev --local（`:8787`） |
| `npm run build` | 生产构建到 `dist/` |
| `npm run preview` | 预览构建产物 |
| `npm run typecheck` | 对应用、Vite 配置、server + shared 三个工程跑 `tsc --noEmit`（`typecheck:app` / `typecheck:server` 可单独跑） |
| `npm run lint` | 全项目 ESLint 检查 |
| `npm run db:test:gen` / `db:test:local` | 重新生成 / 应用本地六个月测试数据 |
| `npm run db:permanent:gen` / `db:permanent:remote` | 重新生成 / 应用远程 D1 的常驻 QA 账号 |

### 测试账号

执行 `npm run db:test:local` 后，使用以下凭据登录：

- **邮箱：** `123456@gmail.com`
- **密码：** `123456`

该账号已填好问卷（目标：增肌、经验：中级、每周 3 天、健身房、60 分钟），配置了推/拉/腿轮换排程，并拥有跨六个月的 26 个会话，覆盖全部段位与对比档位。若要在远程 D1 保留一份常驻副本，运行 `npm run db:permanent:gen` + `npm run db:permanent:remote`，会创建 `permanent-test@example.com` / `123456`，数据相同。

## 数据库结构

核心表（完整 DDL 见 `server/sql/schema.sql`）：

| 表 | 用途 |
| --- | --- |
| `users` | 身份与偏好（问卷、排程、体重、力度量表、计时器提醒、语言），以及供邮箱/二维码查找的每用户 `friend_code` |
| `exercises` | 共享种子库（`user_id` 为 NULL）+ 用户自定义动作；含中文名/西语名、拼音/首字母（搜索）、难度档与可选的粘贴 `gif_url` |
| `exercise_media` | Base64 编码的自定义 GIF（原始上限 1.4 MB） |
| `workout_lists` | 用户的命名列表；用户级唯一名（大小写不敏感） |
| `workout_list_exercises` | 列表内动作及其逐动作设置（休息、计划组数/次数、手动 `position`） |
| `workout_sessions` | 已完成会话（训练时的列表名与体重快照） |
| `workout_session_sets` | 单组记录：次数、重量、单位、RIR、effort_scale |
| `bodyweight_log` | 体重打卡历史（含单位与时间戳） |
| `friendships` | 好友关系：`pending` 请求（发起人 → 接收人）与 `accepted` 配对 |
| `monthly_report_log` | 每个用户每月一条记录，cron 重试不会重发同一月 |
| `pk_matches` | 两位好友之间的 PK：状态、选定动作、保存的结果 `{ winnerId, reason }` 与时间戳 |
| `pk_participants` | 对战成员、准备/结束状态与各自提交的训练 |
| `pk_exercise_proposals` | 等待对方通过的动作提议与反提议 |
| `throws` | 投掷记录：发送者昵称、道具类型、数量与收件人的 `played_at` |
| `realtime_tickets` | 绑定用户与房间的短时 websocket ticket（含过期时间） |
| `point_accounts` | 每个用户的当前积分余额（流水在 `point_events`） |
| `point_events` | 只追加的积分流水：每日训练、个人记录、到店奖励、兑换 |
| `user_throw_items` | 每个用户按道具类型统计的投掷库存，投掷时扣除 |

索引覆盖常见查询：按分类/目标/用户查动作、按用户查列表、按列表查会话、按会话/动作查组数、按用户+日期查体重，以及按接收人查好友关系、按用户/对战查参与者与提议、投掷收件箱与日配额查询、realtime ticket 过期、按用户+日期查积分流水。

## 安全说明

密码绝不会以明文离开服务器 —— 在 `server/auth.ts` 中使用 Web Crypto PBKDF2（10 万次迭代、SHA-256、16 字节每用户盐值）哈希。会话 JWT（由服务端 `JWT_SECRET` 签名）通过 `HttpOnly; Secure; SameSite` Cookie 下发，不再存入 `localStorage`；写操作会回传 CSRF 令牌，退出登录时递增服务端令牌版本号，使被盗 Cookie 立即失效。`CORS_ORIGIN` 必须是精确来源（禁止 `*`）；`PUBLIC_API_ORIGIN` 用于可信媒体 URL，`GIF_COVER_HOSTS` 配置允许的封面主机。同源部署（Cloudflare Pages）使用 `SameSite=Lax`；跨站前端需设置 `SESSION_SAME_SITE=None`、精确配置 CORS，并使用 `Secure; Partitioned` Cookie，避免浏览器拦截第三方 Cookie 导致会话丢失。Worker 返回 `nosniff` / `no-referrer` / 禁止嵌套响应头；前端内置 CSP、自托管字体，生产构建移除 `console` 输出。`/api/gif-cover` 仅抓取允许列表内且 DNS 解析为公网地址的主机，逐跳校验重定向并做限流。种子媒体均本地打包，无第三方追踪器。

## 扩展项目

### 向种子库添加新动作

1. 向上游 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) 提交或 fork 数据集。
2. 运行 `npm run fetch:data` 拉取更新后的 JSON + 媒体。
3. 若需中文名，在 `server/data/exercise-names-zh.json` 增加条目（键 = 动作 id，值 = 中文名）；西语名同理，加到 `server/curated/exercise-names-es.json`。
4. 运行 `npm run db:gen` → `npm run db:data:local`（或 remote）。

### 添加新预设训练

编辑 `src/lib/presets/` 下的数据文件（`strength.ts`、`build.ts`、`slim.ts`、`endurance.ts`、`focus.ts`，以及填补「目标 × 器械 × 重点部位」空白的 `coverage.ts` 动作池），遵循现有结构，重新构建即可。名称与描述采用内联 `{ en, zh, es }` 结构（见 `localize.ts`）；`goals.ts` 的元数据将目标/器械/难度映射到对应的预设文件。

### 添加对比图片

训练总结的训练量趣味对比会显示达到的最高档位对应图片。将 `<slug>.<ext>` 文件放入 `public/comparisons/` —— 依次尝试 `.png` / `.jpg` / `.jpeg` / `.webp` / `.gif`，取第一个能加载的；缺图时仅显示文字。

| 文件名（不含扩展名） | 档位（kg） | 档位（lbs） |
| --- | --- | --- |
| toilet | 30 | 66 |
| washing-machine | 50 | 110 |
| kangaroo | 80 | 176 |
| giant-panda | 120 | 265 |
| small-motorcycle | 150 | 330 |
| upright-piano | 250 | 550 |
| horse | 400 | 880 |
| grand-piano | 500 | 1,100 |
| dairy-cow | 700 | 1,540 |
| small-car | 1,000 | 2,200 |
| great-white-shark | 1,211 | 2,670 |
| rhinoceros | 2,000 | 4,400 |
| african-elephant | 4,000 | 8,800 |
| school-bus | 8,000 | 17,600 |

消耗卡路里趣味对比使用同样的 `<slug>.<ext>` 约定：

| 文件名（不含扩展名） | 档位（kcal） |
| --- | --- |
| apple | 95 |
| banana | 105 |
| soda | 140 |
| rice | 200 |
| hamburger | 250 |
| pizza-slice | 300 |
| croissant | 350 |
| blueberry-muffin | 400 |
| burrito | 450 |
| fries | 500 |
| milkshake | 550 |
| beef-lasagna | 700 |
| steak-dinner | 900 |
| nachos | 1,200 |

### 添加新语言

1. 创建 `src/utils/locales/<lang>/`，包含按命名空间拆分的文案文件（core、account、social、training、progress、library）与合并它们的 `translation.ts`，以及 `muscles.*` 词典。
2. 在 `src/utils/i18n.ts` 的 `resources` 中注册。
3. 扩展 `src/utils/locale.ts`（语言 → Intl 区域映射）。
4. 在 `server/app.ts` 的注册与资料更新接口中放行新语言代码。
5. 运行 `npm run dev` 测试。

## 许可证

MIT

### 致谢

本项目使用的数据来自：

- **[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)** —— 1,325 个动作的动作库（名称、分类、肌肉、器械、讲解、GIF、缩略图）

UI/UX 设计灵感来源：

- **[emilfunk/opengym](https://github.com/emilfunk/opengym)** —— 训练追踪器的界面模式与交互设计

两个上游项目均为 MIT 协议。感谢维护者们开源共享。
