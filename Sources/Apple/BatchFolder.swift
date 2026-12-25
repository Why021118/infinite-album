import Foundation

// Only the system picker chooses a parent. A run owns a new directory.
@MainActor final class BatchFolder {
  private var scoped: URL?
  private var folder: URL?

  func begin(_ parent: URL, library: URL) throws -> String {
    close()
    if parent.startAccessingSecurityScopedResource() { scoped = parent }
    do {
      let root = library.resolvingSymlinksInPath().standardizedFileURL.path
      let path = parent.resolvingSymlinksInPath().standardizedFileURL.path
      guard parent.isFileURL, root != path, !path.hasPrefix(root + "/") else {
        throw PhotoError.invalid
      }
      let name = "无限相册 " + UUID().uuidString.prefix(8)
      let output = parent.appendingPathComponent(name, isDirectory: true)
      try FileManager.default.createDirectory(at: output, withIntermediateDirectories: false)
      folder = output
      return name
    } catch {
      close()
      throw error
    }
  }
  func destination(_ name: String) throws -> URL {
    guard let folder, name == (name as NSString).lastPathComponent,
      !name.contains(":"), !name.contains("\\"), name.utf8.count < 240,
      name.hasSuffix(".jpg") || name.hasSuffix(".png")
    else { throw PhotoError.invalid }
    return folder.appendingPathComponent(name)
  }
  func close() {
    folder = nil
    scoped?.stopAccessingSecurityScopedResource()
    scoped = nil
  }
}
