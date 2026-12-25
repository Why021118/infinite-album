import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

enum PhotoError: Error {
  case invalid, unavailable, storage, tooLarge
}

func decoded(_ data: Data) throws -> CGImageSource {
  guard let src = CGImageSourceCreateWithData(data as CFData, nil),
    let type = CGImageSourceGetType(src) as String?,
    let uti = UTType(type),
    [UTType.jpeg, .heic, .heif, .png, .webP].contains(where: { uti.conforms(to: $0) }),
    CGImageSourceGetStatus(src) == .statusComplete
  else { throw PhotoError.invalid }
  return src
}
func preview(_ src: CGImageSource, maxEdge: Int) throws -> CGImage {
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: maxEdge,
    kCGImageSourceShouldCacheImmediately: true,
  ]
  guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, options as CFDictionary) else {
    throw PhotoError.invalid
  }
  return cg
}
func encoded(_ image: CGImage, png: Bool = false) throws -> Data {
  let bytes = NSMutableData()
  guard
    let dest = CGImageDestinationCreateWithData(
      bytes, (png ? UTType.png : UTType.jpeg).identifier as CFString, 1, nil)
  else { throw PhotoError.invalid }
  CGImageDestinationAddImage(
    dest, image, [kCGImageDestinationLossyCompressionQuality: 0.84] as CFDictionary)
  guard CGImageDestinationFinalize(dest) else { throw PhotoError.invalid }
  return bytes as Data
}
struct Metadata: Codable, Sendable {
  let width: Int, height: Int, format: String, camera: String, lens: String, date: String,
    shoot: String, profile: String, bytes: Int
  init(_ src: CGImageSource, bytes: Int) throws {
    guard let d = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
      let w = d[kCGImagePropertyPixelWidth] as? Int, let h = d[kCGImagePropertyPixelHeight] as? Int,
      let ti = CGImageSourceGetType(src) as String?, w > 0, h > 0
    else { throw PhotoError.invalid }
    if w > 32000 || h > 32000 || w * h > 80_000_000 { throw PhotoError.tooLarge }
    let rotated = (d[kCGImagePropertyOrientation] as? Int ?? 1) > 4
    width = rotated ? h : w
    height = rotated ? w : h
    self.bytes = bytes
    format = UTType(ti)?.preferredFilenameExtension?.lowercased() ?? "jpg"
    profile = d[kCGImagePropertyProfileName] as? String ?? ""
    let t = d[kCGImagePropertyTIFFDictionary] as? [CFString: Any] ?? [:]
    let e = d[kCGImagePropertyExifDictionary] as? [CFString: Any] ?? [:]
    camera = t[kCGImagePropertyTIFFModel] as? String ?? ""
    lens = e[kCGImagePropertyExifLensModel] as? String ?? ""
    date =
      e[kCGImagePropertyExifDateTimeOriginal] as? String ?? t[kCGImagePropertyTIFFDateTime]
      as? String ?? ""
    var info = [String]()
    if let f = e[kCGImagePropertyExifFocalLength] as? Double {
      info.append(String(format: "%.3g mm", f))
    }
    if let a = e[kCGImagePropertyExifFNumber] as? Double {
      info.append(String(format: "ƒ/%.2g", a))
    }
    if let s = e[kCGImagePropertyExifExposureTime] as? Double, s > 0 {
      info.append(s < 0.5 ? String(format: "1/%.0f s", 1 / s) : String(format: "%.3g s", s))
    }
    if let iso = (e[kCGImagePropertyExifISOSpeedRatings] as? [Int])?.first {
      info.append("ISO \(iso)")
    }
    shoot = info.joined(separator: "   ")
  }
}

