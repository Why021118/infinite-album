# 无限相册 · Infinite Album

一款面向日常随拍与旅行照片的离线相册。选片、测评、修图和导出都在本机完成，无需账号。各设备独立保存图库。

![无限相册首页](Docs/1.0.1/home.png)

## 从一张照片开始

1. 导入照片或打开内置样片。查看技术分与六维雷达图，缺乏依据的维度显示横线。点选主体可以补充主体测评。
2. 用一键优化、局部调整、白平衡、曲线或八色混色处理照片。切换原图对照效果。
3. 打开经典、人像、风景、天气、城市夜景或生活美食文件夹，试用 25 款风格。也可以选择 4 至 5 款候选盲选，或保存个人预设。
4. 复测成片，以 JPEG 或 PNG 单张或批量导出。清理废片时，先移到「最近删除」，需要时可连同编辑记录一起恢复。

![经典风格与原片对照](Docs/1.0.1/classic.png)

## 1.0.1

应用统一更名为「无限相册」。经典风格以 hs、lk、cs 标记，保留现有预设编号、颜色参数和旧图库的存储路径。升级前建议先备份图库并退出旧版本。应用内的编辑快照不能替代原片备份。

## 本地构建

从项目根目录执行。构建产物保存在 `Release/`，临时文件保存在 `.build/`。需要 Python 3.11 或更新版本、支持 WebAssembly 的 clang 和 clang++。Apple 目标需 macOS、Xcode 和 Swift 6。

| 平台 | 构建方法 |
| --- | --- |
| macOS | Apple 芯片、macOS 14 起。运行 `Scripts/build.sh` 后打开 `Release/无限相册 1.0.1.app`。构建使用本地临时签名。可在支持 `diskutil image create from` 的 Mac 上安装 `ds-store==1.3.4` 后运行 `python3 Scripts/macos.py` 制作安装映像 |
| iPhone | iOS 17 起。运行 `Scripts/ios.sh`，在 Xcode 打开生成的 `Release/iPhone 1.0.1/PhotoLocal.xcodeproj`，设置自己的 Team 和签名后安装 |
| Android | Android 9 起，使用较新的 WebView。设置 `JAVA_HOME`、`ANDROID_HOME` 和位于项目之外的 `PHOTO_KEY` 密钥路径，准备 SDK 35 与构建工具后执行 `Scripts/android.sh`。保管好签名密钥和口令文件 |
| Windows | x64。准备 Node.js 22 或更高版本、Electron 45.8.2 官方 win32-x64 压缩包和 NSIS 3。在 Mac 构建主机运行下方命令 |

```sh
npm ci --prefix Scripts/windows-tools --ignore-scripts
NODE_PATH="$PWD/Scripts/windows-tools/node_modules" python3 Scripts/windows.py "$ELECTRON_ZIP"
python3 Scripts/windows-installer.py "$MAKENSIS"
```

其中 `ELECTRON_ZIP` 为 Electron 压缩包路径，`MAKENSIS` 为 makensis 可执行文件路径。

## 测试与数据

在 Mac 上运行 `Scripts/test.sh`。测试使用独立临时图库，覆盖测评、风格、编辑历史、导入导出、备份、恢复和首次使用。运行后可继续执行 `python3 Scripts/load09.py` 和 `python3 Scripts/recovery09.py` 检查大图、批处理和中断恢复。外部基准数据集不随仓库分发。

- [13 张内置样片的来源与校验信息](Assets/Samples/manifest.json)
- [Lucide 图标许可](Assets/Interface/Lucide-LICENSE.txt)
- [旧图库升级检查](Tests/Benchmarks/1.0.1/upgrade.json)
