import Cocoa
import WebKit

// MARK: - Settings & Persistence

enum BarDisplayMode: String {
    case level = "level"
    case vitals = "vitals"
    case icon = "icon"
}

enum BarIconStyle: String {
    case neon = "neon"
    case mono = "mono"
}

enum HudLanguagePref: String {
    case auto = "auto"
    case zh = "zh"
    case en = "en"
    case ja = "ja"
}

func detectSystemLangCode() -> String {
    let preferred = Locale.preferredLanguages.first?.lowercased() ?? "en"
    if preferred.hasPrefix("zh") { return "zh" }
    if preferred.hasPrefix("ja") { return "ja" }
    return "en"
}

func langNativeName(_ code: String) -> String {
    switch code {
    case "zh": return "中文"
    case "ja": return "日本語"
    default: return "English"
    }
}

func L(_ en: String, _ zh: String, _ ja: String) -> String {
    switch MenuBarSettings.shared.resolvedLang {
    case "zh": return zh
    case "ja": return ja
    default: return en
    }
}

final class MenuBarSettings {
    static let shared = MenuBarSettings()

    private let urlKey = "ViceHudBaseURL"
    private let modeKey = "ViceHudBarDisplayMode"
    private let iconStyleKey = "ViceHudBarIconStyle"
    private let languageKey = "ViceHudLanguage"
    private let repoKey = "ViceHudRepoRoot"
    private let launchAgentLabel = "com.vicelifehud.menubar"

    var baseURL: String {
        get {
            let saved = UserDefaults.standard.string(forKey: urlKey)?.trimmingCharacters(in: .whitespacesAndNewlines)
            if let s = saved, !s.isEmpty { return s }
            return "http://127.0.0.1:8765"
        }
        set {
            let trimmed = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
            UserDefaults.standard.set(trimmed.isEmpty ? "http://127.0.0.1:8765" : trimmed, forKey: urlKey)
        }
    }

    var displayMode: BarDisplayMode {
        get {
            if let raw = UserDefaults.standard.string(forKey: modeKey),
               let m = BarDisplayMode(rawValue: raw) {
                return m
            }
            return .level
        }
        set {
            UserDefaults.standard.set(newValue.rawValue, forKey: modeKey)
        }
    }

    var iconStyle: BarIconStyle {
        get {
            if let raw = UserDefaults.standard.string(forKey: iconStyleKey),
               let s = BarIconStyle(rawValue: raw) {
                return s
            }
            return .neon
        }
        set {
            UserDefaults.standard.set(newValue.rawValue, forKey: iconStyleKey)
        }
    }

    var languagePref: HudLanguagePref {
        get {
            if let raw = UserDefaults.standard.string(forKey: languageKey),
               let p = HudLanguagePref(rawValue: raw) {
                return p
            }
            return .auto
        }
        set {
            UserDefaults.standard.set(newValue.rawValue, forKey: languageKey)
        }
    }

    var resolvedLang: String {
        switch languagePref {
        case .auto: return detectSystemLangCode()
        case .zh: return "zh"
        case .en: return "en"
        case .ja: return "ja"
        }
    }

    var repoRoot: String? {
        get {
            if let bundled = Bundle.main.object(forInfoDictionaryKey: "HUDRepoRoot") as? String,
               !bundled.isEmpty,
               FileManager.default.fileExists(atPath: bundled) {
                return bundled
            }
            if let saved = UserDefaults.standard.string(forKey: repoKey),
               !saved.isEmpty,
               FileManager.default.fileExists(atPath: saved) {
                return saved
            }
            return nil
        }
        set {
            if let v = newValue, !v.isEmpty {
                UserDefaults.standard.set(v, forKey: repoKey)
            }
        }
    }

    var isLocalBaseURL: Bool {
        guard let url = URL(string: baseURL), let host = url.host?.lowercased() else { return false }
        return host == "127.0.0.1" || host == "localhost" || host == "::1"
    }

    func menubarURL() -> URL? {
        var raw = baseURL
        while raw.hasSuffix("/") { raw.removeLast() }
        guard var comps = URLComponents(string: raw) else { return nil }
        var items = comps.queryItems ?? []
        items.removeAll { $0.name == "surface" || $0.name == "menubar" || $0.name == "lang" }
        items.append(URLQueryItem(name: "surface", value: "menubar"))
        if languagePref != .auto {
            items.append(URLQueryItem(name: "lang", value: languagePref.rawValue))
        }
        comps.queryItems = items
        return comps.url
    }

    func fullHudURL() -> URL? {
        var raw = baseURL
        while raw.hasSuffix("/") { raw.removeLast() }
        guard var comps = URLComponents(string: raw + "/") else { return nil }
        if languagePref != .auto {
            var items = comps.queryItems ?? []
            items.removeAll { $0.name == "lang" }
            items.append(URLQueryItem(name: "lang", value: languagePref.rawValue))
            comps.queryItems = items
        }
        return comps.url
    }

    private var launchAgentPath: String {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        return "\(home)/Library/LaunchAgents/\(launchAgentLabel).plist"
    }

    var launchAtLogin: Bool {
        FileManager.default.fileExists(atPath: launchAgentPath)
    }

    func setLaunchAtLogin(_ enabled: Bool) {
        let fm = FileManager.default
        if !enabled {
            try? fm.removeItem(atPath: launchAgentPath)
            return
        }
        guard let execPath = Bundle.main.executablePath else { return }
        let dir = (launchAgentPath as NSString).deletingLastPathComponent
        try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let plist: [String: Any] = [
            "Label": launchAgentLabel,
            "ProgramArguments": [execPath],
            "RunAtLoad": true,
            "KeepAlive": false,
            "ProcessType": "Interactive"
        ]
        if let data = try? PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0) {
            try? data.write(to: URL(fileURLWithPath: launchAgentPath), options: .atomic)
        }
    }
}

// MARK: - Live Telemetry Snapshot

