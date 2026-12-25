// Compile the existing vector mark into platform icon resources.
import AppKit

let folder = URL(fileURLWithPath: "Assets/Interface")
let svg = try String(contentsOf: folder.appendingPathComponent("logo.svg"),encoding:.utf8)
let logo = NSImage(data: Data(svg.replacingOccurrences(of:"<svg ", with:"<svg width=\"1024\" height=\"1024\" ").utf8))!
let mac = NSImage(contentsOf: folder.appendingPathComponent("Local.icns"))!
func png(_ n:Int, _ style:String) -> Data {
  let alpha:CGImageAlphaInfo=style=="ios" ? .noneSkipLast:.premultipliedLast
  let bitmap=CGContext(data:nil,width:n,height:n,bitsPerComponent:8,bytesPerRow:n*4,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:alpha.rawValue)!
  let bounds=NSRect(x:0,y:0,width:n,height:n)
  NSGraphicsContext.saveGraphicsState()
  let context=NSGraphicsContext(cgContext:bitmap,flipped:false)
  NSGraphicsContext.current=context
  context.imageInterpolation = .high
  if style=="mac" {
    mac.draw(in:bounds)
  } else {
    if style=="ios" {
      let g=NSGradient(starting:NSColor(white:0.22,alpha:1),ending:NSColor(white:0.095,alpha:1))!
      g.draw(in:bounds,angle:-60)
    }
    let inset=Double(n)*(style=="ios" ? 0.12:0.18)
    logo.draw(in:bounds.insetBy(dx:inset,dy:inset))
  }
  context.flushGraphics()
  NSGraphicsContext.restoreGraphicsState()
  return NSBitmapImageRep(cgImage:bitmap.makeImage()!).representation(using:.png,properties:[:])!
}
try png(1024,"ios").write(to:folder.appendingPathComponent("Local-iOS.png"))
try png(432,"android").write(to:folder.appendingPathComponent("Local-foreground.png"))
let sizes=[16,24,32,48,64,128,256]
var header=Data([0,0,1,0,UInt8(sizes.count),0]), payload=Data()
for n in sizes {
  let bytes=png(n,"mac")
  let edge=UInt8(truncatingIfNeeded:n)
  header.append(contentsOf:[edge,edge,0,0,1,0,32,0])
  for number in [bytes.count,6+sizes.count*16+payload.count] {
    withUnsafeBytes(of:UInt32(number).littleEndian){header.append(contentsOf:$0)}
  }
  payload.append(bytes)
}
try (header+payload).write(to:folder.appendingPathComponent("Local.ico"))
