# CircuitFlow · 一页清单

一款给电类竞赛选手用的 Android 项目清单。把 PCB 设计、代码开发和整机调试放在同一页，随时看各组进度、哪些环节受阻，以及离交付还有几天。

**[下载 Android 安装包](./一页清单.apk?raw=true)** · [GitHub](https://github.com/ShibainuQAQ/CircuitFlow) · [Gitee](https://gitee.com/shibainu1145/circuit-flow)

<p>
  <img src="previews/competition.png" alt="竞赛进度，显示各组完成数和等待打样的任务" width="31%">
  <img src="previews/day.png" alt="今日日程，按时间排列任务和提醒" width="31%">
  <img src="previews/add.png" alt="添加任务，选择日期、提醒和项目" width="31%">
</p>

## 用一场比赛试试

在「项目」里点「新建竞赛」，输入题目和可选的截止日期。应用会生成下面 15 个检查项，点分组名称即可切换清单。

| 分组 | 默认检查项 |
| --- | --- |
| PCB 设计 | 接口与引脚分配、原理图与封装、布局布线、DRC 与打样、焊接检查 |
| 代码开发 | 工程与下载流程、外设驱动、核心功能、异常与边界条件、冻结参赛版本 |
| 整机调试 | 各路供电、模块测试、软硬件联调、指标实测与记录、模拟现场演示 |

例如，板子还没寄到，可以点开「焊接并检查板卡」，把受阻原因写成「等板厂发货」。切到代码组，页面上方仍会显示这条原因。收到板子后清空原因，完成检查再勾选任务。

- **进度**按已完成项数计算，每项权重相同。三组分别完成 4、3、2 项时，总进度为 9/15，即 60%。增删任务后会重新计算。
- **排期**由你决定。模板任务默认不占用今日日程，可以在「清单」中查看。比赛截止日期用于倒计时，需要提醒时请给具体任务设置日期和时间。
- **分组**可以改名，也可以按赛题增加「电源模块」「技术报告」等分组。删除项目后，任务仍保留在「清单」里。

## 安装与日常使用

1. 下载仓库根目录的 [一页清单.apk](./一页清单.apk)，传到 Android 8.0 或以上的手机安装。建议使用较新的 Android 系统 WebView。安装后桌面名称为「一页清单」。
2. 在「日程」点右下角的 **＋**。粘贴多行文本时，每行生成一项任务。连续输入可以点「保存并再记一条」。
3. 点「设置时间」选择提醒时刻。首次设置请允许通知。如页面出现「去设置」，按提示检查通知和闹钟权限。缺少准时闹钟权限或系统限制后台活动时，提醒可能延迟。
4. 点任务左侧圆圈完成任务，误点可以撤销。逾期未完成的任务会保留在今天的日程里。

**数据仅保存在当前设备。** 应用无需账号，不申请联网权限，暂不支持跨设备同步或多人协作。卸载或清除应用数据会移除本地清单。

## 开发

界面使用原生 HTML、CSS 和 JavaScript，Android 宿主用 Java 编写。WebView 从安装包内加载页面，系统通过 AlarmManager 调度本地通知。

| 目录 | 内容 |
| --- | --- |
| [www](www/) | 清单、竞赛模板、日期和提醒逻辑 |
| [android](android/) | WebView 宿主、通知渠道、闹钟调度和开机恢复 |
| [scripts](scripts/) | 应用与仪器测试 APK 的构建脚本 |
| [tests](tests/) | 核心逻辑、浏览器交互和 Android 仪器测试 |
| [previews](previews/) | 界面截图，使用示例数据 |

### 从源码构建

在 macOS 或 Linux 上准备 Bash、JDK 17、Android SDK Platform 35、Build Tools 35.0.0、zip 和 openssl。将 `JAVA_HOME` 和 `ANDROID_HOME` 分别指向 JDK 和 Android SDK 目录。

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
node tests/ui.cjs
node tests/contest.cjs
```

Android 15 模拟器已验证竞赛进度、设置及取消提醒，以及应用退到后台后同时收到两条任务通知。不同品牌手机的锁屏和省电策略仍需真机验证。运行 [Android 仪器测试](tests/android/) 请使用独立测试设备，测试会写入示例任务并替换提醒队列。