struct StatusTelemetry {
    var level: Int?
    var totalXp: Int?
    var progressPct: Double = 56.0
    var vitalsDone: Int = 0
    var vitalsTotal: Int = 4
    var waterVal: Int = 0
    var standVal: Int = 0
    var standTarget: Int = 10
    var teaHit: Bool = false
    var wantedStars: Int = 0
    var isPlaying: Bool = false
    var stationName: String = ""
}

// MARK: - Weak WKScriptMessageHandler Proxy

final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?
    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

// MARK: - Sculpted Compact Menu Bar Badge Renderer (Retina Vector, Zero Extra Padding)

func makeCompactStatusImage(telemetry: StatusTelemetry, mode: BarDisplayMode, iconStyle: BarIconStyle) -> NSImage {
    let glyphDiameter: CGFloat = (mode == .icon) ? 18.0 : 17.0
    let height: CGFloat = 20.0

    let text: String
    switch mode {
    case .icon:
        text = ""
    case .level:
        text = telemetry.level != nil ? "\(telemetry.level!)" : ""
    case .vitals:
        if let lv = telemetry.level {
            text = "\(lv)·\(telemetry.vitalsDone)/\(telemetry.vitalsTotal)"
        } else {
            text = ""
        }
    }

    let font = NSFont.monospacedDigitSystemFont(ofSize: mode == .vitals ? 10.5 : 11.5, weight: .semibold)
    let measureAttrs: [NSAttributedString.Key: Any] = [.font: font]
    let textSize = text.isEmpty ? .zero : (text as NSString).size(withAttributes: measureAttrs)
    let gap: CGFloat = text.isEmpty ? 0 : 2.5
    let padX: CGFloat = 1.0
    let totalWidth = ceil(padX * 2 + glyphDiameter + gap + textSize.width)

    let isTemplate = (iconStyle == .mono)
    let pct = CGFloat(max(22.0, min(100.0, telemetry.progressPct)) / 100.0)
    let playing = telemetry.isPlaying

    let img = NSImage(size: NSSize(width: totalWidth, height: height), flipped: false) { _ in
        guard let cg = NSGraphicsContext.current?.cgContext else { return false }

        let isDarkBar = NSAppearance.currentDrawing().bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let cs = CGColorSpaceCreateDeviceRGB()

        let monoInk: NSColor = .black
        let textInk: NSColor = isTemplate
            ? .black
            : (isDarkBar ? NSColor.white.withAlphaComponent(0.95) : NSColor.black.withAlphaComponent(0.86))

        let cyanCol = isDarkBar
            ? CGColor(colorSpace: cs, components: [0.0, 0.94, 1.0, 1.0])!
            : CGColor(colorSpace: cs, components: [0.0, 0.55, 0.63, 1.0])!
        let pinkCol = isDarkBar
            ? CGColor(colorSpace: cs, components: [1.0, 0.18, 0.58, 1.0])!
            : CGColor(colorSpace: cs, components: [0.88, 0.16, 0.45, 1.0])!
        let trackCol = isTemplate
            ? monoInk.withAlphaComponent(0.24).cgColor
            : (isDarkBar
                ? CGColor(colorSpace: cs, components: [0.55, 0.85, 1.0, 0.24])!
                : CGColor(colorSpace: cs, components: [0.15, 0.10, 0.28, 0.17])!)

        let cx = padX + glyphDiameter / 2.0
        let cy = height / 2.0
        let r = glyphDiameter * 0.435

        // 1. Subtle background track ring
        cg.saveGState()
        cg.setLineWidth(glyphDiameter * 0.105)
        cg.setStrokeColor(trackCol)
        cg.addArc(center: CGPoint(x: cx, y: cy), radius: r, startAngle: 0, endAngle: .pi * 2, clockwise: false)
        cg.strokePath()
        cg.restoreGState()

        // 2. Active XP progress arc (12 o'clock sweeping clockwise)
        let startAngle = CGFloat.pi / 2.0
        let endAngle = startAngle - pct * CGFloat.pi * 2.0
        cg.saveGState()
        let arcPath = CGMutablePath()
        arcPath.addArc(center: CGPoint(x: cx, y: cy), radius: r, startAngle: startAngle, endAngle: endAngle, clockwise: true)
        if isTemplate {
            cg.addPath(arcPath)
            cg.setLineWidth(glyphDiameter * 0.125)
            cg.setLineCap(.round)
            cg.setStrokeColor(monoInk.cgColor)
            cg.strokePath()
        } else {
            let stroked = arcPath.copy(strokingWithWidth: glyphDiameter * 0.125, lineCap: .round, lineJoin: .round, miterLimit: 4)
            cg.addPath(stroked)
            cg.clip()
            let colors = [cyanCol, pinkCol] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 1.0]) {
                cg.drawLinearGradient(grad, start: CGPoint(x: cx - r, y: cy + r), end: CGPoint(x: cx + r, y: cy - r), options: [])
            }
        }
        cg.restoreGState()

        // 3. Optically centered, sculpted tapered geometric V crest
        let u = glyphDiameter / 18.0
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
        cg.addPath(vPath)
        if isTemplate {
            cg.setFillColor(monoInk.cgColor)
            cg.fillPath()
        } else {
            cg.clip()
            let vColors = [cyanCol, pinkCol] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: vColors, locations: [0.0, 1.0]) {
                cg.drawLinearGradient(grad, start: CGPoint(x: cx - 2 * u, y: cy + 3.2 * u), end: CGPoint(x: cx + 2 * u, y: cy - 3.7 * u), options: [])
            }
        }
        cg.restoreGState()

        // 4. Tiny live green FM pulse dot when playing (zero extra width)
        if playing {
            cg.saveGState()
            cg.setFillColor(isTemplate
                ? monoInk.cgColor
                : CGColor(colorSpace: cs, components: [0.18, 0.95, 0.64, 1.0])!)
            let dr = 1.75 * u
            cg.fillEllipse(in: CGRect(x: cx + r * 0.78 - dr, y: cy - r * 0.78 - dr, width: dr * 2, height: dr * 2))
            cg.restoreGState()
        }

        // 5. Ultra-tight tabular label right next to emblem
        if !text.isEmpty {
            let drawAttrs: [NSAttributedString.Key: Any] = [
                .font: font,
                .foregroundColor: textInk
            ]
            let tx = padX + glyphDiameter + gap
            let ty = floor((height - textSize.height) / 2.0) + 0.5
            (text as NSString).draw(at: NSPoint(x: tx, y: ty), withAttributes: drawAttrs)
        }
        return true
    }
    img.isTemplate = isTemplate
    return img
}

