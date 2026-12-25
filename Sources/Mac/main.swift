import Cocoa
import UniformTypeIdentifiers
import WebKit

@MainActor
final class LocalApp: NSObject, NSApplicationDelegate, WKUIDelegate,
  WKScriptMessageHandlerWithReply, WKNavigationDelegate
{
  var win: NSWindow!
  var web: WKWebView!
  var library: Library!
  #if TEST
    let qa = true
  #else
    let qa = false
  #endif
  func applicationDidFinishLaunching(_ note: Notification) {
    let config = WKWebViewConfiguration()
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "bridge")
    config.websiteDataStore = .nonPersistent()
    do {
      let store: URL
      #if TEST
        store = URL(fileURLWithPath: CommandLine.arguments[1])
      #else
        store = try FileManager.default.url(
          for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
        ).appendingPathComponent("Photo Local/Library")
      #endif
      library = try Library(
        root: store, samples: Bundle.main.resourceURL!.appendingPathComponent("Samples"))
    } catch {
      if qa {
        print(error)
        exit(2)
      }
      let alert = NSAlert()
      alert.messageText = "无法打开照片库"
      alert.informativeText = "请检查可用磁盘空间和照片库的访问权限。为保护现有数据，未重建照片库。"
      alert.runModal()
      NSApp.terminate(nil)
      return
    }
    web = WKWebView(frame: .zero, configuration: config)
    web.uiDelegate = self
    web.navigationDelegate = self
    web.underPageBackgroundColor = NSColor(white: 0.085, alpha: 1)
    let scr = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
    let frame = NSRect(
      x: 0, y: 0, width: min(1470, scr.width - 44), height: min(940, scr.height - 36))
    win = NSWindow(
      contentRect: frame,
      styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
      backing: .buffered, defer: false)
    win.title = "无限相册 1.0.1"
    win.titleVisibility = .hidden
    win.titlebarAppearsTransparent = true
    win.appearance = NSAppearance(named: .darkAqua)
    win.contentView = web
    win.minSize = NSSize(width: 930, height: 615)
    win.isReleasedWhenClosed = false
    win.center()
    let menu = NSMenu()
    NSApp.mainMenu = menu
    func group(_ title: String) -> NSMenu {
      let i = NSMenuItem()
      menu.addItem(i)
      let m = NSMenu(title: title)
      i.submenu = m
      return m
    }
    let about = group("无限相册")
    about.addItem(
      withTitle: "关于无限相册",
      action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    about.addItem(withTitle: "设置…", action: #selector(settings), keyEquivalent: ",")
    about.addItem(.separator())
    about.addItem(
      withTitle: "隐藏无限相册", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    about.addItem(
      withTitle: "退出无限相册", action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q")
    let file = group("文件")
    file.addItem(withTitle: "导入照片…", action: #selector(open), keyEquivalent: "o")
    file.addItem(withTitle: "导出照片…", action: #selector(exportPhoto), keyEquivalent: "e")
    file.addItem(
      withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    let edit = group("编辑")
    edit.addItem(withTitle: "撤销调整", action: #selector(back), keyEquivalent: "z")
    edit.addItem(withTitle: "重做调整", action: #selector(forward), keyEquivalent: "Z")
    edit.addItem(.separator())
    for (title, sel, key) in [
      ("剪切", "cut:", "x"), ("复制", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a"),
    ] {
      edit.addItem(withTitle: title, action: Selector(sel), keyEquivalent: key)
    }
    let window = group("窗口")
    window.addItem(
      withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    window.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
    window.addItem(
      withTitle: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"
    ).keyEquivalentModifierMask = [.control, .command]
    if let url = Bundle.main.url(forResource: "index", withExtension: "html") {
      web.loadFileURL(url, allowingReadAccessTo: url)
    }
    if !qa {
      win.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
    } else {
      DispatchQueue.main.asyncAfter(
        deadline: .now() + (CommandLine.arguments[2].hasSuffix("/stress.js") ? 600 : 65)
      ) {
        print("Timed out")
        exit(3)
      }
    }
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    if qa {
      print("WebKit content process terminated")
      exit(7)
    }
    library.batch.close()
    let alert = NSAlert()
    alert.messageText = "预览已中断"
    alert.informativeText = "将重新载入本机图库。未写入的调整可能丢失，请检查最近编辑。"
    alert.addButton(withTitle: "重新载入")
    alert.beginSheetModal(for: win) { _ in webView.reload() }
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  @objc func settings() { web.evaluateJavaScript("action('settings')") }
  @objc func open() { web.evaluateJavaScript("action('import')") }
  @objc func exportPhoto() { web.evaluateJavaScript("action('go:4')") }
  @objc func back() { web.evaluateJavaScript("action('undo')") }
  @objc func forward() { web.evaluateJavaScript("action('redo')") }
  func pick() {
    let picker = NSOpenPanel()
    picker.allowedContentTypes = [.jpeg, .png, .heic, .webP, .heif]
    picker.allowsMultipleSelection = true
    picker.canChooseDirectories = false
    picker.beginSheetModal(for: win) { [weak self] result in
      guard let self = self, result == .OK else { return }
      Task { @MainActor in
        var added = [Asset]()
        var duplicates = 0
        var errors = 0
        for url in picker.urls {
          do {
            let (a, fresh) = try autoreleasepool {
              try self.library.add(
                Data(contentsOf: url, options: .mappedIfSafe), file: url.lastPathComponent)
            }
            if !fresh { duplicates += 1 }
            added.append(a)
          } catch { errors += 1 }
          await Task.yield()
        }
        self.web.callAsyncJavaScript(
          "acceptBatch(JSON.parse(rows),duplicates,errors)",
          arguments: [
            "rows": (try? json(added)) ?? "[]", "duplicates": duplicates, "errors": errors,
          ], in: nil, in: .page, completionHandler: nil)
      }
    }
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    if url.isFileURL && url.lastPathComponent == "index.html" {
      decisionHandler(.allow)
      return
    }
    if action.navigationType == .linkActivated && url.scheme == "https"
      && url.host == "images.unsplash.com"
    {
      NSWorkspace.shared.open(url)
    }
    decisionHandler(.cancel)
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive m: WKScriptMessage,
    replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void
  ) {
    guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.isFileURL == true else {
      replyHandler(nil, "此页面不能访问照片库")
      return
    }
    if let cmd = m.body as? String {
      if cmd == "open" { pick() }
      if cmd == "reveal" { NSWorkspace.shared.open(library.root) }
      if cmd == "drag", let event = NSApp.currentEvent, event.type == .leftMouseDown {
        win.performDrag(with: event)
      }
      replyHandler(true, nil)
      return
    }
    guard let a = m.body as? [String: Any] else {
      replyHandler(nil, "读取失败")
      return
    }
    let id = a["id"] as? String ?? ""
    #if TEST
    let value = a["value"] as? String ?? ""
    #endif
    do {
      switch a["op"] as? String {
      #if TEST
        case "timing":
          FileHandle.standardError.write(Data((value + "\n").utf8))
          replyHandler(true, nil)
      #endif
      case "archiveLibrary":
        let source = library.root
        let run: @MainActor (URL) -> Void = { destination in
          Task {
            do {
              let name = try await Task.detached(priority: .userInitiated) {
                try archiveLibrary(source, in: destination)
              }.value
              replyHandler(name, nil)
            } catch { replyHandler(nil, "图库备份失败，请检查原片、可用空间及权限") }
          }
        }
        #if TEST
          run(source.deletingLastPathComponent())
        #else
          let panel = NSOpenPanel()
          panel.title = "选择完整图库备份位置"
          panel.message = "会新建一个备份文件夹，包含最近删除中的原片。"
          panel.canChooseDirectories = true
          panel.canChooseFiles = false
          panel.canCreateDirectories = true
          panel.beginSheetModal(for: win) { result in
            guard result == .OK, let url = panel.url else { replyHandler(false, nil); return }
            run(url)
          }
        #endif
      case "batchStart":
        #if TEST
          let root = library.root.deletingLastPathComponent()
          replyHandler(try library.batch.begin(root, library: library.root), nil)
        #else
          let panel = NSOpenPanel()
          panel.title = "选择批量导出位置"
          panel.message = "会新建一个「无限相册」文件夹，已存在的文件不会被覆盖。"
          panel.canChooseFiles = false
          panel.canChooseDirectories = true
          panel.canCreateDirectories = true
          panel.allowsMultipleSelection = false
          panel.beginSheetModal(for: win) { [weak self] result in
            guard let self, result == .OK, let url = panel.url else {
              replyHandler(false, nil)
              return
            }
            do { replyHandler(try self.library.batch.begin(url, library: self.library.root), nil) }
            catch { replyHandler(nil, "请选择照片库以外的可写文件夹") }
          }
        #endif
      case "save":
        guard let name = a["name"] as? String, let encoded = a["data"] as? String,
          let thumb = a["thumb"] as? String,
          let header = encoded.split(separator: ",").first,
          ["data:image/jpeg;base64", "data:image/png;base64"].contains(String(header)),
          let data = Data(base64Encoded: String(encoded.dropFirst(header.count + 1)))
        else { throw PhotoError.invalid }
        #if TEST
          let destination = library.root.deletingLastPathComponent().appendingPathComponent(
            (name as NSString).lastPathComponent)
          try library.export(data, to: destination, photo: id, thumb: thumb)
          replyHandler(destination.lastPathComponent, nil)
        #else
          let savePanel = NSSavePanel()
          savePanel.title = "导出照片副本"
          savePanel.message = "请选择新文件名，照片库和现有文件不会被覆盖。"
          savePanel.allowedContentTypes = [name.hasSuffix(".png") ? .png : .jpeg]
          savePanel.nameFieldStringValue = name
          savePanel.canCreateDirectories = true
          savePanel.beginSheetModal(for: win) { [weak self] response in
            guard response == .OK, let url = savePanel.url, let self else {
              replyHandler(false, nil)
              return
            }
            do {
              try self.library.export(data, to: url, photo: id, thumb: thumb)
              replyHandler(url.lastPathComponent, nil)
            } catch { replyHandler(nil, "请在照片库之外选择一个新文件名并检查可用空间") }
          }
        #endif
      default: try library.request(a, replyHandler: replyHandler)
      }
    } catch { replyHandler(nil, "本地读写失败，请检查文件格式或可用空间") }
  }
  #if TEST
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      guard let test = try? String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8) else {
        print("Missing test script")
        exit(4)
      }
      webView.callAsyncJavaScript(test, arguments: [:], in: nil, in: .page) { v in
        switch v {
        case .success(let value):
          print(value)
          if CommandLine.arguments.count > 3 {
            let config = WKSnapshotConfiguration()
            config.snapshotWidth = 1430
            webView.takeSnapshot(with: config) { image, error in
              guard let data = image?.tiffRepresentation,
                let png = NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:])
              else { exit(5) }
              do {
                try png.write(to: URL(fileURLWithPath: CommandLine.arguments[3]))
                exit(0)
              } catch { exit(6) }
            }
          } else {
            exit(0)
          }
        case .failure(let err):
          print(err as NSError)
          exit(1)
        }
      }
    }
  #endif
}
let app = NSApplication.shared
let delegate = LocalApp()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
