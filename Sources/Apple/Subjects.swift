import Foundation
import Vision

// Retain every instance ID, including background 0. The same map is used for all
// selections of this photo so edits never need to be regenerated after an OS update.
struct SubjectMap: Codable, Sendable {
  let width: Int, height: Int, pixels: Data
}

func locateSubjects(_ url: URL) throws -> SubjectMap? {
  let image = try preview(decoded(Data(contentsOf: url, options: .mappedIfSafe)), maxEdge: 1600)
  guard min(image.width, image.height) >= 64 else { return nil }
  let request = VNGenerateForegroundInstanceMaskRequest()
  try VNImageRequestHandler(cgImage: image).perform([request])
  guard let result = request.results?.first, !result.allInstances.isEmpty else { return nil }
  let mask = result.instanceMask
  let w = CVPixelBufferGetWidth(mask)
  let h = CVPixelBufferGetHeight(mask)
  guard CVPixelBufferGetPixelFormatType(mask) == kCVPixelFormatType_OneComponent8,
    w > 0, h > 0, w * h <= 4_194_304,
    CVPixelBufferLockBaseAddress(mask, .readOnly) == kCVReturnSuccess
  else { throw PhotoError.unavailable }
  defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
  guard let base = CVPixelBufferGetBaseAddress(mask) else { throw PhotoError.unavailable }
  let stride = CVPixelBufferGetBytesPerRow(mask)
  var pixels = Data(capacity: w * h)
  for y in 0..<h {
    pixels.append(base.advanced(by: y * stride).assumingMemoryBound(to: UInt8.self), count: w)
  }
  return SubjectMap(width: w, height: h, pixels: pixels)
}
