import CryptoKit
import Foundation
import SQLite3

struct Sample: Codable {
  let title: String, file: String, source: String, sha256: String
}
struct Asset: Codable, Sendable {
  var id: String, file: String, metadata: Metadata, thumb: String, created: Double, sample: Bool
}
func digest(_ bytes: Data) -> String {
  SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
}
func json<T: Encodable>(_ object: T) throws -> String {
  String(decoding: try JSONEncoder().encode(object), as: UTF8.self)
}
func parse<T: Decodable>(_ text: String, as: T.Type) throws -> T {
  try JSONDecoder().decode(T.self, from: Data(text.utf8))
}

private final class DB {
  var handle: OpaquePointer?
  init(_ url: URL) throws {
    guard sqlite3_open(url.path, &handle) == SQLITE_OK else { throw PhotoError.storage }
    sqlite3_busy_timeout(handle, 3000)
  }
  deinit { sqlite3_close(handle) }
  @discardableResult func run(_ sql: String, _ values: [String] = []) throws -> [[String]] {
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(handle, sql, -1, &stmt, nil) == SQLITE_OK else {
      throw PhotoError.storage
    }
    defer { sqlite3_finalize(stmt) }
    for (i, v) in values.enumerated() {
      guard
        sqlite3_bind_text(
          stmt, Int32(i + 1), v, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self))
          == SQLITE_OK
      else { throw PhotoError.storage }
    }
    var result = [[String]]()
    while true {
      let code = sqlite3_step(stmt)
      if code == SQLITE_DONE { return result }
      guard code == SQLITE_ROW else { throw PhotoError.storage }
      result.append(
        (0..<sqlite3_column_count(stmt)).map { sqlite3_column_text(stmt, $0).map { String(cString: $0) } ?? "" })
    }
  }
}

@MainActor final class Library {
  let root: URL
  let batch = BatchFolder()
  let samples: URL
  private let db: DB
  private var sampleURLs = [String: URL]()
  private var sampleOrder = [String]()
  private var items = [String: Asset]()
  // Vision observations can change across OS releases.
  static let engine = "0.4.3-" + ProcessInfo.processInfo.operatingSystemVersionString
  init(root: URL, samples: URL) throws {
    self.root = root
    self.samples = samples
    let files = FileManager.default
    try files.createDirectory(
      at: root.appendingPathComponent("Originals"), withIntermediateDirectories: true)
    db = try DB(root.appendingPathComponent("Catalog.sqlite"))
    try db.run("PRAGMA foreign_keys = ON")
    try db.run(
      "CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, asset TEXT NOT NULL, edits TEXT NOT NULL DEFAULT '{}')"
    )
    try db.run(
      "CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY REFERENCES photos(id), version TEXT NOT NULL, data TEXT NOT NULL)"
    )
    try db.run("CREATE TABLE IF NOT EXISTS preferences(key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    try db.run(
      "CREATE TABLE IF NOT EXISTS exports(seq INTEGER PRIMARY KEY, photo TEXT NOT NULL REFERENCES photos(id), name TEXT NOT NULL, time REAL NOT NULL, thumb TEXT NOT NULL)"
    )
    try db.run(
      "CREATE TABLE IF NOT EXISTS subjectMaps(id TEXT PRIMARY KEY REFERENCES photos(id), data TEXT NOT NULL)"
    )
    try db.run("CREATE TABLE IF NOT EXISTS trash(id TEXT PRIMARY KEY REFERENCES photos(id), time TEXT NOT NULL)")
    try db.run("CREATE TABLE IF NOT EXISTS checkpoint(id TEXT PRIMARY KEY REFERENCES photos(id), edits TEXT NOT NULL)")
    try db.run("CREATE TABLE IF NOT EXISTS discarded(id TEXT PRIMARY KEY, format TEXT NOT NULL)")
    _ = try cleanDiscarded()
    for row in try db.run("SELECT id,asset FROM photos") {
      let a = try parse(row[1], as: Asset.self)
      guard row[0] == a.id, a.id.count == 64, a.id.allSatisfy(\.isHexDigit),
        ["jpg", "jpeg", "heic", "heif", "png", "webp"].contains(a.metadata.format)
      else { throw PhotoError.invalid }
      items[a.id] = a
    }
    let list = try JSONDecoder().decode(
      [Sample].self, from: Data(contentsOf: samples.appendingPathComponent("manifest.json")))
    for sample in list {
      let url = samples.appendingPathComponent(sample.file)
      sampleURLs[sample.sha256] = url
      sampleOrder.append(sample.sha256)
      if items[sample.sha256] == nil {
        let data = try Data(contentsOf: url)
        guard digest(data) == sample.sha256 else { throw PhotoError.invalid }
        _ = try add(data, file: sample.title + ".jpg", sample: true)
      }
    }
  }
  // Catalog changes commit first. A persistent queue makes interrupted file
  // cleanup retryable and never accepts a path from the web view.
  private func cleanDiscarded() throws -> Int {
    let files = FileManager.default
    var failed = 0
    try db.run("BEGIN IMMEDIATE")
    do {
      for row in try db.run("SELECT id,format FROM discarded") {
        let id = row[0], ext = row[1]
        guard id.count == 64, id.allSatisfy(\.isHexDigit),
          ["jpg","jpeg","png","heic","heif","webp"].contains(ext) else { throw PhotoError.invalid }
        if try db.run("SELECT id FROM photos WHERE id=?", [id]).isEmpty {
          let url = root.resolvingSymlinksInPath().appendingPathComponent("Originals/\(id.prefix(2))/\(id).\(ext)")
          guard url.resolvingSymlinksInPath().path == url.path else { failed += 1; continue }
          if files.fileExists(atPath: url.path) {
            do {
              guard digest(try Data(contentsOf: url, options: .mappedIfSafe)) == id else {
                failed += 1; continue
              }
              try files.removeItem(at: url)
            } catch { failed += 1; continue }
          }
        }
        try db.run("DELETE FROM discarded WHERE id=?", [id])
      }
      try db.run("COMMIT")
    } catch {
      _ = try? db.run("ROLLBACK")
      throw error
    }
    return failed
  }

