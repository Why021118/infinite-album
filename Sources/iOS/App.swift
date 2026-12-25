import UIKit
import UniformTypeIdentifiers
import WebKit

@main
@MainActor final class App: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication, configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let config = UISceneConfiguration(name: nil, sessionRole: session.role)
    config.delegateClass = StudioScene.self
    return config
  }
}

@MainActor final class StudioScene: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  func scene(
    _ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions
  ) {
    guard let scene = scene as? UIWindowScene else { return }
    let w = UIWindow(windowScene: scene)
    w.overrideUserInterfaceStyle = .dark
    w.rootViewController = Studio()
    w.makeKeyAndVisible()
    window = w
  }
}

@MainActor
final class Studio: UIViewController, WKNavigationDelegate, WKScriptMessageHandlerWithReply,
  UIDocumentPickerDelegate
{
  private var library: Library!
  private var web: WKWebView!
  private typealias Reply = @MainActor @Sendable (Any?, String?) -> Void
  private var choosingFolder: Reply?
  private var saving: (file: URL, id: String, thumb: String, callback: Reply)?
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor(white: 0.085, alpha: 1)
    do {
      let root = try FileManager.default.url(
        for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      library = try Library(
        root: root.appendingPathComponent("Library"),
        samples: Bundle.main.resourceURL!.appendingPathComponent("Samples"))
    } catch {
      let label = UILabel(frame: view.bounds)
      label.text = "照片库载入失败，请检查可用空间后重试"
      label.textAlignment = .center
      view.addSubview(label)
      return
    }
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "bridge")
    config.userContentController.addUserScript(
      WKUserScript(
        source: "window.photoPlatform='iOS'", injectionTime: .atDocumentStart,
        forMainFrameOnly: true))
    web = WKWebView(frame: .zero, configuration: config)
    web.isOpaque = false
    web.navigationDelegate = self
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.scrollView.bounces = false
    web.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(web)
    let area = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      web.topAnchor.constraint(equalTo: area.topAnchor),
      web.bottomAnchor.constraint(equalTo: area.bottomAnchor),
      web.leadingAnchor.constraint(equalTo: area.leadingAnchor),
      web.trailingAnchor.constraint(equalTo: area.trailingAnchor),
    ])
    let index = Bundle.main.url(forResource: "index", withExtension: "html")!
    web.loadFileURL(index, allowingReadAccessTo: index)
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(
      action.request.url == Bundle.main.url(forResource: "index", withExtension: "html")
        ? .allow : .cancel)
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { library.batch.close(); webView.reload() }
  func userContentController(
    _ controller: WKUserContentController, didReceive m: WKScriptMessage,
    replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void
  ) {
    guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.isFileURL == true,
      let a = m.body as? [String: Any]
    else {
      replyHandler(nil, "无法访问照片库")
      return
    }
    do {
      if a["op"] as? String == "batchStart" {
        guard choosingFolder == nil, saving == nil else { throw PhotoError.invalid }
        choosingFolder = replyHandler
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
        picker.delegate = self
        present(picker, animated: true)
        return
      }
      if a["op"] as? String != "save" {
        try library.request(a, replyHandler: replyHandler)
        return
      }
      guard saving == nil, let name = a["name"] as? String,
        (name as NSString).lastPathComponent == name,
        let id = a["id"] as? String, let thumb = a["thumb"] as? String,
        let raw = a["data"] as? String, let comma = raw.firstIndex(of: ","),
        ["data:image/jpeg;base64", "data:image/png;base64"].contains(String(raw[..<comma])),
        let data = Data(base64Encoded: String(raw[raw.index(after: comma)...]))
      else { throw PhotoError.invalid }
      let directory = FileManager.default.temporaryDirectory.appendingPathComponent(
        UUID().uuidString)
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      let file = directory.appendingPathComponent(name)
      try data.write(to: file, options: .withoutOverwriting)
      saving = (file, id, thumb, replyHandler)
      let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
      picker.delegate = self
      present(picker, animated: true)
    } catch { replyHandler(nil, "操作失败，请检查文件与可用空间") }
  }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(nil) }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL])
  { finish(urls.first) }
  private func finish(_ url: URL?) {
    if let callback = choosingFolder {
      choosingFolder = nil
      guard let url else { callback(false, nil); return }
      do { callback(try library.batch.begin(url, library: library.root), nil) }
      catch { callback(nil, "无法创建导出文件夹") }
      return
    }
    guard let task = saving else { return }
    saving = nil
    try? FileManager.default.removeItem(at: task.file.deletingLastPathComponent())
    guard let url else {
      task.callback(false, nil)
      return
    }
    try? library.recordExport(task.id, name: url.lastPathComponent, thumb: task.thumb)
    task.callback(url.lastPathComponent, nil)
  }
}
