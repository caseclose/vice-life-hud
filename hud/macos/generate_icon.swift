import Cocoa

// Generates a crisp Vice Neon macOS .iconset using native CoreGraphics (zero external deps)

guard CommandLine.arguments.count >= 2 else {
    fputs("Usage: swift generate_icon.swift <output_iconset_dir>\n", stderr)
    exit(2)
}

let outDir = CommandLine.arguments[1]
try FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

func renderIcon(px: Int) -> Data? {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: px,
        pixelsHigh: px,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { return nil }

    NSGraphicsContext.saveGraphicsState()
    guard let ctx = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
    NSGraphicsContext.current = ctx
    let cg = ctx.cgContext

    let s = CGFloat(px)
    let pad = s * 0.08
    let box = CGRect(x: pad, y: pad, width: s - pad * 2, height: s - pad * 2)
    let radius = box.width * 0.23
    let bgPath = CGPath(roundedRect: box, cornerWidth: radius, cornerHeight: radius, transform: nil)

    // Deep Midnight Vice background gradient
    cg.saveGState()
    cg.addPath(bgPath)
    cg.clip()

    let cs = CGColorSpaceCreateDeviceRGB()
    let bgColors = [
        CGColor(colorSpace: cs, components: [0.06, 0.035, 0.14, 1.0])!,
        CGColor(colorSpace: cs, components: [0.11, 0.06, 0.25, 1.0])!,
        CGColor(colorSpace: cs, components: [0.04, 0.025, 0.09, 1.0])!
    ] as CFArray
    if let grad = CGGradient(colorsSpace: cs, colors: bgColors, locations: [0.0, 0.55, 1.0]) {
        cg.drawLinearGradient(grad, start: CGPoint(x: 0, y: s), end: CGPoint(x: s, y: 0), options: [])
    }

    // Soft magenta & cyan radial neon aura
    let cyanAura = [
        CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.32])!,
        CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.0])!
    ] as CFArray
    if let g1 = CGGradient(colorsSpace: cs, colors: cyanAura, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            g1,
            startCenter: CGPoint(x: s * 0.25, y: s * 0.78), startRadius: 0,
            endCenter: CGPoint(x: s * 0.25, y: s * 0.78), endRadius: s * 0.55,
            options: []
        )
    }

    let pinkAura = [
        CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.34])!,
        CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.0])!
    ] as CFArray
    if let g2 = CGGradient(colorsSpace: cs, colors: pinkAura, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            g2,
            startCenter: CGPoint(x: s * 0.78, y: s * 0.26), startRadius: 0,
            endCenter: CGPoint(x: s * 0.78, y: s * 0.26), endRadius: s * 0.52,
            options: []
        )
    }
    cg.restoreGState()

    // Luminous neon rim stroke
    cg.saveGState()
    cg.addPath(bgPath)
    cg.setLineWidth(max(1.5, s * 0.025))
    cg.setStrokeColor(CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.55])!)
    cg.strokePath()
    cg.restoreGState()

    // Outer HUD hexagon crest
    let hex = CGMutablePath()
    hex.move(to: CGPoint(x: s * 0.50, y: s * 0.80))
    hex.addLine(to: CGPoint(x: s * 0.77, y: s * 0.64))
    hex.addLine(to: CGPoint(x: s * 0.68, y: s * 0.24))
    hex.addLine(to: CGPoint(x: s * 0.32, y: s * 0.24))
    hex.addLine(to: CGPoint(x: s * 0.23, y: s * 0.64))
    hex.closeSubpath()

    cg.saveGState()
    cg.setShadow(offset: .zero, blur: s * 0.06, color: CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.75])!)
    cg.addPath(hex)
    cg.setLineWidth(max(2.0, s * 0.045))
    cg.setLineJoin(.round)
    cg.setStrokeColor(CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 1.0])!)
    cg.strokePath()
    cg.restoreGState()

    // Inner Vice Magenta V-mark
    let vMark = CGMutablePath()
    vMark.move(to: CGPoint(x: s * 0.36, y: s * 0.59))
    vMark.addLine(to: CGPoint(x: s * 0.50, y: s * 0.36))
    vMark.addLine(to: CGPoint(x: s * 0.64, y: s * 0.59))

    cg.saveGState()
    cg.setShadow(offset: .zero, blur: s * 0.06, color: CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.85])!)
    cg.addPath(vMark)
    cg.setLineWidth(max(2.2, s * 0.068))
    cg.setLineCap(.round)
    cg.setLineJoin(.round)
    cg.setStrokeColor(CGColor(colorSpace: cs, components: [1.0, 0.22, 0.60, 1.0])!)
    cg.strokePath()
    cg.restoreGState()

    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])
}

let sizes: [(String, Int)] = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024),
]

for (name, px) in sizes {
    if let data = renderIcon(px: px) {
        try data.write(to: URL(fileURLWithPath: "\(outDir)/\(name)"))
    }
}