  func organize(_ command: String, ids: [String], preferences: String) throws -> Int {
    let checkpoint = ["backup","recover"].contains(command)
    guard checkpoint || (["trash","restore","purge"].contains(command) && !ids.isEmpty
      && Set(ids).count == ids.count) else { throw PhotoError.invalid }
    try db.run("BEGIN IMMEDIATE")
    do {
      if command == "backup" {
        try db.run("DELETE FROM checkpoint")
        try db.run("INSERT INTO checkpoint SELECT id,edits FROM photos")
        try db.run("INSERT OR REPLACE INTO preferences VALUES('backupTime',?)",
                   [String(Date().timeIntervalSince1970 * 1000)])
      } else if command == "recover" {
        try db.run("UPDATE photos SET edits=(SELECT edits FROM checkpoint WHERE id=photos.id) WHERE id IN (SELECT id FROM checkpoint)")
      } else {
        for id in ids {
          guard let asset = items[id], !asset.sample else { throw PhotoError.invalid }
          let existing = try db.run("SELECT id FROM trash WHERE id=?", [id])
          if command == "trash" {
            guard existing.isEmpty else { throw PhotoError.invalid }
            try db.run("INSERT INTO trash VALUES(?,?)", [id,String(Date().timeIntervalSince1970 * 1000)])
          } else {
            guard !existing.isEmpty else { throw PhotoError.invalid }
            try db.run("DELETE FROM trash WHERE id=?", [id])
            if command == "purge" {
              try db.run("INSERT OR REPLACE INTO discarded VALUES(?,?)", [id,asset.metadata.format])
              try db.run("DELETE FROM exports WHERE photo=?", [id])
              for table in ["reports","subjectMaps","checkpoint","photos"] {
                try db.run("DELETE FROM \(table) WHERE id=?", [id])
              }
            }
          }
        }
        if command == "purge" { try self.preferences(preferences) }
      }
      try db.run("COMMIT")
    } catch {
      _ = try? db.run("ROLLBACK")
      throw error
    }
    if command == "purge" {
      for id in ids { items.removeValue(forKey:id) }
      return (try? cleanDiscarded()) ?? ids.count
    }
    return 0
  }
  func source(_ id: String) throws -> URL {
    guard let a = items[id] else { throw PhotoError.unavailable }
    if a.sample {
      guard let url = sampleURLs[id] else { throw PhotoError.unavailable }
      return url
    }
    return root.appendingPathComponent("Originals/\(id.prefix(2))/\(id).\(a.metadata.format)")
  }
  func add(_ data: Data, file: String, sample: Bool = false) throws -> (Asset, Bool) {
    guard data.count < 160_000_000 else { throw PhotoError.tooLarge }
    let id = digest(data)
    if let a = items[id] {
      let url = try source(id)
      if !a.sample && !FileManager.default.fileExists(atPath: url.path) {
        try FileManager.default.createDirectory(
          at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url, options: .atomic)
      }
      return (a, false)
    }
    if !sample { try requireCapacity(root, bytes: data.count) }
    let src = try decoded(data)
    let meta = try Metadata(src, bytes: data.count)
    let thumb = try encoded(preview(src, maxEdge: 480))
    let item = Asset(
      id: id, file: (file as NSString).lastPathComponent, metadata: meta,
      thumb: "data:image/jpeg;base64," + thumb.base64EncodedString(),
      created: sample ? 0 : Date().timeIntervalSince1970 * 1000, sample: sample)
    items[id] = item
    var written: URL?
    do {
      if !sample {
        let url = try source(id)
        try FileManager.default.createDirectory(
          at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if !FileManager.default.fileExists(atPath: url.path) {
          try data.write(to: url, options: .atomic)
          written = url
        } else if digest(try Data(contentsOf: url)) != id {
          throw PhotoError.invalid
        }
      }
      try db.run("INSERT INTO photos(id,asset) VALUES(?,?)", [id, try json(item)])
    } catch {
      items[id] = nil
      if let written { try? FileManager.default.removeItem(at: written) }
      throw error
    }
    return (item, true)
  }
  func catalog() throws -> [String: Any] {
    var edits = [String: String]()
    for row in try db.run("SELECT id,edits FROM photos") { edits[row[0]] = row[1] }
    let imported = items.values.filter { !$0.sample }.sorted { $0.created > $1.created }
    let all = imported + sampleOrder.compactMap { items[$0] }
    let prefs = try db.run("SELECT value FROM preferences WHERE key='ui'").first?.first ?? "{}"
    let exports = try db.run(
      "SELECT photo,name,time,thumb FROM exports ORDER BY seq DESC LIMIT 100")
    let trash = try db.run("SELECT id,time FROM trash ORDER BY time DESC")
    let backup = try db.run("SELECT value FROM preferences WHERE key='backupTime'").first?.first ?? ""
    return ["trash":trash,"backup":backup,"assets": try json(all), "edits": edits, "preferences": prefs, "exports": exports]
  }
  func persist(_ id: String, _ value: String) throws {
    guard items[id] != nil, value.utf8.count < 1_000_000 else { throw PhotoError.invalid }
    try db.run("UPDATE photos SET edits=? WHERE id=?", [value, id])
  }
  func preferences(_ value: String) throws {
    try db.run("INSERT OR REPLACE INTO preferences(key,value) VALUES('ui',?)", [value])
  }
  func subjectMap(_ id: String, create: Bool) async throws -> String {
    let sql = "SELECT data FROM subjectMaps WHERE id=?"
    if let existing = try db.run(sql, [id]).first?.first { return existing }
    guard create else { throw PhotoError.unavailable }
    let url = try source(id)
    guard
      let value = try await Task.detached(
        priority: .userInitiated,
        operation: {
          try locateSubjects(url).map { try json($0) }
        }
      ).value
    else { return "null" }
    try db.run("INSERT OR IGNORE INTO subjectMaps(id,data) VALUES(?,?)", [id, value])
    return try db.run(sql, [id]).first?.first ?? value
  }
  func report(_ id: String, manual: [Double]?, refresh: Bool) async throws -> String {
    if !refresh, manual == nil,
      let r = try db.run("SELECT data FROM reports WHERE id=? AND version=?", [id, Self.engine])
        .first?.first
    {
      return r
    }
    let file = try source(id)
    let value = try await Task.detached(priority: .userInitiated) {
      try json(analyze(file, manual: manual))
    }.value
    if manual == nil {
      try db.run(
        "INSERT OR REPLACE INTO reports(id,version,data) VALUES(?,?,?)", [id, Self.engine, value])
    }
    return value
  }
  func export(_ data: Data, to url: URL, photo: String, thumb: String) throws {
    try writeCopy(data, to: url, photo: photo)
    try recordExport(photo, name: url.lastPathComponent, thumb: thumb)
  }
  func writeCopy(_ data: Data, to url: URL, photo: String) throws {
    guard items[photo] != nil,
      !url.resolvingSymlinksInPath().path.hasPrefix(root.resolvingSymlinksInPath().path + "/"),
      !FileManager.default.fileExists(atPath: url.path)
    else { throw PhotoError.unavailable }
    try requireCapacity(url.deletingLastPathComponent(), bytes: data.count)
    try data.write(to: url, options: .withoutOverwriting)
  }
  func recordExport(_ photo: String, name: String, thumb: String) throws {
    try db.run(
      "INSERT INTO exports(photo,name,time,thumb) VALUES(?,?,?,?)",
      [photo, name, String(Date().timeIntervalSince1970 * 1000), thumb])
    try db.run(
      "DELETE FROM exports WHERE seq NOT IN (SELECT seq FROM exports ORDER BY seq DESC LIMIT 100)")
  }
}
func originalData(_ url: URL) throws -> String {
  let data = try Data(contentsOf: url, options: .mappedIfSafe)
  let src = try decoded(data)
  let m = try Metadata(src, bytes: data.count)
  if ["heif", "heic"].contains(m.format) {
    return "data:image/png;base64,"
      + (try encoded(preview(src, maxEdge: max(m.width, m.height)), png: true))
      .base64EncodedString()
  }
  return "data:image/\(m.format=="jpg" ? "jpeg" : m.format);base64," + data.base64EncodedString()
}

func requireCapacity(_ directory: URL, bytes: Int) throws {
  if let free = try? directory.resourceValues(forKeys: [.volumeAvailableCapacityKey]).volumeAvailableCapacity,
     free < bytes { throw PhotoError.storage }
}

#if os(macOS)
// Only publish a completed archive. The source catalog stays open in the app.
func archiveLibrary(_ root: URL, in parent: URL) throws -> String {
  let files = FileManager.default
  let base = parent.resolvingSymlinksInPath().standardizedFileURL
  let src = root.resolvingSymlinksInPath().standardizedFileURL
  guard base.isFileURL, base.path != src.path, !base.path.hasPrefix(src.path + "/") else {
    throw PhotoError.invalid
  }
  let name = "无限相册 备份 " + UUID().uuidString
  let stage = base.appendingPathComponent("." + name)
  try files.createDirectory(at: stage, withIntermediateDirectories: false)
  do {
    let copy = stage.appendingPathComponent("Catalog.sqlite")
    let original = try DB(src.appendingPathComponent("Catalog.sqlite"))
    try original.run("VACUUM INTO ?", [copy.path])
    let db = try DB(copy)
    guard try db.run("PRAGMA integrity_check").first?.first == "ok",
      try db.run("PRAGMA foreign_key_check").isEmpty else { throw PhotoError.storage }
    for row in try db.run("SELECT asset FROM photos") {
      let item = try parse(row[0], as: Asset.self)
      if item.sample { continue }
      let id = item.id, ext = item.metadata.format
      guard id.count == 64, id.allSatisfy(\.isHexDigit),
        ["jpg","jpeg","png","heic","heif","webp"].contains(ext) else { throw PhotoError.invalid }
      let key = "Originals/\(id.prefix(2))/\(id).\(ext)"
      let source = src.appendingPathComponent(key), output = stage.appendingPathComponent(key)
      guard source.resolvingSymlinksInPath().path == source.path else { throw PhotoError.invalid }
      try files.createDirectory(at: output.deletingLastPathComponent(), withIntermediateDirectories: true)
      try files.copyItem(at: source, to: output)
      guard digest(try Data(contentsOf: output, options: .mappedIfSafe)) == id else { throw PhotoError.invalid }
    }
    try files.moveItem(at: stage, to: base.appendingPathComponent(name))
    return name
  } catch {
    try? files.removeItem(at: stage)
    throw error
  }
}
#endif
