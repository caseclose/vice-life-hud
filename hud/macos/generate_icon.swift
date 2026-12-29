import Cocoa

// Generates a crisp Vice Neon macOS .iconset matching the sculpted XP-Ring + V-Crest menu bar emblem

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
    let cs = CGColorSpaceCreateDeviceRGB()

    // 1. Deep Midnight Vice background gradient + subtle neon aura
    cg.saveGState()
    cg.addPath(bgPath)
    cg.clip()

    let bgColors = [
        CGColor(colorSpace: cs, components: [0.055, 0.032, 0.13, 1.0])!,
        CGColor(colorSpace: cs, components: [0.105, 0.055, 0.24, 1.0])!,
        CGColor(colorSpace: cs, components: [0.035, 0.020, 0.085, 1.0])!
    ] as CFArray
    if let grad = CGGradient(colorsSpace: cs, colors: bgColors, locations: [0.0, 0.55, 1.0]) {
        cg.drawLinearGradient(grad, start: CGPoint(x: 0, y: s), end: CGPoint(x: s, y: 0), options: [])
    }

    let cyanAura = [
        CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.28])!,
        CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.0])!
    ] as CFArray
    if let g1 = CGGradient(colorsSpace: cs, colors: cyanAura, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            g1,
            startCenter: CGPoint(x: s * 0.24, y: s * 0.78), startRadius: 0,
            endCenter: CGPoint(x: s * 0.24, y: s * 0.78), endRadius: s * 0.55,
            options: []
        )
    }

    let pinkAura = [
        CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.30])!,
        CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.0])!
    ] as CFArray
    if let g2 = CGGradient(colorsSpace: cs, colors: pinkAura, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            g2,
            startCenter: CGPoint(x: s * 0.78, y: s * 0.24), startRadius: 0,
            endCenter: CGPoint(x: s * 0.78, y: s * 0.24), endRadius: s * 0.52,
            options: []
        )
    }
    cg.restoreGState()

    // Subtle specular rim
    cg.saveGState()
    cg.addPath(bgPath)
    cg.setLineWidth(max(1.2, s * 0.018))
    cg.setStrokeColor(CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.38])!)
    cg.strokePath()
    cg.restoreGState()

    // 2. Sculpted Circular XP Telemetry Track + Glowing Active Arc
    let cx = s * 0.50
    let cy = s * 0.50
    let r = s * 0.285
    let ringW = max(2.0, s * 0.068)

    cg.saveGState()
    cg.setLineWidth(ringW * 0.88)
    cg.setStrokeColor(CGColor(colorSpace: cs, components: [0.65, 0.88, 1.0, 0.18])!)
    cg.addArc(center: CGPoint(x: cx, y: cy), radius: r, startAngle: 0, endAngle: .pi * 2, clockwise: false)
    cg.strokePath()
    cg.restoreGState()

    let arcPath = CGMutablePath()
    arcPath.addArc(center: CGPoint(x: cx, y: cy), radius: r, startAngle: .pi / 2.0, endAngle: .pi / 2.0 - .pi * 1.48, clockwise: true)
    let strokedArc = arcPath.copy(strokingWithWidth: ringW, lineCap: .round, lineJoin: .round, miterLimit: 4)

    cg.saveGState()
    cg.setShadow(offset: .zero, blur: s * 0.055, color: CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 0.65])!)
    cg.addPath(strokedArc)
    cg.clip()
    let ringColors = [
        CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 1.0])!,
        CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 1.0])!
    ] as CFArray
    if let rg = CGGradient(colorsSpace: cs, colors: ringColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(rg, start: CGPoint(x: cx - r, y: cy + r), end: CGPoint(x: cx + r, y: cy - r), options: [])
    }
    cg.restoreGState()

    // 3. Sculpted Tapered Geometric V-Crest
    let u = s / 27.0
    let yShift = 0.25 * u
    let vPath = CGMutablePath()
    vPath.move(to: CGPoint(x: cx - 4.05 * u, y: cy + 3.15 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx - 1.95 * u, y: cy + 3.15 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx, y: cy - 1.15 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx + 1.95 * u, y: cy + 3.15 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx + 4.05 * u, y: cy + 3.15 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx + 0.68 * u, y: cy - 3.75 * u + yShift))
    vPath.addLine(to: CGPoint(x: cx - 0.68 * u, y: cy - 3.75 * u + yShift))
    vPath.closeSubpath()

    cg.saveGState()
    cg.setShadow(offset: .zero, blur: s * 0.045, color: CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 0.72])!)
    cg.addPath(vPath)
    cg.clip()
    if let vg = CGGradient(colorsSpace: cs, colors: ringColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(vg, start: CGPoint(x: cx - 2 * u, y: cy + 3.5 * u), end: CGPoint(x: cx + 2 * u, y: cy - 3.8 * u), options: [])
    }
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