struct Report: Codable, Sendable {
  var scene: String, label: String, confidence: Double, subject: String, box: [Double]?,
    faceCount: Int
  var mean: Double, black: Double, white: Double, vivid: Double, clip: Double, spread: Double
  var detail: Double, axis: Double
  var separation: Double, edge: Double, noise: Double, regionMean: Double
  var aesthetics: Double?, utility: Bool?
  var p10: Int, p50: Int, p95: Int
  var tiles: [Int], width: Int, height: Int
}
func sceneName(_ labels: [VNClassificationObservation]) -> (String, String, Double) {
  let categories: [(String, [String])] = [
    ("夜景", ["night", "nightlife", "night_sky", "milky_way", "starry_sky", "fireworks"]),
    ("美食", ["food", "meal", "dessert", "fruit", "cuisine", "cake", "vegetable", "dish"]),
    ("动物", ["animal", "wildlife", "dog", "cat", "bird", "deer"]),
    ("街景", ["street", "city", "cityscape", "road", "downtown", "alley", "traffic", "urban"]),
    (
      "建筑",
      ["architecture", "building", "tower", "stairs", "skyscraper", "castle", "bridge", "temple"]
    ),
    (
      "风光",
      [
        "mountain", "hill", "cliff", "lake", "landscape", "sunset_sunrise", "beach", "sunset",
        "ocean", "sea", "nature", "forest", "valley", "park", "scenery", "snow", "coast", "river",
        "desert",
      ]
    ),
    ("户外", ["outdoor"]),
    (
      "室内",
      [
        "indoor", "interior", "interior_room", "room", "kitchen", "home", "bathroom", "bedroom",
        "living_room",
      ]
    ),
  ]
  // Prefer a specific observation over its parent category (e.g. lake over outdoor).
  for (scene, keys) in categories {
    if let l = labels.prefix(24).first(where: {
      $0.confidence >= 0.23 && keys.contains($0.identifier.lowercased())
    }) {
      return (scene, l.identifier, Double(l.confidence))
    }
  }
  if let top = labels.first, top.confidence > 0.23 {
    return ("其他", top.identifier, Double(top.confidence))
  }
  return ("待确认", "", 0)
}
func analyze(_ url: URL, manual: [Double]? = nil) throws -> Report {
  let src = try decoded(Data(contentsOf: url, options: .mappedIfSafe))
  let img = try preview(src, maxEdge: 1600)
  let w = img.width
  let h = img.height
  let cls = VNClassifyImageRequest()
  let faces = VNDetectFaceRectanglesRequest()
  let sal = VNGenerateAttentionBasedSaliencyImageRequest()
  var region = CGRect(x: 0, y: 0, width: 1, height: 1)
  var subject = "全图"
  var scene = "待确认"
  var label = ""
  var confidence = 0.0
  var count = 0
  if min(w, h) >= 64 {
    let handler = VNImageRequestHandler(cgImage: img, options: [:])
    for r: VNRequest in [cls, faces, sal] { try? handler.perform([r]) }
    (scene, label, confidence) = sceneName(cls.results ?? [])
    let fs = (faces.results ?? []).filter {
      $0.confidence > 0.45 && $0.boundingBox.width * $0.boundingBox.height > 0.001
    }
    count = fs.count
    if let f = fs.max(by: { $0.boundingBox.width < $1.boundingBox.width }) {
      region = f.boundingBox
      subject = "主要人脸"
      if region.width * region.height > 0.024 {
        scene = "人像"
        label = "face"
        confidence = Double(f.confidence)
      }
    } else if let focus = sal.results?.first?.salientObjects?.first {
      let area = focus.boundingBox.width * focus.boundingBox.height
      if area > 0.003 && area < 0.87 {
        region = focus.boundingBox
        subject = "显著区域"
      }
    }
  }
  region.origin.y = 1 - region.maxY
  if let a = manual, a.count == 4, a.allSatisfy({ $0.isFinite && (0...1).contains($0) }),
    a[2] >= 0.03, a[3] >= 0.03, a[0] + a[2] <= 1.00001, a[1] + a[3] <= 1.00001
  {
    region = CGRect(x: a[0], y: a[1], width: a[2], height: a[3])
    subject = "手选主体"
  }
  let box =
    subject == "全图"
    ? nil : [region.minX, region.minY, region.width, region.height].map { Double($0) }
  return try measureRegion(
    img, box: box, scene: scene, label: label, confidence: confidence, subject: subject,
    count: count)
}

// Keep the original subject (including full-frame fallback) fixed after encoding.
func remeasure(_ data: Data, matching baseline: Report) throws -> Report {
  let src = try decoded(data)
  _ = try Metadata(src, bytes: data.count)
  let img = try preview(src, maxEdge: 1600)
  return try measureRegion(
    img, box: baseline.box, scene: baseline.scene, label: baseline.label,
    confidence: baseline.confidence, subject: baseline.subject, count: baseline.faceCount)
}

private func measureRegion(
  _ img: CGImage, box: [Double]?, scene: String, label: String,
  confidence: Double, subject: String, count: Int
) throws -> Report {
  let w = img.width
  let h = img.height
  let a = box ?? [0, 0, 1, 1]
  let region = CGRect(x: a[0], y: a[1], width: a[2], height: a[3])
  guard let cs = CGColorSpace(name: CGColorSpace.sRGB),
    let ctx = CGContext(
      data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ),
    let raw = ctx.data
  else { throw PhotoError.unavailable }
  let bounds = CGRect(x: 0, y: 0, width: w, height: h)
  ctx.setFillColor(gray: 0.5, alpha: 1)
  ctx.fill(bounds)
  ctx.draw(img, in: bounds)
  let m = measure(
    raw.assumingMemoryBound(to: UInt8.self), Int32(w), Int32(h), region.minX, region.minY,
    region.width, region.height)
  var aesthetics: Double?
  var utility: Bool?
  if #available(macOS 15.0, iOS 18.0, *), min(w, h) >= 128, m.spread >= 1 {
    let request = VNCalculateImageAestheticsScoresRequest()
    request.revision = VNCalculateImageAestheticsScoresRequestRevision1
    let handler = VNImageRequestHandler(cgImage: img, options: [:])
    if (try? handler.perform([request])) != nil, let result = request.results?.first,
      (-1...1).contains(result.overallScore)
    {
      aesthetics = Double(result.overallScore)
      utility = result.isUtility
    }
  }
  return Report(
    scene: scene, label: label, confidence: confidence, subject: subject, box: box,
    faceCount: count,
    mean: m.mean, black: m.black, white: m.white, vivid: m.vivid, clip: m.channelClip,
    spread: m.spread,
    detail: m.detail, axis: m.axis, separation: m.separation, edge: m.edge, noise: m.noise,
    regionMean: m.regionMean,
    aesthetics: aesthetics, utility: utility,
    p10: Int(m.p10), p50: Int(m.p50), p95: Int(m.p95),
    tiles: [m.darkTile, m.brightTile, m.noisyTile, m.colorTile].map { Int($0) }, width: w, height: h
  )
}
