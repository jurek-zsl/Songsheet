import AppKit

// swift Scripts/make-icon.swift App/Assets.xcassets/AppIcon.appiconset : draws the app's icon in every size
let folder = CommandLine.arguments[1]
func color(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor { CGColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: alpha) }
func draw(_ size: Int) -> Data {
    let c = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.scaleBy(x: CGFloat(size) / 1024, y: CGFloat(size) / 1024)
    let shape = CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), cornerWidth: 186, cornerHeight: 186, transform: nil)
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -10), blur: 24, color: color(0, 0.3))
    c.addPath(shape); c.setFillColor(color(0x20222B)); c.fillPath()
    c.restoreGState()
    c.saveGState()
    c.addPath(shape); c.clip()
    c.drawLinearGradient(CGGradient(colorsSpace: nil, colors: [color(0x353947), color(0x191B22)] as CFArray, locations: nil)!, start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
    // lines of text that are also steps of a beat; the one that sounds is lit
    let rows: [(Int, [(CGFloat, CGFloat)])] = [
        (0x6FB7FF, [(212, 120), (364, 60), (456, 60), (548, 60), (640, 60)]), (0x72D3A4, [(212, 170), (414, 90), (536, 60)]),
        (0xBDA2F8, [(212, 90), (334, 150), (516, 90)]), (0xF3A066, [(212, 60), (304, 60), (396, 150), (578, 60)]),
    ]
    for (n, row) in rows.enumerated() {
        for (x, width) in row.1 {
            c.addPath(CGPath(roundedRect: CGRect(x: x, y: 716 - CGFloat(n) * 134, width: width, height: 54), cornerWidth: 27, cornerHeight: 27, transform: nil))
            c.setFillColor(color(row.0, 0.42)); c.fillPath()
        }
    }
    // a note in front
    c.setShadow(offset: CGSize(width: 0, height: -8), blur: 30, color: color(0, 0.55))
    c.beginTransparencyLayer(auxiliaryInfo: nil)
    c.setFillColor(color(0xFFD04A))
    c.saveGState()
    c.translateBy(x: 560, y: 318); c.rotate(by: 0.36)
    c.fillEllipse(in: CGRect(x: -122, y: -88, width: 244, height: 176))
    c.restoreGState()
    c.fill(CGRect(x: 626, y: 330, width: 46, height: 430))
    let flag = CGMutablePath()
    flag.move(to: CGPoint(x: 626, y: 800))
    flag.addCurve(to: CGPoint(x: 806, y: 500), control1: CGPoint(x: 660, y: 660), control2: CGPoint(x: 850, y: 650))
    flag.addCurve(to: CGPoint(x: 672, y: 630), control1: CGPoint(x: 800, y: 590), control2: CGPoint(x: 730, y: 620))
    flag.addLine(to: CGPoint(x: 626, y: 640)); flag.closeSubpath()
    c.addPath(flag); c.fillPath()
    c.endTransparencyLayer()
    c.restoreGState()
    return NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!
}
var images: [[String: String]] = []
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let name = "icon_\(size)@\(scale)x.png"
        try draw(size * scale).write(to: URL(filePath: folder + "/" + name))
        images.append(["idiom": "mac", "size": "\(size)x\(size)", "scale": "\(scale)x", "filename": name])
    }
}
try JSONSerialization.data(withJSONObject: ["images": images, "info": ["version": 1, "author": "xcode"]], options: [.prettyPrinted, .sortedKeys]).write(to: URL(filePath: folder + "/Contents.json"))
