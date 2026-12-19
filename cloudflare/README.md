# Cloudflare 团队同步

安装 APK 后，在「项目 → 协作与备份 → 快捷协作」填写竞赛名和昵称。已使用自建服务的设备保留原地址，需要时可在高级设置切回默认服务。队长生成一次性邀请，队员从「项目 → 用邀请码加入竞赛」扫码、选图或粘贴，确认来源和昵称再加入。默认服务的[状态接口](https://circuitflow-sync.shibainuqaq.workers.dev/v2/status)会实际查询数据库，正常时返回 CircuitFlow、api 2 和版本号。无需 Cloudflare 账号。

默认地址为 workers.dev。发布时本机通过已有系统代理连通，关闭代理后两次直连均超时。未验证不同地区、运营商或校园网。请先在队员实际使用的网络打开状态页。相同域名后缀的另一台 Worker 也可能无法访问。可选择同网协作，或使用学校可达的 [Docker 服务](../server/README.md)。更换地址仅对新团队生效，已有团队不会静默迁移。原团队需先同步、备份，换服务后重新建队并邀请。

## 用自己的免费额度

[一键部署到 Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/ShibainuQAQ/CircuitFlow/tree/main/cloudflare)

1. 点击上面的入口，或在应用「自主部署」选择 Cloudflare。使用自己的免费账号，在官方页面确认代码仓库和授权。若需绑卡、升级或收费，请停止。不要把 Token、凭据或密钥粘贴进应用。
2. 确认源目录为 `cloudflare`，Worker 名称无冲突，D1 绑定名为 `DB`。没有数据库时可按[官方自动配置流程](https://developers.cloudflare.com/workers/platform/deploy-buttons/)创建新的专用库。不要绑定其他项目的库。首次请求缺少表时自动执行随包的初始建表语句。
3. 部署成功后在应用的「自主部署」粘贴实际 HTTPS 根地址，点「测试连接」，看到版本后设为快捷协作服务。自建 Cloudflare 版默认开放创建，任何知道地址的人都可占用本账号额度。需要创建口令的团队请选择 Docker 版。
4. 若导入向导不能识别子目录，改用下方命令行流程。此次公共实例通过 Wrangler 部署，未在第二个账号完成按钮授权流程。

## 管理员命令行

进入仓库的 `cloudflare` 目录，使用 Node.js 22+ 和官方 Wrangler 4。先确认账号、套餐、现有同名 Worker 和 D1。仅在没有同名数据库时运行创建命令。

```sh
npx wrangler@4 login
npx wrangler@4 whoami
npx wrangler@4 d1 list
npx wrangler@4 d1 create circuitflow-db --location apac --update-config=false
cp wrangler.jsonc local.jsonc
```

在忽略提交的 `local.jsonc` 中，给 `d1_databases[0]` 增加对应的 `database_id`，名称、绑定与目标账号保持一致。升级已有实例时复用原库、原配置，核对线上改动并先备份。迁移按编号依次执行，首次已自动建表时 0001 可安全重复执行。

```sh
npx wrangler@4 d1 migrations apply DB --remote --config local.jsonc
npx wrangler@4 deploy --keep-vars --config local.jsonc
```

检查公开状态接口，然后用临时团队测试邀请和同步。回滚 Worker 不会回滚 D1。团队数据恢复由队长在「团队与权限」操作，仅恢复上次手动备份的加密内容。保留设备和本机加密备份，服务无法找回密钥。旧 CF1 服务继续由原 Node.js 实例处理，Cloudflare 只提供 CF2，不迁移旧数据。

## 容量、费用与访问控制

[Workers 免费计划](https://developers.cloudflare.com/workers/platform/pricing/)每天 100,000 次请求，每次 10 ms CPU。[D1 免费计划](https://developers.cloudflare.com/d1/platform/pricing/)每天 500 万行读取、10 万行写入，账号共 5 GB。[单库上限](https://developers.cloudflare.com/d1/platform/limits/)为 500 MB，单行 2 MB。额度与账号下其他应用共享，实际以平台为准。

- 估算按每人每天前台 2 小时，半小时高频每 6 秒一次，另 90 分钟每 60 秒一次，共 390 次查询。加 30 次写入、30 次编辑后额外查询、10 次邀请等操作、40 次预检和重试，共约 500 次请求。按 80% 预算为 160 人，约 53 支三人队。若浏览器预检缓存失效、按 920 次估算，则约 86 人。持续高频 2 小时按 1310 次估算约 61 人。均为日活估算，非并发承诺。
- 以每人每日约 460 次业务请求、平均每次读取 3 行、40 次修改每次写 2 行估算，160 人约 22.08 万行读、1.28 万行写。建队另有计数查询，若每日 50 次、每次扫描 400 行，额外约 2 万行。以控制台实际指标为准。大量重试、恶意请求、快照过大会降低容量。
- 应用最多 400 队，每队 40 台设备，单份 Base64 密文最多 384000 字符，当前和手动备份合计上限约 307.2 MB，另需成员、索引及数据库空间。单次邀请 24 小时有效，最多 30 个待用邀请。按来源地址的摘要分桶，每分钟每桶最多 6 次建队、30 次加入尝试。共享出口或分桶碰撞可能触发限流。无法阻止分布式滥用，需监控用量。
- 前台空闲检查逐步放慢到 60 秒，编辑后优先同步，离线或失败逐步退避至 5 分钟，回到前台或恢复网络时再检查。未变化时只返回权限和版本信息。修改时上传完整加密快照，用版本比较及三方合并处理冲突。记录级增量可节省传输，却需要独立密文、删除标记、历史压缩和更多数据库写入。本版未引入。WebSocket 握手按请求计费，后续消息不计普通 Worker 请求，但跨实例广播、休眠重连和实时撤权仍需协调，当前采用轮询。
- 设备令牌和邀请均独立随机生成，服务保存摘要。权限调整与写入使用相同的行版本条件，避免撤权与提交并发时绕过检查。角色控制团队管理，任何成员仍可编辑竞赛内容。项目正文由客户端加密。服务可见昵称、设备标识、角色和请求元数据。不要在昵称或链接中放秘密。移除设备会拒绝后续访问，无法擦除已下载副本。请勿公开二维码。
- 达到限额时可能遇到 429、503 或网络错误。先保留本机数据和备份，等额度恢复后再同步。请勿卸载、清空数据或把待同步当成已上传。

## 验证

在 `cloudflare` 中执行 `npx wrangler@4 d1 migrations apply DB --local` 和 `npx wrangler@4 dev --local --port 8893`。另开终端在仓库根目录运行 `node tests/cloud.cjs`，需要 Chrome 和 playwright-core。默认只测试本机。显式设置 `CF_TEST_ORIGIN` 为自己的 HTTPS 服务可跑线上测试，消耗少量额度，脚本只创建并清理测试团队。线上测试使用同机独立浏览器上下文，不代表异地真机。
