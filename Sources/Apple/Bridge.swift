import Foundation

extension Library {
  // Both Apple hosts use this protocol. Only pickers and save dialogs are platform-specific.
  func request(
    _ a: [String: Any], replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void
  ) throws {
    let id = a["id"] as? String ?? ""
    let value = a["value"] as? String ?? ""
    switch a["op"] as? String {
    case "organize":
      guard let command = a["command"] as? String, let ids = a["ids"] as? [String] else { throw PhotoError.invalid }
      replyHandler(try organize(command, ids: ids, preferences: value), nil)
    case "batchEnd":
      batch.close()
      replyHandler(true, nil)
    case "batchSave":
      guard let name = a["name"] as? String, let thumb = a["thumb"] as? String,
        let raw = a["data"] as? String, let comma = raw.firstIndex(of: ","),
        raw.utf8.count < 360_000_000,
        raw[..<comma] == (name.hasSuffix(".png") ? "data:image/png;base64" : "data:image/jpeg;base64"),
        let bytes = Data(base64Encoded: String(raw[raw.index(after: comma)...]))
      else { throw PhotoError.invalid }
      try writeCopy(bytes, to: batch.destination(name), photo: id)
      let logged = (try? recordExport(id, name: name, thumb: thumb)) != nil
      replyHandler(["name": name, "logged": logged], nil)
    case "catalog": replyHandler(try self.catalog(), nil)
    case "edit":
      try self.persist(id, value)
      replyHandler(true, nil)
    case "prefs":
      try self.preferences(value)
      replyHandler(true, nil)
    case "original":
      let file = try self.source(id)
      Task {
        do {
          let image = try await Task.detached(priority: .userInitiated) { try originalData(file) }
            .value
          replyHandler(image, nil)
        } catch { replyHandler(nil, "原片不可用，请重新导入") }
      }
    case "subjects":
      let create = a["create"] as? Bool ?? false
      Task {
        do { replyHandler(try await self.subjectMap(id, create: create), nil) } catch {
          replyHandler(nil, "无法读取主体轮廓")
        }
      }
    case "measure":
      let box = a["box"] as? [Double]
      let refresh = a["refresh"] as? Bool ?? false
      Task {
        do {
          replyHandler(try await self.report(id, manual: box, refresh: refresh), nil)
        } catch { replyHandler(nil, "测评未完成，请检查原片") }
      }
    case "review":
      guard let encoded = a["data"] as? String,
        encoded.utf8.count < 360_000_000,
        let comma = encoded.firstIndex(of: ","),
        ["data:image/jpeg;base64", "data:image/png;base64"].contains(String(encoded[..<comma]))
      else { throw PhotoError.invalid }
      let box = a["box"] as? [Double]
      Task {
        do {
          let raw = try await self.report(id, manual: box, refresh: false)
          let baseline = try JSONDecoder().decode(Report.self, from: Data(raw.utf8))
          let report = try await Task.detached(priority: .userInitiated) {
            guard let data = Data(base64Encoded: String(encoded[encoded.index(after: comma)...]))
            else { throw PhotoError.invalid }
            return try json(remeasure(data, matching: baseline))
          }.value
          replyHandler(["before": raw, "after": report], nil)
        } catch { replyHandler(nil, "成片复测失败") }
      }
    case "drop":
      guard let data = Data(base64Encoded: value), let name = a["file"] as? String else {
        throw PhotoError.invalid
      }
      let (row, fresh) = try self.add(data, file: name)
      replyHandler(["asset": try json(row), "fresh": fresh], nil)
    default: throw PhotoError.invalid
    }
  }
}