// MARK: - Popover WebView Controller

protocol HudPopoverDelegate: AnyObject {
    func hudDidUpdateTelemetry(_ t: StatusTelemetry)
    func hudDidUpdateLanguage(_ pref: HudLanguagePref)
    func hudDidRequestResize(height: CGFloat)
    func hudDidRequestOpenURL(_ url: URL)
    func hudDidRequestOpenSettings()
    func hudDidRequestStartLocalServer()
    func hudDidRequestQuit()
}

final class HudPopoverViewController: NSViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    weak var hudDelegate: HudPopoverDelegate?
    private(set) var webView: WKWebView!
    private var lastLoadedURL: URL?

    override func loadView() {
        let visual = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: 384, height: 676))
        visual.material = .popover
        visual.blendingMode = .behindWindow
        visual.state = .active
        visual.autoresizingMask = [.width, .height]

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.mediaTypesRequiringUserActionForPlayback = []
        let controller = WKUserContentController()
        controller.add(WeakScriptMessageHandler(delegate: self), name: "viceHud")
        config.userContentController = controller

        let wv = WKWebView(frame: visual.bounds, configuration: config)
        wv.autoresizingMask = [.width, .height]
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.setValue(false, forKey: "drawsBackground")
        visual.addSubview(wv)

        self.webView = wv
        self.view = visual
    }

    func loadConfiguredURL() {
        guard let url = MenuBarSettings.shared.menubarURL() else {
            showFallbackHTML(message: L(
                "Invalid data source URL — please check Settings.",
                "数据源 URL 格式无效，请检查设置。",
                "データソース URL の形式が無効です。設定を確認してください。"
            ))
            return
        }
        lastLoadedURL = url
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        webView.load(req)
    }

    func triggerRefresh() {
        webView.evaluateJavaScript("window.__viceMenubarRefresh && window.__viceMenubarRefresh();") { [weak self] _, err in
            if err != nil {
                self?.loadConfiguredURL()
            }
        }
    }

    func syncLanguage(_ pref: HudLanguagePref) {
        let js = "window.__viceSetLanguage && window.__viceSetLanguage('\(pref.rawValue)');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func showConnectingHTML(statusText: String) {
        let escaped = statusText
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
        let html = """
        <!doctype html>
        <html>
        <head>
        <meta charset="utf-8" />
        <style>
          :root { color-scheme: dark light; }
          body {
            margin: 0; padding: 28px 20px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans', sans-serif;
            background: #0d081d; color: #f7f4ff; display: flex; flex-direction: column; align-items: center;
            justify-content: center; min-height: 260px; text-align: center;
          }
          @media (prefers-color-scheme: light) {
            body { background: #fff6ee; color: #1b112e; }
            .card { background: rgba(255,255,255,0.9); border-color: rgba(224,52,118,0.22); }
            .sub { color: #544670; }
          }
          .bar { position: fixed; top: 0; left: 0; right: 0; height: 3px; background: linear-gradient(90deg,#00f0ff,#ff2e93,#ffb84d); }
          .card { width: 100%; box-sizing: border-box; padding: 22px 18px; border-radius: 14px; background: rgba(23,16,44,0.88); border: 1px solid rgba(0,240,255,0.24); }
          .title { font-weight: 900; letter-spacing: 0.08em; font-size: 16px; margin-bottom: 8px; }
          .sub { font-size: 12.5px; color: #b4a9d1; line-height: 1.5; }
          .spinner { width: 22px; height: 22px; border-radius: 999px; border: 2.5px solid rgba(0,240,255,0.25); border-top-color: #00f0ff; animation: spin 0.8s linear infinite; margin: 0 auto 12px; }
          @keyframes spin { to { transform: rotate(360deg); } }
        </style>
        </head>
        <body>
          <div class="bar"></div>
          <div class="card">
            <div class="spinner"></div>
            <div class="title">VICE LIFE HUD</div>
            <div class="sub">\(escaped)</div>
          </div>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    func showFallbackHTML(message: String) {
        let escaped = message
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
        let urlText = MenuBarSettings.shared.baseURL
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
        let isLocal = MenuBarSettings.shared.isLocalBaseURL
        let offlineTitle = L("VICE LIFE HUD Disconnected", "VICE LIFE HUD 未连接", "VICE LIFE HUD 未接続")
        let startBtnLbl = L("Start Local Server", "一键启动本地服务", "ローカル起動")
        let retryLbl = L("Retry", "重试连接", "再試行")
        let settingsLbl = L("Settings", "切换数据源", "設定を開く")
        let quitLbl = L("Quit", "退出", "終了")
        let localBtn = isLocal ? "<button class='btn primary' onclick=\"send('startLocal')\">\(startBtnLbl)</button>" : ""
        let html = """
        <!doctype html>
        <html>
        <head>
        <meta charset="utf-8" />
        <style>
          :root { color-scheme: dark light; }
          body {
            margin: 0; padding: 24px 18px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans', sans-serif;
            background: #0d081d; color: #f7f4ff; display: flex; flex-direction: column; align-items: center;
          }
          @media (prefers-color-scheme: light) {
            body { background: #fff6ee; color: #1b112e; }
            .card { background: #fff; border-color: rgba(224,52,118,0.24); }
            .sub, .url { color: #544670; }
            .btn { background: rgba(27,17,46,0.06); color: #1b112e; border-color: rgba(27,17,46,0.16); }
          }
          .bar { position: fixed; top: 0; left: 0; right: 0; height: 3px; background: linear-gradient(90deg,#00f0ff,#ff2e93,#ffb84d); }
          .card { width: 100%; box-sizing: border-box; padding: 20px 16px; border-radius: 14px; background: rgba(23,16,44,0.88); border: 1px solid rgba(255,71,111,0.4); text-align: center; }
          .title { font-weight: 900; font-size: 15px; letter-spacing: 0.06em; margin-bottom: 6px; }
          .sub { font-size: 12px; color: #b4a9d1; line-height: 1.5; margin-bottom: 10px; }
          .url { font-family: Menlo, monospace; font-size: 11px; color: #00f0ff; background: rgba(0,240,255,0.1); padding: 4px 8px; border-radius: 6px; display: inline-block; margin-bottom: 14px; word-break: break-all; }
          .actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
          .btn { border: 1px solid rgba(0,240,255,0.3); background: rgba(255,255,255,0.07); color: #f7f4ff; padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
          .btn.primary { background: linear-gradient(135deg,#00f0ff,#ff2e93); color: #090612; border: none; }
        </style>
        </head>
        <body>
          <div class="bar"></div>
          <div class="card">
            <div class="title">\(offlineTitle)</div>
            <div class="sub">\(escaped)</div>
            <div class="url">\(urlText)</div>
            <div class="actions">
              \(localBtn)
              <button class="btn" onclick="send('reload')">\(retryLbl)</button>
              <button class="btn" onclick="send('openSettings')">\(settingsLbl)</button>
              <button class="btn" onclick="send('quit')">\(quitLbl)</button>
            </div>
          </div>
          <script>
            function send(type) {
              try { window.webkit.messageHandlers.viceHud.postMessage({ type: type }); } catch (e) {}
            }
          </script>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            switch type {
            case "status":
                var t = StatusTelemetry()
                t.level = body["level"] as? Int
                t.totalXp = body["totalXp"] as? Int
                if let p = body["progressPct"] as? Double {
                    t.progressPct = p
                } else if let pNum = body["progressPct"] as? NSNumber {
                    t.progressPct = pNum.doubleValue
                }
                t.vitalsDone = (body["vitalsDone"] as? Int) ?? 0
                t.vitalsTotal = (body["vitalsTotal"] as? Int) ?? 4
                t.waterVal = (body["waterVal"] as? Int) ?? 0
                t.standVal = (body["standVal"] as? Int) ?? 0
                t.standTarget = (body["standTarget"] as? Int) ?? 10
                t.teaHit = (body["teaHit"] as? Bool) ?? false
                t.wantedStars = (body["wantedStars"] as? Int) ?? 0
                t.isPlaying = (body["isPlaying"] as? Bool) ?? false
                t.stationName = (body["stationName"] as? String) ?? ""
                self.hudDelegate?.hudDidUpdateTelemetry(t)
            case "setLanguage":
                if let raw = body["lang"] as? String, let pref = HudLanguagePref(rawValue: raw) {
                    self.hudDelegate?.hudDidUpdateLanguage(pref)
                }
            case "resize":
                if let h = body["height"] as? CGFloat {
                    self.hudDelegate?.hudDidRequestResize(height: h)
                } else if let hNum = body["height"] as? NSNumber {
                    self.hudDelegate?.hudDidRequestResize(height: CGFloat(hNum.doubleValue))
                }
            case "openFullHud":
                if let raw = body["url"] as? String, let u = URL(string: raw) {
                    self.hudDelegate?.hudDidRequestOpenURL(u)
                } else if let u = MenuBarSettings.shared.fullHudURL() {
                    self.hudDelegate?.hudDidRequestOpenURL(u)
                }
            case "openSettings":
                self.hudDelegate?.hudDidRequestOpenSettings()
            case "startLocal":
                self.hudDelegate?.hudDidRequestStartLocalServer()
            case "reload":
                self.loadConfiguredURL()
            case "quit":
                self.hudDelegate?.hudDidRequestQuit()
            default:
                break
            }
        }
    }

    // MARK: WKNavigationDelegate / WKUIDelegate

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsErr = error as NSError
        if nsErr.code == NSURLErrorCancelled { return }
        showFallbackHTML(message: L(
            "Unable to connect to HUD server (\(error.localizedDescription)).",
            "无法连接到 HUD 服务（\(error.localizedDescription)）。",
            "HUD サーバーに接続できません（\(error.localizedDescription)）。"
        ))
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let nsErr = error as NSError
        if nsErr.code == NSURLErrorCancelled { return }
        showFallbackHTML(message: L(
            "Failed to load page (\(error.localizedDescription)).",
            "页面加载失败（\(error.localizedDescription)）。",
            "ページの読み込みに失敗しました（\(error.localizedDescription)）。"
        ))
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            hudDelegate?.hudDidRequestOpenURL(url)
        }
        return nil
    }
}

// MARK: - Main Application Delegate

final class AppDelegate: NSObject, NSApplicationDelegate, NSPopoverDelegate, HudPopoverDelegate {
    private var statusItem: NSStatusItem!
    private var popover: NSPopover!
    private var popoverVC: HudPopoverViewController!
    private var globalClickMonitor: Any?
    private var telemetry = StatusTelemetry()
    private var startingLocalServer = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Ensure only one menu bar instance runs at a time
        if let bid = Bundle.main.bundleIdentifier {
            let myPid = ProcessInfo.processInfo.processIdentifier
            for app in NSRunningApplication.runningApplications(withBundleIdentifier: bid) where app.processIdentifier != myPid {
                app.terminate()
            }
        }

        setupEditMenu()
        setupStatusItem()
        setupPopover()

        // Wake from sleep -> refresh data
        NSWorkspace.shared.notificationCenter.addObserver(
            self,
            selector: #selector(handleWakeNotification),
            name: NSWorkspace.didWakeNotification,
            object: nil
        )

        // Preload silently so clicking the icon pops open instantaneously & status bar updates immediately
        _ = popoverVC.view
        bootstrapAndLoad()
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopGlobalClickMonitor()
    }

    private func setupEditMenu() {
        let mainMenu = NSMenu()
        let appItem = NSMenuItem()
        mainMenu.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: L("Quit VICE LIFE HUD", "退出 VICE LIFE HUD", "VICE LIFE HUD を終了"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu

        let editItem = NSMenuItem()
        mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu

        NSApp.mainMenu = mainMenu
    }

    private func setupStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        guard let btn = statusItem.button else { return }
        btn.title = ""
        btn.imagePosition = .imageOnly
        btn.image = makeCompactStatusImage(
            telemetry: telemetry,
            mode: MenuBarSettings.shared.displayMode,
            iconStyle: MenuBarSettings.shared.iconStyle
        )
        btn.toolTip = L(
            "VICE LIFE HUD · Left-click to open HUD, right-click for options",
            "VICE LIFE HUD · 左键打开看板，右键切换紧凑/纯图标、配色与语言",
            "VICE LIFE HUD · 左クリックで開閉、右クリックで設定・言語切替"
        )
        btn.target = self
        btn.action = #selector(handleStatusItemClick(_:))
        btn.sendAction(on: [.leftMouseUp, .rightMouseUp])
    }

    private func setupPopover() {
        popoverVC = HudPopoverViewController()
        popoverVC.hudDelegate = self

        popover = NSPopover()
        popover.contentSize = NSSize(width: 384, height: 676)
        popover.behavior = .transient
        popover.animates = true
        popover.contentViewController = popoverVC
        popover.delegate = self
    }

    private func updateStatusItemDisplay() {
        guard let btn = statusItem.button else { return }
        btn.title = ""
        btn.imagePosition = .imageOnly
        btn.image = makeCompactStatusImage(
            telemetry: telemetry,
            mode: MenuBarSettings.shared.displayMode,
            iconStyle: MenuBarSettings.shared.iconStyle
        )

        if let lv = telemetry.level {
            let xpPart = telemetry.totalXp != nil ? " (\(telemetry.totalXp!) XP · \(Int(round(telemetry.progressPct)))%)" : ""
            let teaPart = telemetry.teaHit ? "✓" : "—"
            let fmPart = telemetry.isPlaying && !telemetry.stationName.isEmpty ? " · FM: \(telemetry.stationName)" : ""
            let waterLbl = L("Water", "喝水", "水分")
            let standLbl = L("Stand", "起立", "スタンド")
            let teaLbl = L("Tea", "下午茶", "お茶")
            btn.toolTip = "VICE LIFE HUD · LV.\(lv)\(xpPart) · \(waterLbl) \(telemetry.waterVal)ml · \(standLbl) \(telemetry.standVal)/\(telemetry.standTarget) · \(teaLbl) \(teaPart)\(fmPart)"
        } else {
            btn.toolTip = L(
                "VICE LIFE HUD · Left-click to open HUD, right-click for options",
                "VICE LIFE HUD · 左键打开看板，右键切换紧凑/纯图标、配色与语言",
                "VICE LIFE HUD · 左クリックで開閉、右クリックで設定・言語切替"
            )
        }
    }

    // MARK: Bootstrap & Local Server Auto-Start

    private func bootstrapAndLoad() {
        let settings = MenuBarSettings.shared
        guard settings.isLocalBaseURL else {
            popoverVC.loadConfiguredURL()
            fetchInitialTelemetry()
            return
        }
        checkServerHealthy { [weak self] healthy in
            guard let self = self else { return }
            if healthy {
                self.popoverVC.loadConfiguredURL()
                self.fetchInitialTelemetry()
            } else {
                self.startLocalServerAndReload()
            }
        }
    }

    private func fetchInitialTelemetry() {
        var raw = MenuBarSettings.shared.baseURL
        while raw.hasSuffix("/") { raw.removeLast() }
        guard let url = URL(string: "\(raw)/api/state") else { return }
        let req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 4.0)
        URLSession.shared.dataTask(with: req) { [weak self] data, resp, err in
            guard err == nil,
                  let http = resp as? HTTPURLResponse, http.statusCode == 200,
                  let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let profile = json["profile"] as? [String: Any] else { return }
            var t = StatusTelemetry()
            t.level = profile["level"] as? Int
            t.totalXp = profile["total_xp"] as? Int
            if let pct = profile["progress_pct"] as? Double {
                t.progressPct = pct
            } else if let pctNum = profile["progress_pct"] as? NSNumber {
                t.progressPct = pctNum.doubleValue
            }
            if let cores = json["cores"] as? [String: Any] {
                if let wanted = cores["wanted"] as? [String: Any] {
                    t.wantedStars = (wanted["stars"] as? Int) ?? 0
                }
                if let dh = cores["daily_habits"] as? [String: Any] {
                    var done = 0
                    if let w = dh["water"] as? [String: Any] {
                        t.waterVal = (w["value"] as? Int) ?? 0
                        if (w["hit"] as? Bool) == true { done += 1 }
                    }
                    if let s = dh["stand"] as? [String: Any] {
                        t.standVal = (s["value"] as? Int) ?? 0
                        t.standTarget = (s["target"] as? Int) ?? 10
                        if (s["hit"] as? Bool) == true { done += 1 }
                    }
                    if let tea = dh["tea"] as? [String: Any] {
                        let hit = (tea["hit"] as? Bool) ?? false
                        t.teaHit = hit
                        if hit { done += 1 }
                    }
                    if let st = dh["steps"] as? [String: Any], (st["hit"] as? Bool) == true {
                        done += 1
                    }
                    t.vitalsDone = done
                }
            }
            DispatchQueue.main.async {
                self?.telemetry = t
                self?.updateStatusItemDisplay()
            }
        }.resume()
    }

    private func checkServerHealthy(completion: @escaping (Bool) -> Void) {
        var raw = MenuBarSettings.shared.baseURL
        while raw.hasSuffix("/") { raw.removeLast() }
        guard let url = URL(string: "\(raw)/api/state") else {
            completion(false)
            return
        }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2.0)
        req.httpMethod = "GET"
        URLSession.shared.dataTask(with: req) { _, resp, err in
            let ok = (err == nil) && ((resp as? HTTPURLResponse)?.statusCode ?? 0) < 500
            DispatchQueue.main.async { completion(ok) }
        }.resume()
    }

    private func startLocalServerAndReload() {
        guard !startingLocalServer else { return }
        guard let root = MenuBarSettings.shared.repoRoot else {
            popoverVC.loadConfiguredURL()
            return
        }
        let scriptPath = "\(root)/tools/start_hud.sh"
        guard FileManager.default.fileExists(atPath: scriptPath) else {
            popoverVC.loadConfiguredURL()
            return
        }

        startingLocalServer = true
        popoverVC.showConnectingHTML(statusText: L(
            "Starting local VICE LIFE HUD server in background...",
            "正在后台启动本地 VICE LIFE HUD 服务...",
            "ローカルの VICE LIFE HUD サーバーを起動中..."
        ))

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let proc = Process()
            proc.executableURL = URL(fileURLWithPath: "/bin/bash")
            proc.arguments = [scriptPath, "--background", "--no-open"]
            proc.currentDirectoryURL = URL(fileURLWithPath: root)
            var env = ProcessInfo.processInfo.environment
            let extraPath = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
            env["PATH"] = extraPath + ":" + (env["PATH"] ?? "")
            proc.environment = env
            proc.standardOutput = Pipe()
            proc.standardError = Pipe()
            do {
                try proc.run()
                proc.waitUntilExit()
            } catch {
                // ignore, fallback will display error
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                self?.startingLocalServer = false
                self?.popoverVC.loadConfiguredURL()
                self?.fetchInitialTelemetry()
            }
        }
    }

    // MARK: Click Handling & Native Context Menu

    @objc private func handleStatusItemClick(_ sender: Any?) {
        guard let event = NSApp.currentEvent else {
            togglePopover()
            return
        }
        if event.type == .rightMouseUp || event.modifierFlags.contains(.control) {
            showContextMenu()
        } else {
            togglePopover()
        }
    }

    private func togglePopover() {
        if popover.isShown {
            closePopover()
        } else {
            openPopover()
        }
    }

    private func openPopover() {
        guard let btn = statusItem.button else { return }
        NSApp.activate(ignoringOtherApps: true)
        popover.show(relativeTo: btn.bounds, of: btn, preferredEdge: .minY)
        popover.contentViewController?.view.window?.makeKey()
        popoverVC.triggerRefresh()
        startGlobalClickMonitor()
    }

    private func closePopover() {
        popover.performClose(nil)
        stopGlobalClickMonitor()
    }

    func popoverDidClose(_ notification: Notification) {
        stopGlobalClickMonitor()
    }

    private func startGlobalClickMonitor() {
        stopGlobalClickMonitor()
        globalClickMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
            if self?.popover.isShown == true {
                self?.closePopover()
            }
        }
    }

    private func stopGlobalClickMonitor() {
        if let mon = globalClickMonitor {
            NSEvent.removeMonitor(mon)
            globalClickMonitor = nil
        }
    }

    private func showContextMenu() {
        closePopover()
        let menu = NSMenu()

        let openFull = NSMenuItem(
            title: L("Open Full VICE LIFE HUD ↗", "打开完整 VICE LIFE HUD ↗", "フル VICE LIFE HUD を開く ↗"),
            action: #selector(menuOpenFullHud),
            keyEquivalent: "o"
        )
        openFull.target = self
        menu.addItem(openFull)

        let refreshItem = NSMenuItem(
            title: L("Refresh Now", "立即刷新数据", "今すぐ更新"),
            action: #selector(menuRefresh),
            keyEquivalent: "r"
        )
        refreshItem.target = self
        menu.addItem(refreshItem)

        menu.addItem(NSMenuItem.separator())

        // Status bar display mode submenu
        let displayMenu = NSMenu()
        let currentMode = MenuBarSettings.shared.displayMode
        let modes: [(String, BarDisplayMode)] = [
            (L("Compact Badge (Icon + 3 · Recommended)", "紧凑徽标 (图标 + 3 · 推荐)", "コンパクト（アイコン + 3 · 推奨）"), .level),
            (L("Icon Only (Minimal Width)", "极简纯图标 (最省宽度)", "アイコンのみ（最小幅）"), .icon),
            (L("Compact Progress (Icon + 3·2/4)", "紧凑进度 (图标 + 3·2/4)", "コンパクト進捗（アイコン + 3·2/4）"), .vitals),
        ]
        for (title, m) in modes {
            let item = NSMenuItem(title: title, action: #selector(menuSelectDisplayMode(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = m.rawValue
            item.state = (m == currentMode) ? .on : .off
            displayMenu.addItem(item)
        }
        displayMenu.addItem(NSMenuItem.separator())
        let currentIconStyle = MenuBarSettings.shared.iconStyle
        let iconStyles: [(String, BarIconStyle)] = [
            (L("Vice Neon (Adaptive Light/Dark)", "Vice 霓虹彩标 (深浅自适应)", "Vice ネオン（自動適応）"), .neon),
            (L("Native Monochrome Template", "原生黑白模板", "ネイティブ・モノクロ"), .mono),
        ]
        for (title, s) in iconStyles {
            let item = NSMenuItem(title: title, action: #selector(menuSelectIconStyle(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = s.rawValue
            item.state = (s == currentIconStyle) ? .on : .off
            displayMenu.addItem(item)
        }
        let displayRoot = NSMenuItem(
            title: L("Menu Bar Icon & Width", "状态栏图标与宽度", "メニューバーアイコン・幅"),
            action: nil,
            keyEquivalent: ""
        )
        displayRoot.submenu = displayMenu
        menu.addItem(displayRoot)

        // Language submenu
        let langMenu = NSMenu()
        let curLangPref = MenuBarSettings.shared.languagePref
        let sysName = langNativeName(detectSystemLangCode())
        let langOptions: [(String, HudLanguagePref)] = [
            (L("System (\(sysName))", "跟随系统 (\(sysName))", "システム設定 (\(sysName))"), .auto),
            ("中文", .zh),
            ("English", .en),
            ("日本語", .ja),
        ]
        for (title, pref) in langOptions {
            let item = NSMenuItem(title: title, action: #selector(menuSelectLanguage(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = pref.rawValue
            item.state = (pref == curLangPref) ? .on : .off
            langMenu.addItem(item)
        }
        let langRoot = NSMenuItem(
            title: L("Language", "界面语言", "表示言語"),
            action: nil,
            keyEquivalent: ""
        )
        langRoot.submenu = langMenu
        menu.addItem(langRoot)

        let settingsItem = NSMenuItem(
            title: L("Data Source & Startup Settings…", "数据源与启动设置…", "データソース・起動設定…"),
            action: #selector(menuOpenSettings),
            keyEquivalent: ","
        )
        settingsItem.target = self
        menu.addItem(settingsItem)

        let loginItem = NSMenuItem(
            title: L("Launch at Login", "开机自动启动", "ログイン時に自動起動"),
            action: #selector(menuToggleLaunchAtLogin),
            keyEquivalent: ""
        )
        loginItem.target = self
        loginItem.state = MenuBarSettings.shared.launchAtLogin ? .on : .off
        menu.addItem(loginItem)

        menu.addItem(NSMenuItem.separator())

        let quitItem = NSMenuItem(
            title: L("Quit VICE LIFE HUD", "退出 VICE LIFE HUD", "VICE LIFE HUD を終了"),
            action: #selector(menuQuit),
            keyEquivalent: "q"
        )
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
        statusItem.button?.performClick(nil)
        statusItem.menu = nil
    }

    @objc private func menuOpenFullHud() {
        if let url = MenuBarSettings.shared.fullHudURL() {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func menuRefresh() {
        popoverVC.loadConfiguredURL()
    }

    @objc private func menuSelectDisplayMode(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let m = BarDisplayMode(rawValue: raw) {
            MenuBarSettings.shared.displayMode = m
            updateStatusItemDisplay()
        }
    }

    @objc private func menuSelectIconStyle(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let s = BarIconStyle(rawValue: raw) {
            MenuBarSettings.shared.iconStyle = s
            updateStatusItemDisplay()
        }
    }

    @objc private func menuSelectLanguage(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let pref = HudLanguagePref(rawValue: raw) {
            MenuBarSettings.shared.languagePref = pref
            setupEditMenu()
            updateStatusItemDisplay()
            popoverVC.syncLanguage(pref)
        }
    }

    @objc private func menuToggleLaunchAtLogin() {
        let next = !MenuBarSettings.shared.launchAtLogin
        MenuBarSettings.shared.setLaunchAtLogin(next)
    }

    @objc private func menuOpenSettings() {
        openSettingsDialog()
    }

    @objc private func menuQuit() {
        NSApp.terminate(nil)
    }

    @objc private func handleWakeNotification() {
        popoverVC.triggerRefresh()
    }

    // MARK: Native Settings Dialog

    private func openSettingsDialog() {
        closePopover()
        NSApp.activate(ignoringOtherApps: true)

        let alert = NSAlert()
        alert.messageText = L(
            "VICE LIFE HUD · Menu Bar Settings",
            "VICE LIFE HUD · 状态栏设置",
            "VICE LIFE HUD · メニューバー設定"
        )
        alert.informativeText = L(
            "Connect seamlessly to your local dual-repo server (127.0.0.1:8765) or private cloud PWA URL (Cloudflare Pages / Vercel).",
            "可无缝连接本地实时双仓服务 (127.0.0.1:8765) 或云端私有 PWA 地址（如 Cloudflare Pages）。",
            "ローカル双リポジトリサーバー (127.0.0.1:8765) またはクラウド PWA URL（Cloudflare Pages 等）に接続できます。"
        )
        alert.addButton(withTitle: L("Save & Refresh", "保存并刷新", "保存して更新"))
        alert.addButton(withTitle: L("Cancel", "取消", "キャンセル"))

        let container = NSView(frame: NSRect(x: 0, y: 0, width: 350, height: 204))

        let urlLabel = NSTextField(labelWithString: L(
            "HUD Data Source URL (Local or Cloud):",
            "HUD 数据源地址 (本地或云端 URL)：",
            "HUD データソース URL（ローカル / クラウド）："
        ))
        urlLabel.frame = NSRect(x: 0, y: 182, width: 350, height: 18)
        urlLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        container.addSubview(urlLabel)

        let urlField = NSTextField(frame: NSRect(x: 0, y: 154, width: 350, height: 24))
        urlField.stringValue = MenuBarSettings.shared.baseURL
        urlField.placeholderString = L(
            "http://127.0.0.1:8765 or https://your-hud.pages.dev",
            "http://127.0.0.1:8765 或 https://your-hud.pages.dev",
            "http://127.0.0.1:8765 または https://your-hud.pages.dev"
        )
        container.addSubview(urlField)

        // Preset buttons helper row
        let localBtn = NSButton(title: L("Local 8765", "本地 8765", "ローカル 8765"), target: nil, action: nil)
        localBtn.bezelStyle = .rounded
        localBtn.frame = NSRect(x: 0, y: 124, width: 102, height: 24)
        localBtn.font = NSFont.systemFont(ofSize: 11)
        container.addSubview(localBtn)

        let demoBtn = NSButton(title: L("Demo Sandbox", "开源 Demo 预览", "Demo サンドボックス"), target: nil, action: nil)
        demoBtn.bezelStyle = .rounded
        demoBtn.frame = NSRect(x: 108, y: 124, width: 132, height: 24)
        demoBtn.font = NSFont.systemFont(ofSize: 11)
        container.addSubview(demoBtn)

        class PresetHelper: NSObject {
            weak var field: NSTextField?
            @objc func setLocal() { field?.stringValue = "http://127.0.0.1:8765" }
            @objc func setDemo() { field?.stringValue = "https://caseclose.github.io/vice-life-hud/demo" }
        }
        let helper = PresetHelper()
        helper.field = urlField
        localBtn.target = helper
        localBtn.action = #selector(PresetHelper.setLocal)
        demoBtn.target = helper
        demoBtn.action = #selector(PresetHelper.setDemo)

        let modeLabel = NSTextField(labelWithString: L("Bar Width:", "状态栏宽度：", "表示幅："))
        modeLabel.frame = NSRect(x: 0, y: 92, width: 86, height: 20)
        modeLabel.font = NSFont.systemFont(ofSize: 12)
        container.addSubview(modeLabel)

        let modePopup = NSPopUpButton(frame: NSRect(x: 88, y: 88, width: 262, height: 26))
        modePopup.addItems(withTitles: [
            L("Compact Badge (Icon + 3 · Recommended)", "紧凑徽标 (图标 + 3 · 推荐)", "コンパクト（アイコン + 3 · 推奨）"),
            L("Icon Only (Minimal Width)", "极简纯图标 (最省宽度)", "アイコンのみ（最小幅）"),
            L("Compact Progress (Icon + 3·2/4)", "紧凑进度 (图标 + 3·2/4)", "コンパクト進捗（アイコン + 3·2/4）")
        ])
        switch MenuBarSettings.shared.displayMode {
        case .level: modePopup.selectItem(at: 0)
        case .icon: modePopup.selectItem(at: 1)
        case .vitals: modePopup.selectItem(at: 2)
        }
        container.addSubview(modePopup)

        let styleLabel = NSTextField(labelWithString: L("Icon Style:", "图标配色：", "アイコン："))
        styleLabel.frame = NSRect(x: 0, y: 62, width: 86, height: 20)
        styleLabel.font = NSFont.systemFont(ofSize: 12)
        container.addSubview(styleLabel)

        let stylePopup = NSPopUpButton(frame: NSRect(x: 88, y: 58, width: 262, height: 26))
        stylePopup.addItems(withTitles: [
            L("Vice Neon (Adaptive Light/Dark)", "Vice 霓虹彩标 (深浅自适应)", "Vice ネオン（自動適応）"),
            L("Native Monochrome Template", "原生黑白模板", "ネイティブ・モノクロ")
        ])
        stylePopup.selectItem(at: MenuBarSettings.shared.iconStyle == .neon ? 0 : 1)
        container.addSubview(stylePopup)

        let langLabel = NSTextField(labelWithString: L("Language:", "界面语言：", "表示言語："))
        langLabel.frame = NSRect(x: 0, y: 32, width: 86, height: 20)
        langLabel.font = NSFont.systemFont(ofSize: 12)
        container.addSubview(langLabel)

        let sysName = langNativeName(detectSystemLangCode())
        let langPopup = NSPopUpButton(frame: NSRect(x: 88, y: 28, width: 262, height: 26))
        langPopup.addItems(withTitles: [
            L("System (\(sysName))", "跟随系统 (\(sysName))", "システム設定 (\(sysName))"),
            "中文",
            "English",
            "日本語"
        ])
        let langOrder: [HudLanguagePref] = [.auto, .zh, .en, .ja]
        langPopup.selectItem(at: langOrder.firstIndex(of: MenuBarSettings.shared.languagePref) ?? 0)
        container.addSubview(langPopup)

        let loginCheck = NSButton(
            checkboxWithTitle: L(
                "Launch VICE LIFE HUD automatically at login",
                "开机自动启动 VICE LIFE HUD 状态栏看板",
                "ログイン時に VICE LIFE HUD を自動起動"
            ),
            target: nil,
            action: nil
        )
        loginCheck.frame = NSRect(x: 0, y: 0, width: 350, height: 20)
        loginCheck.state = MenuBarSettings.shared.launchAtLogin ? .on : .off
        container.addSubview(loginCheck)

        alert.accessoryView = container
        let resp = alert.runModal()
        _ = helper // keep alive during modal

        if resp == .alertFirstButtonReturn {
            let prevUrl = MenuBarSettings.shared.baseURL
            MenuBarSettings.shared.baseURL = urlField.stringValue
            let modes: [BarDisplayMode] = [.level, .icon, .vitals]
            MenuBarSettings.shared.displayMode = modes[max(0, min(2, modePopup.indexOfSelectedItem))]
            MenuBarSettings.shared.iconStyle = (stylePopup.indexOfSelectedItem == 0) ? .neon : .mono
            let pickedLang = langOrder[max(0, min(langOrder.count - 1, langPopup.indexOfSelectedItem))]
            MenuBarSettings.shared.languagePref = pickedLang
            MenuBarSettings.shared.setLaunchAtLogin(loginCheck.state == .on)
            setupEditMenu()
            updateStatusItemDisplay()
            if MenuBarSettings.shared.baseURL != prevUrl {
                bootstrapAndLoad()
            } else {
                popoverVC.syncLanguage(pickedLang)
            }
        }
    }

    // MARK: HudPopoverDelegate

    func hudDidUpdateTelemetry(_ t: StatusTelemetry) {
        telemetry = t
        updateStatusItemDisplay()
    }

    func hudDidUpdateLanguage(_ pref: HudLanguagePref) {
        MenuBarSettings.shared.languagePref = pref
        setupEditMenu()
        updateStatusItemDisplay()
    }

    func hudDidRequestResize(height: CGFloat) {
        let clamped = min(740, max(440, height))
        if abs(popover.contentSize.height - clamped) > 4 {
            popover.contentSize = NSSize(width: 384, height: clamped)
        }
    }

    func hudDidRequestOpenURL(_ url: URL) {
        closePopover()
        NSWorkspace.shared.open(url)
    }

    func hudDidRequestOpenSettings() {
        openSettingsDialog()
    }

    func hudDidRequestStartLocalServer() {
        startLocalServerAndReload()
    }

    func hudDidRequestQuit() {
        NSApp.terminate(nil)
    }
}

// MARK: - Entry Point

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
