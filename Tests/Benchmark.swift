import Foundation

@main struct Benchmark {
  static func main() throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    for path in CommandLine.arguments.dropFirst() {
      try autoreleasepool {
        let file = URL(fileURLWithPath: path)
        let report = try analyze(file)
        let record = String(decoding: try encoder.encode(report), as: UTF8.self)
        print(file.lastPathComponent + "\t" + record)
      }
    }
  }
}
