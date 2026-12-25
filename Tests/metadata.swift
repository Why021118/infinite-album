import Foundation
import ImageIO
import UniformTypeIdentifiers

@main struct TestFiles {
  static func main() throws {
    let url = URL(fileURLWithPath: "Assets/Samples/PL-001-landscape.jpg")
    let img = try preview(decoded(Data(contentsOf: url)), maxEdge: 480)
    for type in [UTType.jpeg, .heic] {
      let bytes = NSMutableData()
      let dest = CGImageDestinationCreateWithData(bytes, type.identifier as CFString, 1, nil)!
      let exif: [CFString: Any] = [
        kCGImagePropertyExifDateTimeOriginal: "2025:09:01 10:20:11",
        kCGImagePropertyExifFNumber: 2.8, kCGImagePropertyExifISOSpeedRatings: [250],
        kCGImagePropertyExifExposureTime: 0.01,
      ]
      let info: [CFString: Any] = [
        kCGImagePropertyOrientation: 6, kCGImagePropertyExifDictionary: exif,
        kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFModel: "PL-Test"],
      ]
      CGImageDestinationAddImage(dest, img, info as CFDictionary)
      precondition(CGImageDestinationFinalize(dest))
      let data = bytes as Data
      let source = try decoded(data)
      let m = try Metadata(source, bytes: data.count)
      print(type.identifier, m.width, m.height, m.camera, m.date, m.shoot)
      precondition(
        m.camera == "PL-Test" && m.date == "2025:09:01 10:20:11" && m.shoot.contains("ISO 250"))
      let render = try preview(source, maxEdge: 480)
      precondition(m.width == render.width && m.height == render.height && render.height == 480)
    }
  }
}
