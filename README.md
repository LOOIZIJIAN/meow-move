# Setlog

[![Android](https://github.com/LOOIZIJIAN/meow-move/actions/workflows/android.yml/badge.svg)](https://github.com/LOOIZIJIAN/meow-move/actions/workflows/android.yml)

离线 Android 训练日志，支持力量、有氧、体测记录和阶段目标。

![Setlog 的训练看板、记组键盘和训练历史](docs/setlog/overview.jpg)

## 5.0.0

- 首页展示本周目标和最近 12 周的训练日历。点击左侧的本周次数可调整周目标，点击方格图可进入训练历史。
- 选择三分化、五分化或自选部位后开始训练。记组时可沿用上次成绩、标记组类型与动作标准、启动休息计时。支持训练模板、独立有氧和混合训练。
- 「趋势」可查看同重量次数、达标重量、估算 1RM、容量、肌群与全身统计。减脂记录支持按日补录、7 日均重、腰围、体脂率与阶段目标。
- 「目标」集中显示力量目标、里程碑、待核对组和实际达标日期。「我的 → 外观与触感」可选择深色、浅色或跟随系统，以及按键触感。
- 移除养成、虚拟货币、兑换和装扮。旧版的已达标提示记录仅用于防止重复提醒。个人纪录和每周目标继续使用训练记录计算。

![趋势、力量目标和组间计时](docs/setlog/training.jpg)

截图来自 Android 模拟器，使用演示数据。

## 升级与备份

Setlog 沿用 Android 应用 ID `app.meowmove`、数据库、签名配置及旧版 JSON 的 `app` 和 `schema` 字段。请用相同签名覆盖安装。建议先在「我的 → 备份 JSON」保留一份独立备份，避免卸载清除数据。

首次写回新版本数据前，Android 会先保留本机快照。导入旧记录时保留训练、模板、目标、体测、休息计时和偏好设置，清理已下线的养成字段和旧主题选项。旧备份仍可导入。原有自动备份和计划文件继续使用已授权的位置。新导出的训练日志默认保存到 `Download/Setlog`，也可另选位置。完整 JSON 包含私人数据，请妥善保存。Markdown 的减脂记录和减脂备注均需主动选择。

## 本地构建

需要 JDK 17、Android SDK Platform 36 和 Node.js。支持 Android 9（API 28）及以上版本；Gradle 8.13 和 Android Gradle Plugin 8.13.2 已固定版本。

```sh
git clone https://github.com/LOOIZIJIAN/meow-move.git
cd meow-move
```

设置 `ANDROID_HOME` 指向本机 Android SDK，或在未跟踪的 `local.properties` 中写入 `sdk.dir=<本机 SDK 路径>`。

```sh
node --test tests/*.test.cjs
./gradlew :app:assembleDebug :app:lintRelease
```

输出：`app/build/outputs/apk/debug/app-debug.apk`。首次构建需要网络下载 Gradle 与 Android 工具；前端资源均已打包，无需 npm 安装。

GitHub Actions 自动运行模型测试、Android 构建与 lint，并提供 `meow-move-debug` APK 构建产物。Debug APK 使用开发签名；已有个人签名版本需要原签名才能更新。

正式签名配置在被 Git 忽略的 `signing/` 目录中：`meow-move.jks` 与 `signing.properties`，后者包含 `storePassword`、`keyPassword`，别名为 `meow-move`。配置完成后运行 `./gradlew :app:assembleRelease`。未配置时 Release 构建也会使用开发签名。签名材料应保留在本机备份中。

可选的界面测试在独立浏览器环境中使用虚构记录，覆盖窄屏和常规手机尺寸。安装了 Playwright Core 及其匹配的 Chromium 后，运行 `node scripts/smoke-ui.cjs`。也可用 `PLAYWRIGHT_CORE` 指定本机模块路径。此依赖仅用于测试。


在装有 Playwright Core 和 Chromium 的开发机上运行两条界面回归测试。

```sh
node scripts/smoke-ui.cjs
node scripts/smoke-progress.cjs
```

## 笔记导入格式

可导入带日期标题、动作名称和编号组的 Markdown，例如下面的虚构记录：

```text
# 练胸 2/1/2000
杠铃卧推
1. 20kg*10, 2min
2. 22.5kg*8, 2.5min
下斜推胸（单边）
1. 10kg*10, 2min
2. 10kg*9,
```

未记录的单位或休息保持缺失；左右不同次数和递减组保留原文，复杂组不会并入普通重量趋势。

## 技术与版本记录

前端使用应用内打包的 HTML、CSS、JavaScript 和 Lucide 线性图标。Android 原生层负责本地存储、文件选择与校验、系统提醒和计时。图标授权见 [Lucide 许可](app/src/main/assets/LUCIDE-LICENSE.txt)。[历史版本说明](docs/releases-through-4.md) 中的截图、旧功能和说明仅适用于对应历史版本。
