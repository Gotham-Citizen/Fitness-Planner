[English](README.md) | [中文](README.zh.md)

# Fitness Planner

一个围绕 1,325 个动作库搭建的全栈健身训练规划器。按 身体部位 → 目标肌肉 浏览动作、观看动画演示、创建自己的训练列表、配合休息计时器记录训练组数，并追踪恢复状态、体重与力量均衡分析。支持中文、英文与西班牙语界面，动作库也内置西语名称。
[![Demo](media/demo.gif)](https://fitness-planner.fit/)

## ▶️ 在线体验

<a href="https://fitness-planner.fit/">
  <img src="media/demo.png" alt="Fitness Planner 截图" width="600">
</a>

点击 [fitness-planner.fit](https://fitness-planner.fit/) 立即体验！前端 Worker 在该域名提供应用，同域的 [Cloudflare Worker](https://fitness-planner.fit/api/health) 负责处理 `/api/*`（数据库为通过 Cloudflare Hyperdrive 访问的 Neon PostgreSQL）。游客可以直接浏览动作库；注册登录后即可创建训练列表、记录训练并追踪进度。

## 快速开始

### 前置要求

- Node.js（v24+）
- 一个 [Neon](https://neon.com/) 账号及 PostgreSQL 数据库（免费版即可）
- 可选：Cloudflare 账号 —— 仅在需要部署自己的 Worker 时需要

### 安装

先安装依赖并创建 `.env`：

```bash
npm install
cp .env.example .env
```

然后用 Neon CLI 关联 Neon 项目。请先创建 `.env`，这样 `neon deploy` 会把变量写入 `.env`，而不是 `.env.local`：

```bash
npm i -g neon@latest      # 也可以用 `npx neon@latest` 代替 `neon`
neon login                # 在浏览器中完成登录
neon init -y --org-id <org-id> --project-id <project-id> --branch production --services postgres
neon deploy
```

`neon init` 会创建 `neon.ts`、在 `.neon` 中记录关联的项目，并安装 Neon agent 技能。`neon deploy` 会应用 `neon.ts`，并把分支的环境变量拉取到 `.env`：`DATABASE_URL`（连接池）和 `DATABASE_URL_UNPOOLED`（直连）。本地开发还需把 `.env` 中的 `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` 设为与 `DATABASE_URL_UNPOOLED` 相同的直连地址（或本地 PostgreSQL 地址）；Neon CLI 不会填写这个变量。

不使用 Neon CLI 时，可在 Neon 控制台复制连接串：为 `DATABASE_URL` 打开 **Connection pooling**，为 `DATABASE_URL_UNPOOLED` 关闭它。

然后导入数据并启动应用：

```bash
npm run fetch:data        # 下载数据集 + 动作媒体文件到 public/ 和 server/data/
npm run db:gen           # 从数据集生成 server/sql/generated/seed.sql
npm run db:schema        # 在 Neon 上创建 PostgreSQL 表结构（破坏性重置）
npm run db:data          # 导入种子数据
npm run db:test:gen      # 重新生成 server/sql/generated/test-data.sql（日期相对当天计算）
npm run db:test          # 导入测试数据（六个月训练历程，4 个近期会话）
npm run dev              # 前端 Next.js（vinext，:5173）+ wrangler dev --local（API，:8787）
```

打开 `http://localhost:5173`。

API 仍运行在 Cloudflare Workers 上：实时房间继续使用 Durable Objects，数据库改为 Neon PostgreSQL。Worker 通过 `server/wrangler.jsonc` 中的 `HYPERDRIVE` 绑定连接 Neon；每个请求用 `env.HYPERDRIVE.connectionString` 创建一个短生命周期的 `pg` 客户端，真正的连接池由 Hyperdrive 维护。`db:*` 脚本优先使用直连的 `DATABASE_URL_UNPOOLED`，未设置时再回退到 `DATABASE_URL`；Node 环境的 `pg` 连接池优先使用连接池地址 `DATABASE_URL`，未设置时再回退到 `DATABASE_URL_UNPOOLED`。本地开发时，`HYPERDRIVE` 绑定会读取 `.env` 或当前 shell 中的 `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` —— 在运行 `npm run dev` 前把它设为本地 PostgreSQL 地址或直接的 Neon 地址：

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE='postgresql://user:password@ep-xxx.neon.tech/fitness?sslmode=require'
```

也可以把这个值直接写进 `.env`。没有这个变量时，`wrangler dev` 能启动，但第一次数据库查询会失败。

前端是独立的 Cloudflare Worker：使用 Cloudflare 推荐的 [vinext](https://vinext.dev) 适配器运行 Next.js（App Router，入口在 `app/`、`proxy.ts`、`cloudflare.config.ts`）。它在客户端挂载现有的 React 应用，并通过 `NEXT_PUBLIC_API_BASE` 中的绝对地址调用 API Worker。本地开发时 Vite 代理让 `/api` 保持同源。

> `server/data/` 和 `server/sql/generated/` 按设计被 gitignore —— 新 clone 的仓库通过 `npm run fetch:data`、`npm run db:gen` 和 `npm run db:test:gen` 重新生成。人工整理的本地化动作名保存在已跟踪的 `server/curated/` 中。登录功能还需要 `JWT_SECRET`：本地开发请在 `server/.dev.vars`（已 gitignore）中配置，例如 `JWT_SECRET=任意长随机字符串`。脚本使用的环境变量放在 `.env`（已 gitignore）中。

数据库与本地开发环境变量（完整模板见 `.env.example`）：

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | Neon 连接池连接串（主机名包含 `-pooler`），例如 `postgresql://user:pass@ep-xxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require`；供 Node `pg` 连接池处理常规应用查询。Neon CLI 会自动填写；`db:*` 脚本在缺少直连串时回退使用它。 |
| `DATABASE_URL_UNPOOLED` | Neon 直连连接串（主机名不含 `-pooler`），例如 `postgresql://user:pass@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`；`db:*` 脚本优先使用它；创建生产 Hyperdrive 配置时也使用该地址。Neon CLI 会自动填写。 |
| `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | `wrangler dev --local` 中 Worker `HYPERDRIVE` 绑定的本地开发连接串（本地 PostgreSQL 地址或 `DATABASE_URL_UNPOOLED` 这样的直连 Neon 地址）。Neon CLI 不会填写；请在 `.env` 或 shell 中设置。 |
| `NEXT_PUBLIC_API_BASE` | 已部署 API Worker 的绝对地址，构建时内联进浏览器包，例如 `https://fitness-planner.fit`；本地开发会忽略该值，走 Vite `/api` 代理（要代理到别处请设置 `API_TARGET`） |
| `CORS_ORIGIN` | Worker 允许调用 API 的精确来源，逗号分隔 —— 绝不使用 `*` |
| `PUBLIC_API_ORIGIN` | 受信任的 Worker 地址，用于生成上传媒体链接及默认封面主机 |
| `GIF_COVER_HOSTS` | `/api/gif-cover` 允许抓取的额外主机（逗号分隔） |
| `SESSION_SAME_SITE` / `COOKIE_SECURE` | Cookie 策略 —— 同站用 `Lax`，跨站用 `None`（追加 `Secure; Partitioned`，即 CHIPS）；`COOKIE_SECURE=off` 仅限本地 http 开发 |
| `API_TARGET` | Vite 开发代理 `/api` 的目标 —— 默认指向本地 wrangler 开发服务器（`http://localhost:8787`） |
| `RESEND_API_KEY` | 月报邮件（Resend）的 Worker 密钥，绝不使用 `NEXT_PUBLIC_*` 变量 |
| `REPORT_FROM_EMAIL` | Resend 已验证的发件地址，例如 `Fitness Planner <reports@yourdomain.com>` |
| `MONTHLY_REPORTS` | 设为 `off` 即可停用每月 1 日的月报 cron，而无需删除它 |

### 部署 API Worker

```bash
npx wrangler login
#    使用直连（非连接池）的 Neon 地址创建 Hyperdrive 配置，并把返回的 id 填入
#    server/wrangler.jsonc（替换占位的 000...000）。
#    Hyperdrive 会为 Worker 管理连接池，因此这里要使用 DATABASE_URL_UNPOOLED。
npx wrangler hyperdrive create fitness-db --connection-string="postgresql://user:password@ep-xxx.neon.tech/neondb?sslmode=require"

#    在 .env 中配置好 DATABASE_URL_UNPOOLED 和 DATABASE_URL（由 neon deploy 填入）：
npm run db:schema
npm run db:data

npx wrangler secret put JWT_SECRET --config server/wrangler.jsonc
# 月报（每月 1 日 01:00 UTC）—— 两个都是 Worker 密钥：
npx wrangler secret put RESEND_API_KEY --config server/wrangler.jsonc
npx wrangler secret put REPORT_FROM_EMAIL --config server/wrangler.jsonc
npm run deploy:api                 # 部署 API Worker（server/wrangler.jsonc）
```

当 `server/wrangler.jsonc` 中的 `HYPERDRIVE` id 仍为占位值时，`predeploy:api` 会中止部署，避免上传无效配置。

API Worker 负责 API、Durable Object 实时房间与 cron（`nodejs_compat`）。月报 cron 在每月 1 日 01:00 UTC 运行，用每位注册用户自己的界面语言发送其上个月的训练统计（训练次数、训练天数、组数、次数、总容量、估算消耗、体重变化、连续天数）；发送记录写入 `monthly_report_log`，因此 cron 重试不会重复发送同一个月，未配置上面两个密钥时该任务直接跳过。也可以单独运行其中一端：

```bash
npm run dev:web   # 仅前端 Next.js（vinext）—— /api 走代理（默认本地 Worker，设置了 API_TARGET 则代理到已部署的 Worker）
npm run dev:api   # 仅 wrangler dev --local（端口 8787）
```

### 部署前端 Worker（Next.js）

前端是独立的 Worker（`fitness-planner-web`），使用 Cloudflare 推荐的 Next.js 适配器 [vinext](https://vinext.dev) 构建并部署。部署配置在 `cloudflare.config.ts`；`vite.config.ts` 包含 vinext 与 Cloudflare Vite 插件。

1. 先部署 API Worker（见上），记下它的地址，例如 `https://fitness-planner.fit`。
2. 把这个地址填入 `NEXT_PUBLIC_API_BASE`（写入 `.env`，或仅在本次构建的 shell 中设置）。vinext 会在构建时把它内联进浏览器包。
3. 确认 `server/wrangler.jsonc` 的 `CORS_ORIGIN` 精确列出前端来源，例如 `https://fitness-planner-web.<你的子域>.workers.dev` 和 `https://fitness-planner.fit`。API Worker 通过路由处理 `fitness-planner.fit/api/*`，因此生产环境里前端与 API 同站，使用 `SESSION_SAME_SITE=Lax` 即可；只有当前端运行在不同站点（例如 workers.dev 或 GitHub Pages 来源）时才需要 `SESSION_SAME_SITE=None`。`myenglishnameisbennie` 的已部署来源已经加入列表。
4. 登录 Cloudflare：运行 `npx cf auth login`，或设置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。
5. 部署：`npm run deploy:web`（即 `vinext-cloudflare deploy`）。`predeploy:web` 先校验 Cloudflare 登录状态与 `NEXT_PUBLIC_API_BASE`，随后 vinext 校验 `cloudflare.config.ts`、构建 Worker 并部署。`npm run deploy` 会先执行 `deploy:api` 再执行 `deploy:web`。

本地检查生产构建：`npm run build && npm run preview`。`.cloudflare/`（构建产物 Build Output）与 `dist/` 都是生成目录，已 gitignore；请提交 `vite.config.ts`、`cloudflare.config.ts`、`proxy.ts` 与 `app/`。

自定义域名 `fitness-planner.fit` 已通过 `cloudflare.config.ts` 中的 `domains: ["fitness-planner.fit"]` 绑定到前端 Worker，同时 API Worker 通过 `server/wrangler.jsonc` 中的 `routes` 接管 `fitness-planner.fit/api/*`。该域名下的 `/api` 请求会直接进入 API Worker，而不会经过前端 Worker。该域名的 DNS 记录必须在同一个 Cloudflare 账号中，并且 API Worker 的 `CORS_ORIGIN` 中要保留 `https://fitness-planner.fit`。GitHub Actions 工作流 `.github/workflows/deploy-frontend.yml` 会在推送到 `main` 或手动触发时执行同样的部署，并读取以下仓库设置（Settings → Secrets and variables → Actions）：

| 类型 | 名称 | 值 |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | 使用 "Edit Cloudflare Workers" 模板创建的 Cloudflare API token |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID |
| Variable | `NEXT_PUBLIC_API_BASE` | 已部署 API Worker 的公开地址，例如 `https://fitness-planner.fit` |

三项中缺少任意一项时，工作流会输出警告并跳过部署，不会因为空值而失败。仓库变量 `NEXT_PUBLIC_API_BASE` 已设置为 `https://fitness-planner.fit`。

页面安全响应头在 `proxy.ts` 中设置：生产环境使用按请求生成的 nonce CSP（vinext 会把 nonce 加到它输出的内联脚本上），以及其余响应头。静态文件的响应头来自 `public/_headers`。

### 生产构建

```bash
npm run build      # 构建前端 Worker 到 .cloudflare/（同时生成 dist/ 服务端产物）
npm run preview    # 在本地预览构建好的前端 Worker
```

## 功能特性

- **1,325 个动作的动作库** —— 按 身体部位 → 目标肌肉 → 动作 逐级浏览，附循环播放的 GIF 演示、缩略图、器械、目标/主要/次要肌肉和分步讲解
- **支持中文的搜索** —— 同时匹配英文、中文或拼音（输入 `wo tui` 即可找到 腿部 动作）；搜索框做了 IME 安全处理，拼音输入过程中不会误触发
- **预设训练计划** —— 共 147 个：41 个科学依据扎实的编排（负荷/组数/间歇/频率遵循 ACSM 立场声明），另含 106 个为「目标 × 器械 × 重点部位」空白组合自动生成的补充计划，按目标（力量、增肌、减脂塑形、耐力）、器械（健身房/哑铃/徒手/弹力带）与重点部位分组；可在动作库的 **计划** 标签页按目标/器械/肌群筛选并搜索
- **训练目标问卷** —— 注册完成后立刻询问（可跳过），并可随时在 账号 → 目标与计划 中重新填写；答案（目标、经验、每周天数、器械、重点部位、单次时长）驱动计划标签页的推荐，也可自动生成每周训练计划——每个训练日一个训练清单，训练时直接显示计划组数与次数
- **每周计划排程** — 账号 → 排程 提供两种模式：**固定**（为每周几指定具体列表）或 **轮换**（有序的训练/休息列表自动循环）；当天激活的列表会在首页和开始训练入口自动浮现
- **器械浏览** —— 23 张实拍卡片（每种器械一张 PNG，位于 `public/equipment/`，"其他"固定在末尾），点击进入该器械的动作列表；可按数量、A→Z 或难度排序
- **自定义动作** —— 创建、编辑、删除自己的动作（名称、分类、目标肌肉、器械）；自动并入动作库，仅对你的账号可见；可拖放或选择自定义 GIF 文件（base64 编码，原始文件上限 1.4 MB 以满足行大小限制）或粘贴 GIF 链接，选择器带动态虚线拖放区与实时预览；讲解文字支持中文、英文与西班牙语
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
- **投掷** —— 每次点按向已是好友的人扔出一个已兑换的道具；道具横跨界面飞出、命中爆开，并停在对方的收件箱里等待开启 —— 连续点按 20 次后按钮锁定，等最后一次飞行落地后解锁；服务端拒绝的投掷会归还次数且不计入上限，兑换进行中只有被点的那张卡片处于忙碌状态（服务端与 `throws.count` 同样限制单次最多 20 个；接收方每轮最多播放 20 个，其余留到下一轮）
- **梗模式** —— 训练结束与升段后可选的猫/狗反应页，可在注册时或 账号 → 偏好 中选择；关闭后缺席日只显示文字提醒
- **实时更新** —— 一个 Durable Object 房间配合短时 websocket ticket，把好友请求、PK 邀请与进度、投掷和积分变化推送给双方，无需轮询
- **三语、主题、响应式** —— 中文 / English / Español 界面（浏览器检测，登录后跟随账号设置），动作库内置人工整理的西语名称、预设计划文案也已本地化；六套主题（Azure、Ember、Forest、Violet、Rose、Sakura Fields）与移动端底部标签栏布局
- **无追踪、媒体本地打包** —— 种子动作库无第三方追踪器、无外部媒体 CDN，全部 GIF、缩略图和器械照片均随应用本地打包（自定义动作可选粘贴 GIF 链接，封面通过 `/api/gif-cover` 解码）

## 工作原理

1. 动作库通过 API（`/api/exercises`）加载精简列表 —— 1,325 个动作来自 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)，GIF 和缩略图全部本地打包在 `public/` 中；完整详情按需从 `/api/exercises/:id` 获取。
2. 游客可自由浏览（该接口使用可选鉴权）；登录后解锁自定义动作、训练列表和记录功能。
3. 从列表创建实时训练（`POST /api/workoutlists/:id/sessions`）；每一组都即时单独保存，因此刷新页面训练不丢，还能在训练中修改。
4. 结束训练（`PUT /api/sessions/:id/complete`）会校验各组、保存总结，并驱动日志、历史、恢复、均衡和段位等全部由客户端根据历史计算的功能。
5. 同一个 Express 应用（`server/app.ts`）既能跑在 Cloudflare Worker 上（`server/worker.ts`，使用 `cloudflare:node` + `nodejs_compat`），也能在本地运行（`wrangler dev --local`）—— 两套环境一条代码路径。数据库查询通过 Hyperdrive 访问 Neon PostgreSQL：`server/pg.ts` 用轻量的 `prepare().bind()` 查询适配器包装每个请求独立的 `pg` 客户端；实时房间仍由 `PK_REALTIME` Durable Object 负责。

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
| POST | `/api/throws` | 向好友投掷 `{ toUserId, type, count, source..., matchId... }`，消耗库存（`count` 为 1–20；界面每次点按发送 1） |
| GET | `/api/throws/inbox` | 待开启的投掷 |
| POST | `/api/throws/:id/played` | 标记一次投掷已开启 |
| GET | `/api/points` | 积分余额、投掷库存与商店价格 |
| POST | `/api/points/redeem` | 兑换道具 `{ type }` |
| GET | `/api/realtime/ticket...room=…` | 用于 `/api/realtime` websocket 升级的短时 ticket |

## 技术栈

### 前端

- **React 19** —— UI 组件与 hooks
- **Next.js on vinext** —— 前端 Worker：App Router（`app/`）在客户端挂载 React 应用，`proxy.ts` 设置安全响应头；Vite + `@cloudflare/vite-plugin` 提供开发服务器、`/api` 代理与 Worker 构建
- **TypeScript** —— 前端与服务端 API 全部为 `.ts`/`.tsx`，处于 `strict` 下（含 `noImplicitAny`），CI 跑 `npm run typecheck`；应用、Vite 配置与 `server/`+`shared/` 各有独立 tsconfig，`src/`、`shared/`、`server/` 下所有模块均为 TypeScript
- **i18next + react-i18next** —— 完整的国际化方案（`en`/`zh`/`es`），含浏览器语言检测与按账号记忆语言；翻译文件位于 `src/utils/locales/{en,zh,es}/`（按命名空间拆分，由 `translation.ts` 合并）
- **pinyin-pro** —— 拼音转换，使中文搜索也能匹配输入的拼音
- **qrcode + jsqr** —— 生成好友邀请二维码，并从摄像头或相册图片中扫识别
- **原子化组件架构** —— `src/components/` 按 atoms → molecules → organisms → templates 分层，每层提供桶文件 `index.ts`
- **原生 CSS** —— 组件样式随组件就近存放，全局令牌/主题在 `src/styles/`（由 `src/index.css` 级联加载）
- **ESLint flat 配置** —— import 排序、React hooks、refresh 与 simple-import-sort 规则
- **Vitest** —— 在 jsdom 中运行组件、hook 与纯领域单元测试（Testing Library，`vitest.config.ts`、`src/test/setup.ts`），支持 v8 覆盖率（`npm run test:coverage`）

### 后端 / 基础设施

- **Express 5** —— API 路由，通过 `server/worker.ts` 运行在 Cloudflare Workers（`nodejs_compat`）上
- **Neon PostgreSQL**（通过 **Cloudflare Hyperdrive**，驱动为 `pg`）—— 动作、自定义动作、用户、训练列表、训练记录、组数、体重打卡、好友关系、PK 对战、投掷与积分流水（`server/sql/schema.sql` 为 PostgreSQL DDL；适配器在 `server/pg.ts`）
- **jose** —— JWT 签发/校验（HS256），密钥仅保存在服务端
- **Web Crypto PBKDF2** —— 密码哈希（10 万次迭代，SHA-256，每用户独立盐值）
- **imagescript** —— 将粘贴的 GIF 链接解码为缓存的 PNG 封面（`/api/gif-cover`）
- **Cloudflare Durable Objects** —— 一个 `RealtimeRoom` 类（绑定 `PK_REALTIME`，迁移 tag `v1-pk-realtime`）把 PK、投掷和好友事件分发到用户房间与对战房间；浏览器用短时 `/api/realtime/ticket` 完成升级
- **Resend** —— 由 Worker 发送月报邮件；缺少 `RESEND_API_KEY` / `REPORT_FROM_EMAIL` 时 cron 会直接跳过
- **Cron 定时任务** —— `0 3 * * 1` 每周示例数据重置与 `0 1 1 * *` 月报，按 `controller.cron` 分支
- **Wrangler** —— Workers 命令行工具，用于本地开发（Miniflare + 本地 Hyperdrive 连接串）与部署（`^4.170.0`）
- **GitHub Actions** —— CI 流水线（`.github/workflows/ci.yml`：每次 push/PR 执行 lint、typecheck、`npm run test:coverage`、`coverage:check`、`coverage:guard` 与构建），以及前端 Worker 部署工作流（`.github/workflows/deploy-frontend.yml`）

## 项目结构

```
├── app/                             # Next.js App Router 入口（layout、page、客户端挂载）
├── proxy.ts                         # 页面安全响应头 + 生产环境 nonce CSP
├── cloudflare.config.ts             # 前端 Worker 配置（vinext fetch handler、静态资源）
├── vite.config.ts                   # vinext + Cloudflare Vite 插件（/api 开发代理）
├── eslint.config.js                 # ESLint flat 配置
├── vitest.config.ts                 # Vitest 配置（jsdom、Testing Library 初始化、v8 覆盖率）
├── .env.example                     # 可选 .env 配置模板
├── docs/
│   ├── coverage.md                  # 覆盖率命令、门槛与规则
│   └── pk-scoring.md                # PK 计分规则（服务端）
├── .github/workflows/
│   ├── ci.yml                       # GitHub Actions：lint、typecheck、测试、构建
│   └── deploy-frontend.yml          # GitHub Actions：构建并部署前端 Worker
├── public/                          # 原样托管的静态媒体
│   ├── images/                      # 1,325 张动作缩略图
│   ├── videos/                      # 1,325 个动作 GIF 演示
│   ├── equipment/                   # 器械卡片照片（<slug>.png，共 23 张卡片）
│   ├── comparisons/                 # 体积/热量对比图片（<slug>.<ext>，共 28 档）
│   ├── fonts/                       # 自托管可变 WOFF2 字体（Plus Jakarta Sans、Sora）
│   ├── frame-guard.js               # 无法下发响应头时的禁止嵌套兜底
│   ├── icons.svg                    # 内联 SVG 精灵图供 UI 图标使用
│   ├── _headers                     # 静态文件的响应头
│   ├── icons/                       # 额外的独立 UI SVG 图标
│   ├── memes/                       # 梗模式的猫/狗反应素材
│   └── favicon.svg
├── media/                           # README 演示素材（demo.gif / demo.png / demo.mp4）
├── scripts/
│   ├── download-assets.mjs          # 下载数据集 + 媒体到 public/ 和 server/data/
│   ├── generate-seed.mjs            # 生成 server/sql/generated/seed.sql（补充拼音、中文名、西班牙语名、难度）
│   ├── generate-test-data.mjs       # 生成 server/sql/generated/test-data.sql（生成文件，已 gitignore）
│   ├── create-permanent-test-data.mjs # 把该测试数据转为常驻 QA 账号（perm-* id，不含 DELETE）
│   ├── db-run.mjs                   # 使用直连地址对 Neon 执行 SQL 文件
│   ├── free-dev-ports.mjs           # 启动开发服务前释放端口
│   ├── dev-api.mjs                  # 旧版独立 Node 开发 API 服务（npm 脚本不再使用；dev:api 直接跑 wrangler dev）
│   ├── cf-workers-loader.mjs        # 供 dev-api.mjs 解析 cloudflare:node / cloudflare:workers 的 Node 加载器
│   ├── cf-workers-stub.mjs          # cf-workers 加载器使用的最小桩
│   ├── check-api-deploy.mjs         # 部署前校验：必须配置真实的 Hyperdrive id
│   ├── check-web-deploy.mjs         # 部署前校验：必须完成 Cloudflare 登录并配置 NEXT_PUBLIC_API_BASE
│   ├── check-branch-coverage.mjs    # coverage:check——按文件检查 branch 覆盖率基线
│   ├── check-file-coverage.mjs      # coverage:guard——按文件检查最低覆盖率
│   ├── branch-coverage-baseline.json # coverage:check 读取的按文件 branch 覆盖率基线
│   ├── file-coverage-minimums.json  # 必须保持每项覆盖率指标 100% 的文件列表
│   └── smoke-realtime.mjs           # 本地实时 websocket 冒烟检查
├── shared/                          # 客户端与服务端共用模块
│   ├── normalize.ts                 # 力度量表 / 语言 / 单位归一化
│   ├── equipment.ts                 # 客户端与服务端共用的器械 slug/卡片
│   ├── setRules.ts                  # 组有效性规则（有重量无次数等）
│   ├── calories.ts                  # 训练总结与日志共用的热量估算
│   └── types.ts                     # 跨客户端/服务端边界的类型
├── server/
│   ├── __tests__/                   # 服务端单元测试
│   ├── app.ts                       # Express 应用：CORS、鉴权、全部 API 路由
│   ├── worker.ts                    # Cloudflare Workers 入口
│   ├── db.ts                        # 数据访问层（用户、动作、列表、训练、体重、好友、PK、投掷、积分）
│   ├── pg.ts                        # 基于 pg 的 prepare().bind() 查询适配器（Neon via Hyperdrive，每请求一个客户端）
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
│   │   ├── schema.sql               # Neon PostgreSQL 表结构（破坏性重置 —— 仅用于全新数据库）
│   │   └── generated/               # 生成的 seed.sql + test-data.sql + permanent-test-data.sql（已 gitignore）
│   ├── wrangler.jsonc               # Worker 配置（静态资源、Durable Object、Hyperdrive 绑定、nodejs_compat）
│   ├── .dev.vars                    # 本地密钥（gitignored）—— JWT_SECRET
│   └── data/                        # 生成的数据集与中文名（gitignored）
└── src/
    ├── index.css                     # 全局样式表：按顺序导入 styles/ 级联
    ├── styles/                      # base、tokens、themes、typography、gestures、overlays、utilities（wheel-sheet.css）
    ├── app/                         # 轻量页面壳 —— 每个视图一个文件夹
    │   ├── App.tsx                  # 组合根：外壳布局 + 加载门
    │   ├── LoadingScreen.tsx        # 应用启动时显示的加载门
    │   ├── AppView/                 # 视图 key → 渲染器映射（appViewProps + viewRenderers）
    │   ├── __tests__/               # 应用级集成与单元测试（流程、路由、页面、筛选）
    │   ├── AppOverlays.tsx          # 从 App 拆出的遮罩层（对话框、吐司、投掷效果）
    │   ├── appViews.ts              # 视图元数据：层级、各视图标记与 tab 映射
    │   ├── useAppRuntime.ts         # 状态/数据编排（鉴权、动作库、列表、训练、社交）
    │   ├── useAppFlows.ts           # 训练/社交流程、离开守卫与 PK
    │   ├── useAppRouting.ts         # 视图栈、滑动标签与页面转场
    │   ├── useAppNavigation.ts      # 视图导航辅助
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
    │   ├── __tests__/               # 组件集成与单元测试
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
    │   └── __tests__/               # hook 单元测试
    ├── lib/                         # 领域逻辑（纯模块，可单元测试）
    │   ├── __tests__/               # 领域逻辑单元测试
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
    │   ├── listFly.ts               # 添加到列表的飞入动效辅助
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
    ├── test/setup.ts                # Vitest 初始化（jest-dom 匹配器）
    └── utils/
        ├── __tests__/               # 工具函数单元测试
        ├── i18n.ts                  # i18next 初始化（en/zh/es）+ 语言持久化
        ├── locale.ts                # 应用语言 → Intl 区域映射
        ├── themes.ts                # 主题令牌
        ├── spring.ts                # 动效层的弹簧/插值工具
        ├── motion.ts                # 滑动与页面转场共用的动效工具
        ├── math.ts                  # 小型数值工具（clamp、lerp、取整）
        ├── cssStyle.ts              # 带类型的 CSS 自定义属性样式对象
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

**路由（`src/app/`）** —— 每个视图都是模板与业务组件的轻量组合。`App.tsx` 是组合根；状态/数据编排在 `useAppRuntime`，训练/社交/路由流程在 `useAppFlows` 与 `useAppRouting`，遮罩层在 `AppOverlays.tsx`，视图 → 渲染器映射在 `AppView/`；路由不抓取视图专属数据，也不定义新的 UI 原语。共享 atoms 之外禁止直接写 `.primary-button` / `.ghost-button` / `.nav-button` / `.text-input` 标记（由 ESLint 强制）。所有测试都放在与被测模块分离的 `__tests__/` 文件夹中：`src/app/__tests__/`、`src/components/__tests__/`、`src/hooks/__tests__/`、`src/lib/__tests__/`、`src/lib/api/__tests__/`、`src/utils/__tests__/` 与 `server/__tests__/`。运行全部测试请用 `npm test`。上述目录树中的每个文件夹对应一个视图：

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

所有间距、字体与层叠令牌定义在 `src/styles/tokens.css`（由 `src/index.css` 级联加载）中；组件通过就近样式表消费令牌，不写裸 `px` 间距值。

- **刻度** —— 8pt 基准 + 4px 步进（`--space-1` … `--space-24`，无半步），另有语义别名 `--gap-xs…xl`、`--padding-xs…lg`。
- **容器** —— `AppShell` 将 `--container-padding-mobile/tablet/desktop` 应用于 `.app-main`，左右留白为移动端 16px / 平板 32px / 桌面 48px；宽屏阅读列宽上限为 `--container-max-wide`（1440px）。没有全局列网格工具类；各区块用 flex/grid 与 `--grid-gutter: 24px` 自行排布。
- **响应式** —— 移动优先的 `min-width` 覆盖，配对的 `-1px` 上界断点为 360/480/640/768/900/1024/1280/1440/1536px；跨宽度复用的组件优先使用容器查询。
- **节奏** —— `clamp()` 流式标题字号搭配具名 `--line-height-*` 令牌（固定 px 行盒，落在 4px 基线网格上），长文本限制 `65ch`，组件内部 padding 不大于同级元素间距；`src/styles/utilities.css` 提供减少动效偏好降级。
- **层叠** —— 只使用命名的 `--z-*` 令牌（header 20、tab bar 30、FAB 40、modal 50、panel 60、toast 9999 等）。

## 语言支持

未登录时，界面跟随浏览器语言。登录后切换为账号保存的语言（缓存在 `localStorage`，刷新不闪烁）；退出登录会清除缓存并回到浏览器语言。新账号默认使用注册时选择的界面语言。搜索同时匹配英文、中文和拼音。

| 语言 | UI 检测 | 搜索匹配 |
| --- | --- | --- |
| English | `navigator.language` 兜底（默认） | 英文文本 |
| 中文 | 浏览器以 `zh` 开头，或个人资料设置 | 中文字符 + 输入的拼音（`pinyin-pro`；种子库另有预计算 `name_pinyin` 列） |
| Español | 浏览器以 `es` 开头，或个人资料设置 | 英文文本（西语动作名仅用于展示） |

支持的语言统一在 `src/utils/i18n.ts` 的 `SUPPORTED_LANGUAGES` / `normalizeLanguage` 中声明；英文随主包加载，其余语言在首次切换时由 `lazyLanguageBackend` 按需加载。服务端在注册和资料更新时放行这些值。新增语言的方法：在 `src/utils/locales/<lang>/` 下添加按命名空间拆分的文案文件（core、account、social、training、progress、library）以及合并它们的 `translation.ts`（包含用于身体部位/器械名称的 `muscles.*` 词典），在 `src/utils/i18n.ts` 中注册并加入按需加载器，扩展 `src/utils/locale.ts` 的语言映射，并在 `server/app.ts` 的注册与资料更新接口中放行新语言值。拼音匹配仅限中文，可跳过。

## 开发工作流

### 测试

`npm test` 运行 Vitest 测试套件（`vitest.config.ts`），在 jsdom 中执行组件、hook 与纯领域逻辑测试（搭配 Testing Library），无需数据库。`npm run test:watch` 在开发时持续监听；`npm run test:coverage` 输出 v8 文本报告并在 `coverage/` 生成 HTML 报告，且行、语句、函数与分支覆盖率低于 100% 时失败。`npm run coverage:check` 在任一文件的 branch 覆盖率低于 `scripts/branch-coverage-baseline.json` 中的基线时失败；`npm run coverage:guard` 检查 `scripts/file-coverage-minimums.json` 中列出的文件。`.github/workflows/ci.yml` 会在每次 push 与 PR 上运行 `npm run lint`、`npm run typecheck`、`npm run test:coverage`、`npm run coverage:check`、`npm run coverage:guard` 与 `npm run build`。在本地开发栈与测试数据就绪时，`npm run smoke:realtime` 可端到端检查 websocket ticket 与实时事件通路。详见 `docs/coverage.md`。

### 数据流水线

1. **`npm run fetch:data`** —— 从上游数据集下载 `exercises.json` 及全部 1,325 个 GIF + 缩略图到 `public/videos/` 与 `public/images/`（保持数据集的相对路径），同时把 JSON 存到 `server/data/exercises.json`。
2. **`npm run db:gen`** —— 读取本地 JSON，合并 `server/data/exercise-names-zh.json` 中的人工中文名和 `server/curated/exercise-names-es.json` 中的人工西班牙语名，用 `pinyin-pro` 计算拼音与首字母，按确定性规则分配 1–3 难度档，输出 `server/sql/generated/seed.sql`（`exercises` 表的 `INSERT` 语句）。
3. **`npm run db:schema`** —— 把 `server/sql/schema.sql` 应用到 `DATABASE_URL_UNPOOLED`（未设置直连串时为 `DATABASE_URL`）指向的 Neon 数据库（破坏性重置）。
4. **`npm run db:data`** —— 导入种子数据。
5. **`npm run db:test:gen`** —— 生成确定性测试数据（`server/sql/generated/test-data.sql`，已 gitignore）：测试用户、3 个训练列表、跨六个月的 26 个会话（22 个按时间线分布 + 4 个近期）、26 条趋向 68 kg 目标的体重打卡、问卷与推/拉/腿轮换排程数据。脚本在写入前**断言**覆盖度：
   - 15 个里程碑会话按顺序命中每个对比档位，最终达到 2× 校车体积（公斤与磅阶梯一致）
   - 女性标准表覆盖全段位（坚韧 → 王者 + Unranked）
   - 分块力度设计（全未评分、旧数据硬核、简单偏向、全频段含 RPE）
   - 总体积与单动作重量单调递增（新最佳徽章持续触发）
   - 近期会话为 6–9 个本地日前（以便触发未训练提醒），且不会出现在未来
6. **`npm run db:test`** —— 应用测试数据（幂等：先删再插 `test-` 前缀行）。
7. **`npm run db:permanent:gen`** —— 把该测试数据改写为 `server/sql/generated/permanent-test-data.sql`（id 统一改为 `perm-` 前缀，去掉源文件中的 `DELETE`），保留一个常驻 QA 账号；用 `npm run db:permanent` 应用（登录 `permanent-test@example.com` / `123456`）。

   生成的 SQL 不提交到仓库：加载前先运行 `npm run db:gen` 和 `npm run db:test:gen`。`npm run db:schema` 是破坏性操作 —— 它会删除所有表并重新应用 `server/sql/schema.sql` 中的 PostgreSQL 表结构。仅对全新的 Neon 数据库使用；切勿对已有用户的数据库重复执行。线上数据库的结构变更请以 SQL 迁移方式执行。

### 本地开发命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 并发运行前端 Next.js（vinext，`:5173`）+ wrangler dev（`:8787`） |
| `npm run dev:web` | 仅前端 Next.js（vinext）—— `/api` 代理到本地 Worker（或 `API_TARGET`） |
| `npm run dev:api` | 仅 wrangler dev --local（`:8787`） |
| `npm run build` | 构建前端 Worker 到 `.cloudflare/`（同时生成 `dist/` 服务端产物） |
| `npm run preview` | 在本地预览构建好的前端 Worker |
| `npm run deploy:api` / `deploy:web` / `deploy` | 部署 API Worker / 前端 Worker / 两者 |
| `npm run typecheck` | 对应用 + `app/`、配置文件、server + shared 三个工程跑 `tsc --noEmit`（`typecheck:app` / `typecheck:server` 可单独跑） |
| `npm run lint` | 全项目 ESLint 检查 |
| `npm test` / `test:watch` / `test:coverage` | 单次运行 Vitest 测试 / 监听模式 / 生成 v8 覆盖率报告 |
| `npm run coverage:check` / `coverage:guard` | 按文件检查 branch 覆盖率基线 / 按文件检查最低覆盖率 |
| `npm run smoke:realtime` | 本地实时 websocket 冒烟检查（需已启动开发栈并导入测试数据） |
| `npm run db:test:gen` / `db:test` | 重新生成 / 应用六个月测试数据 |
| `npm run db:permanent:gen` / `db:permanent` | 重新生成 / 应用常驻 QA 账号 |

### 测试账号

执行 `npm run db:test` 后，使用以下凭据登录：

- **邮箱：** `123456@gmail.com`
- **密码：** `123456`

该账号已填好问卷（目标：增肌、经验：中级、每周 3 天、健身房、60 分钟），配置了推/拉/腿轮换排程，并拥有跨六个月的 26 个会话，覆盖全部段位与对比档位。若要保留一份常驻 QA 副本，运行 `npm run db:permanent:gen` + `npm run db:permanent`，会创建 `permanent-test@example.com` / `123456`，数据相同。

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

密码绝不会以明文离开服务器 —— 在 `server/auth.ts` 中使用 Web Crypto PBKDF2（10 万次迭代、SHA-256、16 字节每用户盐值）哈希。会话 JWT（由服务端 `JWT_SECRET` 签名）通过 `HttpOnly; Secure; SameSite` Cookie 下发，不再存入 `localStorage`；写操作会回传 CSRF 令牌，退出登录时递增服务端令牌版本号，使被盗 Cookie 立即失效。`CORS_ORIGIN` 必须是精确来源（禁止 `*`）；`PUBLIC_API_ORIGIN` 用于可信媒体 URL，`GIF_COVER_HOSTS` 配置允许的封面主机。跨站前端（当前的双 Worker 部署）需设置 `SESSION_SAME_SITE=None`、精确配置 `CORS_ORIGIN`，并使用 `Secure; Partitioned` Cookie，避免浏览器拦截第三方 Cookie 导致会话丢失；同源部署可使用 `SameSite=Lax`。Worker 返回 `nosniff` / `no-referrer` / 禁止嵌套响应头；前端内置按请求生成的 nonce CSP（`proxy.ts`）、`public/frame-guard.js` 禁止嵌套兜底、自托管字体，生产构建移除 `console` 输出。`/api/gif-cover` 仅抓取允许列表内且 DNS 解析为公网地址的主机，逐跳校验重定向并做限流。种子媒体均本地打包，无第三方追踪器。

## 扩展项目

### 向种子库添加新动作

1. 向上游 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) 提交或 fork 数据集。
2. 运行 `npm run fetch:data` 拉取更新后的 JSON + 媒体。
3. 若需中文名，在 `server/data/exercise-names-zh.json` 增加条目（键 = 动作 id，值 = 中文名）；西语名同理，加到 `server/curated/exercise-names-es.json`。
4. 运行 `npm run db:gen` → `npm run db:data`。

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
2. 在 `src/utils/i18n.ts` 的 `resources` 中注册，并加入 `lazyLanguageBackend` 以便按需加载。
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
