# CircuitFlow · 一页清单

面向个人和团队的 Android 项目清单。自定义分组、跟踪进度、分配任务、记录费用，支持离线使用、同网协作、公共同步服务和自主部署。

**[下载安卓安装包 v1.3.4](./一页清单.apk?raw=true)** · [部署异地同步服务](server/README.md) · [GitHub](https://github.com/ShibainuQAQ/CircuitFlow) · [Gitee](https://gitee.com/shibainu1145/circuit-flow)

<p>
  <img src="previews/competition.png" alt="竞赛进度，显示各组完成数和等待打样的任务" width="31%">
  <img src="previews/materials.png" alt="物料台账与各队员待收款" width="31%">
  <img src="previews/team.png" alt="队员分工和代码仓库" width="31%">
</p>

## 从空白项目开始

在「项目」中选择「新建项目」或「新建竞赛」，输入名称，按需设置截止日期。两种项目都支持进度、物料、团队和记录。截图中的电赛数据仅用于演示。

- 点「添加分组」自行命名，例如调研、初稿、评审。也可以先添加任务，稍后点任务标题选择分组。
- 总进度按所有任务的完成比例计算，包含未分组任务。各分组单独统计。空分组可以删除。
- 截止日期用于倒计时，提醒需要在任务中设置日期和时间。受阻时可填入原因，方便队友跟进。
- 更新保留已有项目、分组和任务。旧版无法读取零分组的共享项目，协作前请全员升级至 1.3.3 或更高版本。

## 从分工到验收

在「团队」添加队员和分工，选择本机身份。点任务标题指定负责人，填写日期、提醒和下一步。建议每次交接只写一件可以验证的事，例如「用示波器测 3.3 V 电源纹波并记录峰峰值」。负责人标为「进行中」，有结果后改为「待验收」，复核通过再勾选完成。点队员名字即可查看其承担的任务。

「记录」自动保留任务和物料等变更。点「写记录」记录测试条件、实测值、问题和下一步。「只看手记」可筛掉自动日志。在「团队 → 代码与资料」可以保存多个 GitHub、Gitee 和文档链接，点链接会在外部打开。链接不自动读取代码进度。

## 物料与报销

在「物料 → 记一笔」填写名称、规格、数量、单价、采购日期、垫付人、票据号或备注。支持四位小数的元件单价，按每笔数量乘以单价后四舍五入到分。例如 100 个单价 0.0135 元的电阻计入 1.35 元。运费、打样费可单独记一笔。

- 采购额包含所有状态。待收款由「待报销」和「已提交」组成，已报销和不报销分别统计。
- 点明细修改报销阶段。可导出全部或按状态筛选的 CSV，在 Excel 或 WPS 核对明细、票据和合计。原始发票请单独保存。

## 版本更新

从 1.3.1 开始，联网打开应用或回到前台时每天自动检查一次正式 Release。可在「项目 → 协作与备份 → 软件更新与自动检查」关闭自动检查或手动查询。只向 Gitee 和 GitHub 请求公开版本信息，不上传项目数据。启动时显示一次本版修复说明，独立于欢迎提示。反馈邮箱为 [shibainuqaq@gmail.com](mailto:shibainuqaq@gmail.com)。

1.3.0 及更早版本需手动覆盖安装一次。下载后校验 SHA-256、包名、版本和签名，再由安卓系统确认安装。无需卸载。更新检查不依赖团队服务，应用关闭时不推送通知。

发布者请使用 `v主.次.补丁` 标签，并上传 `CircuitFlow-主.次.补丁.apk`。在说明中使用二级标题「主要更新」，下一节先列 APK 文件名，紧随其后写完整 SHA-256，再列其他附件。两站应发布完全相同的签名 APK。无有效校验值或同版本哈希不一致时不会安装。

## 三种使用方式

从「项目 → 协作与备份」进入。无需注册账号。1.3.4 起新团队默认使用[香港同步服务](https://187.53.91.246/v2/status)，无需填写地址或口令。公共服务上限 50 个团队，网络质量取决于当地线路。项目正文在设备上加密，服务器可见成员昵称、权限和访问来源。服务器保留最近 7 天的每日数据备份，重要项目请另行导出。

旧团队仍连接原服务，更新不会自动迁移数据。1.3.3 用户也可在快捷协作高级设置中输入 `https://187.53.91.246` 创建新团队。已设置的其他自建地址继续生效。[Cloudflare 自主部署](cloudflare/README.md) · [版本说明](CHANGELOG.md) · [安装、费用和安全说明](server/README.md)

| 使用方式 | 第一次使用 | 之后 |
| --- | --- | --- |
| 本地模式 | 直接记录项目，可离线使用 | 在本机备份中用密码导出 JSON 或导入恢复。连接同一 Wi-Fi 或热点后，选择项目即可发起同网协作 |
| 快捷协作 | 队长新建或选择项目，填写昵称，点「创建」 | 队长或管理员生成一次性邀请码，队员在「项目 → 用邀请码加入项目」扫码、选图或粘贴，再填昵称 |
| 自主部署 | 用自己的 Cloudflare 免费额度一键部署，或使用原有云主机安装向导 | 测试连接，查看版本和容量，创建团队。开放创建的服务可设为快捷协作地址 |

同网协作时请保持应用在前台，路由器需允许设备间通信。每台设备同时连接一个项目，新版团队前台按活跃度每 6 至 60 秒检查更新，编辑或等待撤销时延后。不同任务可合并，同一项冲突由你逐项选择。点「团队 → 协作同步」管理权限、备份或暂停，暂停后在「协作与备份」继续同步。

新版异地邀请码 24 小时内限一台设备使用。请私发，勿发到公开群或仓库。队长可任免管理员，管理员可邀请、移除普通成员及备份。所有成员都能编辑整个项目。本机身份只用于分工、署名和提醒。已同步的定时提醒由手机本地触发。应用关闭时不会接收新分配的任务推送。

<img src="previews/modes.png" alt="协作与备份" width="31%"> <img src="previews/create.png" alt="创建团队" width="31%"> <img src="previews/permissions.png" alt="设备与角色管理" width="31%">

[项目列表](previews/projects.png) · [日程截图](previews/day.png) · [添加任务](previews/add.png) · [记录页](previews/journal.png)

扫码仅在主动使用时申请相机权限，图像在本机识别，不上传第三方。拒绝权限仍可从图片识别或粘贴。旧版自定义服务地址与在用团队保留，在建队高级设置可切回公共服务。

## 安装与日常使用

启动时会显示[实验版说明](previews/welcome.png)。点击邮箱可向作者反馈，点击 GitHub 或 Gitee 可打开对应仓库。勾选「以后不再显示」即可在本机关闭后续启动提示，此设置不会同步给队友。

1. 下载仓库根目录的 [一页清单.apk](./一页清单.apk)，传到 Android 8.0 或以上的手机安装。建议使用较新的 Android 系统 WebView。安装后桌面名称为「一页清单」。
2. 在「日程」点右下角的 **＋**。粘贴多行文本时，每行生成一项任务。连续输入可以点「保存并再记一条」。
3. 点「设置时间」选择提醒时刻。首次设置请允许通知。如页面出现「去设置」，按提示检查通知和闹钟权限。缺少准时闹钟权限或系统限制后台活动时，提醒可能延迟。
4. 点任务左侧圆圈完成任务，误点可以撤销。逾期未完成的任务会保留在今天的日程里。

本地模式无需联网。开启协作时仅共享所选项目。卸载或清除数据会移除本机清单和设备凭据。请先导出并保管好备份密码，恢复会替换本机项目。备份不含设备权限，换机后需要重新邀请，队长权限不能随文件转移。

## 开发

界面使用原生 HTML、CSS 和 JavaScript，Android 宿主用 Java 编写。WebView 从安装包内加载页面，系统通过 AlarmManager 调度本地通知。

| 目录 | 内容 |
| --- | --- |
| [www](www/) | 清单、项目分组、日期和提醒逻辑 |
| [android](android/) | WebView 宿主、通知渠道、闹钟调度和开机恢复 |
| [cloudflare](cloudflare/) | Worker、D1 迁移、网络与免费额度说明 |
| [licenses](licenses/) | 二维码组件 qrcode-generator 1.4.4 与 jsQR 1.4.0 许可 |
| [server](server/) | 自托管同步服务、Docker Compose 和部署说明 |
| [scripts](scripts/) | 应用与仪器测试 APK 的构建脚本 |
| [tests](tests/) | 核心逻辑、浏览器交互和 Android 仪器测试 |
| [previews](previews/) | 界面截图，使用示例数据 |

### 从源码构建

在 macOS 或 Linux 上准备 Python 3.9+、Bash、JDK 17、Android SDK Platform 35、Build Tools 35.0.0、zip 和 openssl。将 `JAVA_HOME` 和 `ANDROID_HOME` 分别指向 JDK 和 Android SDK 目录。

```sh
git clone https://github.com/ShibainuQAQ/CircuitFlow.git
cd CircuitFlow
./scripts/build.sh
```

构建脚本会生成并校验根目录的 `一页清单.apk`。首次构建会在 `.signing/` 创建本地签名和口令。请妥善备份并保持私密。自行构建的 APK 与仓库安装包签名不同，不能直接覆盖安装。

### 运行测试

使用 Node.js 20 或更高版本。界面测试还需要本机安装 Google Chrome。

```sh
node --test tests/core.test.cjs
npm install --no-save --package-lock=false playwright-core@1.55.0
node tests/welcome.cjs
node tests/ui.cjs
node tests/design.cjs
node tests/contest.cjs
node tests/team.cjs
node tests/online.cjs
node tests/upgrade.cjs
# 可选，在临时目录解压 1.2.0 APK 后验证旧版会话与离线编辑
# CF_OLD_ASSETS=/path/to/unpacked/assets node tests/upgrade.cjs
```

[Worker 测试与部署](cloudflare/README.md)使用独立的 Wrangler 本地 D1，也可显式指定线上实例。Node.js 接口测试使用三个独立浏览器客户端连接实际本机 Node.js 服务，旧版协议另有双客户端回归测试。同网传输可在有局域网地址的机器上运行以下检查。

```sh
mkdir -p build/room
javac --release 8 -encoding UTF-8 -d build/room android/src/cn/yiye/list/Room.java tests/RoomTest.java
java -cp build/room cn.yiye.list.RoomTest
```

1.0 版在 Android 15 模拟器已验证竞赛进度、设置及取消提醒，以及应用退到后台后同时收到两条任务通知。不同品牌手机的锁屏和省电策略仍需真机验证。运行 [Android 仪器测试](tests/android/) 请使用独立测试设备，测试会写入示例任务并替换提醒队列。
