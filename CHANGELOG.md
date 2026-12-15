# @talesofai/topic-sdk

## Unreleased

### Minor Changes

- `sdk.nav.internal` 白名单新增 per-item 路由 `/verse`（必传 `uuid`=种子 verse uuid）：跳到该种子的捏同款页。需要宿主（nieta-app frame-bridge）同步放行，旧宿主会以 `route-not-allowed` 拒绝。宿主拒绝 bridge 请求时，`BridgeError`（code `rejected`）的 `cause` 现在带上宿主给的 `{ code, message }`，页面可按原因提示。
- 新增 `sdk.verse`：`listMyRemixes(verseUuid, { pageIndex?, pageSize? })` 读当前用户近 7 天公开发布、源于某个种子 verse 的作品及其登记变量（`GET /v1/embed/verse/{uuid}/my-remixes`，匿名返回空列表）；`importByLink(verseUuid, link)` 按分享链接导入一份作品的变量（`GET /v1/embed/verse/{uuid}/import`，需登录）。种子 verse 须由平台开通。`TopicApiError` 新增可选 `code`（后端错误体里的业务码），带 code 时 `message` 可直接展示给用户。
- 新增 `ossImage(url, { width, dpr?, quality?, webp? })` / `ossImageSrcSet(url, width)`：按渲染宽度 + 设备像素比拼接 OSS `x-oss-process`（resize/format/quality），与 talesofai 其余前端（weapp/event/bff 的 `getImageLink`）同一套图片处理约定。非 http(s) URL（如 `data:` 内联图）或已带 `x-oss-process` 的 URL 原样返回，不强行拼参数破坏。scaffold `App.tsx` 示例与 skill 文档已同步改用它包 `coverUrl`/`avatarUrl`，不再原图直出。
- `skill/`、`skill-internal-publish/` 两处 SKILL.md 顶部新增强制自我更新步骤：每次执行前先确认本地不是过期副本（git 仓库则 `git pull`，纯拷贝则重新从源仓库拉取覆盖，且明确排除"正在给 topic-sdk 本身开发"的场景），不允许跳过。（`topic-embed-review` 仓库单独做了同款改动，见该仓库自己的 commit，不在本仓库范围内。）

## 0.1.0-dev.0

### Minor Changes

- 首个版本。提供 `createTopicSDK` 运行时：端探测与三态降级（app / web-embedded / guest——guest 仅本地 dev 无宿主可达，生产入口恒为宿主内嵌）、只读数据接口（`sdk.topic` / `sdk.activity` / `sdk.rank`，对接 `/v1/embed/*`）、frame-bridge v2 通信、鉴权（60 天无状态 embed token，过期由 `expiresAt` 临近 + `tokenChanged` 驱动 re-exchange）、`ui.toast` / `ui.viewport` / 事件订阅。
- 导航统一漏斗 `sdk.nav.internal`（AllowedRoute 白名单 / `nav.external`）：写意图一律经此跳产品内页——原生 App 站内跳、手机浏览器自动唤起 App、桌面站内跳；**无公开 `guest.openApp`、无写方法**。参数兜底：自指路由（`/topic`/`/tag`/`/activity`）从当前页 URL 自动填，per-item 路由（`/oc`/`/user`/`/collection/interaction`）必传 `uuid`（构建期类型收窄 + 运行期校验，缺参报错打回，不静默白屏）。
- 运行期防护：原生 `<a>` 点击全局拦截改走 bridge（不逃逸 OSS 源）、`history.pushState/replaceState` 在嵌入态禁用、`tokenTimeout` < 1000ms 自动 clamp。
- 契约与已部署后端对齐：`viewer` 仅 `{ subscribed, canEdit }`；`Leaderboard.startTime/endTime`、`StoryCard.aspect`、`*.author.uuid`、`CreatorCard.uuid` 等可空；`parentType: string[]`；`oc`/`elementum` 榜单仅 `at='latest'`。
- 附带 `skill/`：Claude Code 创作者引导 skill（SKILL.md + 合规 checklist + 离线 API 速查 + vite/react 脚手架）。
- 新增 `sdk.nav.applyHost()`：承载「申请创建话题活动空间」跳转（飞书表单）。**不接受参数**——用户昵称/UID（不含话题名）全由宿主本地态直接拼 prefill URL，SDK/页面拿不到这些字段；运营未配置申请表单时抛 `BridgeError`。`sdk.nav.internal('/tag'|'/topic', { hashtag })` 显式传参即可跳到另一个话题活动空间（复用既有自指路由覆盖语义，非新增能力）。
- 修 scaffold 结构性缺陷：`main.tsx` 原先只在 `App.tsx` 的 `useEffect` 里调用 `getSdk()`，导致 SDK 的 `hello` 握手完全绑定在创作者页自己的渲染树健康上——App 内任意一处未捕获异常（例如某个 `<video>`/`<audio>`.play() 的 rejected promise 挡住了初始化链）都会让 `hello` 永远发不出，8s 后宿主误判"加载失败"，把责任错放到了创作者身上。现在 `main.tsx` 顶层直接 `void getSdk()`，独立于 `<App/>` 渲染，不再受创作者页自身 bug 拖累。**注意：已发布的旧版本创作者页不会自动获得此修复，需要按新脚手架重新生成/手动同步 `main.tsx` 才能受益。**
