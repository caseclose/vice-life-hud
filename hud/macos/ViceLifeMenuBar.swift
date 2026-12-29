import Cocoa
import WebKit

// MARK: - Settings & Persistence

enum BarDisplayMode: String {
    case level = "level"
    case vitals = "vitals"
    case icon = "icon"
}

final class MenuBarSettings {
    static let shared = MenuBarSettings()

    private let urlKey = "ViceHudBaseURL"
    private let modeKey = "ViceHudBarDisplayMode"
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
        items.removeAll { $0.name == "surface" || $0.name == "menubar" }
        items.append(URLQueryItem(name: "surface", value: "menubar"))
        comps.queryItems = items
        return comps.url
    }

    func fullHudURL() -> URL? {
        var raw = baseURL
        while raw.hasSuffix("/") { raw.removeLast() }
        return URL(string: raw + "/")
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

// MARK: - Menu Bar Icon Renderer (Vector Template)

func makeMenuBarTemplateIcon(playing: Bool) -> NSImage {
    let size = NSSize(width: 18, height: 18)
    let img = NSImage(size: size, flipped: false) { rect in
        NSColor.black.setStroke()
        NSColor.black.setFill()

        // Outer geometric HUD hexagon crest
        let hex = NSBezierPath()
        hex.lineWidth = 1.55
        hex.lineJoinStyle = .round
        hex.move(to: NSPoint(x: 9.0, y: 16.3))
        hex.line(to: NSPoint(x: 15.8, y: 12.2))
        hex.line(to: NSPoint(x: 13.6, y: 2.3))
        hex.line(to: NSPoint(x: 4.4, y: 2.3))
        hex.line(to: NSPoint(x: 2.2, y: 12.2))
        hex.close()
        hex.stroke()

        // Inner sharp V mark
        let vMark = NSBezierPath()
        vMark.lineWidth = 1.75
        vMark.lineCapStyle = .round
        vMark.lineJoinStyle = .round
        vMark.move(to: NSPoint(x: 6.1, y: 11.2))
        vMark.line(to: NSPoint(x: 9.0, y: 5.8))
        vMark.line(to: NSPoint(x: 11.9, y: 11.2))
        vMark.stroke()

        // Subtle live indicator dot at top-right when VICE FM is playing
        if playing {
            let dot = NSBezierPath(ovalIn: NSRect(x: 13.8, y: 13.8, width: 3.4, height: 3.4))
            dot.fill()
        }
        return true
    }
    img.isTemplate = true
    return img
}

// MARK: - Popover WebView Controller

protocol HudPopoverDelegate: AnyObject {
    func hudDidUpdateTelemetry(_ t: StatusTelemetry)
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
            showFallbackHTML(message: "数据源 URL 格式无效，请检查设置。")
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
            margin: 0; padding: 28px 20px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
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
        let localBtn = isLocal ? "<button class='btn primary' onclick=\"send('startLocal')\">一键启动本地服务</button>" : ""
        let html = """
        <!doctype html>
        <html>
        <head>
        <meta charset="utf-8" />
        <style>
          :root { color-scheme: dark light; }
          body {
            margin: 0; padding: 24px 18px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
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
            <div class="title">VICE LIFE HUD 未连接</div>
            <div class="sub">\(escaped)</div>
            <div class="url">\(urlText)</div>
            <div class="actions">
              \(localBtn)
              <button class="btn" onclick="send('reload')">重试连接</button>
              <button class="btn" onclick="send('openSettings')">切换数据源</button>
              <button class="btn" onclick="send('quit')">退出</button>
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
        showFallbackHTML(message: "无法连接到 HUD 服务（\(error.localizedDescription)）。")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let nsErr = error as NSError
        if nsErr.code == NSURLErrorCancelled { return }
        showFallbackHTML(message: "页面加载失败（\(error.localizedDescription)）。")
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
        appMenu.addItem(withTitle: "退出 VICE LIFE HUD", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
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
        btn.image = makeMenuBarTemplateIcon(playing: false)
        btn.imagePosition = .imageLeading
        btn.font = NSFont.monospacedDigitSystemFont(ofSize: 12.0, weight: .semibold)
        btn.title = " HUD"
        btn.toolTip = "VICE LIFE HUD · 左键打开看板，右键更多选项"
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
        btn.image = makeMenuBarTemplateIcon(playing: telemetry.isPlaying)

        let mode = MenuBarSettings.shared.displayMode
        let lvText = telemetry.level != nil ? "LV.\(telemetry.level!)" : "HUD"

        switch mode {
        case .icon:
            btn.title = ""
            btn.imagePosition = .imageOnly
        case .level:
            btn.imagePosition = .imageLeading
            btn.title = telemetry.isPlaying ? " \(lvText) ♪" : " \(lvText)"
        case .vitals:
            btn.imagePosition = .imageLeading
            btn.title = " \(lvText) · \(telemetry.vitalsDone)/\(telemetry.vitalsTotal)"
        }

        if let lv = telemetry.level {
            let xpPart = telemetry.totalXp != nil ? " (\(telemetry.totalXp!) XP)" : ""
            let teaPart = telemetry.teaHit ? "✓" : "—"
            let fmPart = telemetry.isPlaying && !telemetry.stationName.isEmpty ? " · FM: \(telemetry.stationName)" : ""
            btn.toolTip = "VICE LIFE HUD · LV.\(lv)\(xpPart) · 喝水 \(telemetry.waterVal)ml · 起立 \(telemetry.standVal)/\(telemetry.standTarget) · 下午茶 \(teaPart)\(fmPart)"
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
        popoverVC.showConnectingHTML(statusText: "正在后台启动本地 VICE LIFE HUD 服务...")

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

        let openFull = NSMenuItem(title: "打开完整 VICE LIFE HUD ↗", action: #selector(menuOpenFullHud), keyEquivalent: "o")
        openFull.target = self
        menu.addItem(openFull)

        let refreshItem = NSMenuItem(title: "立即刷新数据", action: #selector(menuRefresh), keyEquivalent: "r")
        refreshItem.target = self
        menu.addItem(refreshItem)

        menu.addItem(NSMenuItem.separator())

        // Status bar display mode submenu
        let displayMenu = NSMenu()
        let currentMode = MenuBarSettings.shared.displayMode
        let modes: [(String, BarDisplayMode)] = [
            ("等级模式 (LV.3)", .level),
            ("等级 + 今日达标 (LV.3 · 2/4)", .vitals),
            ("极简纯图标", .icon),
        ]
        for (title, m) in modes {
            let item = NSMenuItem(title: title, action: #selector(menuSelectDisplayMode(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = m.rawValue
            item.state = (m == currentMode) ? .on : .off
            displayMenu.addItem(item)
        }
        let displayRoot = NSMenuItem(title: "状态栏显示样式", action: nil, keyEquivalent: "")
        displayRoot.submenu = displayMenu
        menu.addItem(displayRoot)

        let settingsItem = NSMenuItem(title: "数据源与启动设置…", action: #selector(menuOpenSettings), keyEquivalent: ",")
        settingsItem.target = self
        menu.addItem(settingsItem)

        let loginItem = NSMenuItem(title: "开机自动启动", action: #selector(menuToggleLaunchAtLogin), keyEquivalent: "")
        loginItem.target = self
        loginItem.state = MenuBarSettings.shared.launchAtLogin ? .on : .off
        menu.addItem(loginItem)

        menu.addItem(NSMenuItem.separator())

        let quitItem = NSMenuItem(title: "退出 VICE LIFE HUD", action: #selector(menuQuit), keyEquivalent: "q")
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
        alert.messageText = "VICE LIFE HUD · 状态栏设置"
        alert.informativeText = "可无缝连接本地实时双仓服务 (127.0.0.1:8765) 或云端私有 PWA 地址（如 Cloudflare Pages）。"
        alert.addButton(withTitle: "保存并刷新")
        alert.addButton(withTitle: "取消")

        let container = NSView(frame: NSRect(x: 0, y: 0, width: 340, height: 138))

        let urlLabel = NSTextField(labelWithString: "HUD 数据源地址 (本地或云端 URL)：")
        urlLabel.frame = NSRect(x: 0, y: 116, width: 340, height: 18)
        urlLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        container.addSubview(urlLabel)

        let urlField = NSTextField(frame: NSRect(x: 0, y: 88, width: 340, height: 24))
        urlField.stringValue = MenuBarSettings.shared.baseURL
        urlField.placeholderString = "http://127.0.0.1:8765 或 https://your-hud.pages.dev"
        container.addSubview(urlField)

        // Preset buttons helper row
        let localBtn = NSButton(title: "本地 8765", target: nil, action: nil)
        localBtn.bezelStyle = .rounded
        localBtn.frame = NSRect(x: 0, y: 58, width: 88, height: 24)
        localBtn.font = NSFont.systemFont(ofSize: 11)
        container.addSubview(localBtn)

        let demoBtn = NSButton(title: "开源 Demo 预览", target: nil, action: nil)
        demoBtn.bezelStyle = .rounded
        demoBtn.frame = NSRect(x: 94, y: 58, width: 112, height: 24)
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

        let modeLabel = NSTextField(labelWithString: "状态栏显示：")
        modeLabel.frame = NSRect(x: 0, y: 29, width: 82, height: 20)
        modeLabel.font = NSFont.systemFont(ofSize: 12)
        container.addSubview(modeLabel)

        let modePopup = NSPopUpButton(frame: NSRect(x: 84, y: 25, width: 256, height: 26))
        modePopup.addItems(withTitles: [
            "等级模式 (LV.3)",
            "等级 + 今日达标 (LV.3 · 2/4)",
            "极简纯图标"
        ])
        switch MenuBarSettings.shared.displayMode {
        case .level: modePopup.selectItem(at: 0)
        case .vitals: modePopup.selectItem(at: 1)
        case .icon: modePopup.selectItem(at: 2)
        }
        container.addSubview(modePopup)

        let loginCheck = NSButton(checkboxWithTitle: "开机自动启动 VICE LIFE HUD 状态栏看板", target: nil, action: nil)
        loginCheck.frame = NSRect(x: 0, y: 0, width: 340, height: 20)
        loginCheck.state = MenuBarSettings.shared.launchAtLogin ? .on : .off
        container.addSubview(loginCheck)

        alert.accessoryView = container
        let resp = alert.runModal()
        _ = helper // keep alive during modal

        if resp == .alertFirstButtonReturn {
            MenuBarSettings.shared.baseURL = urlField.stringValue
            let modes: [BarDisplayMode] = [.level, .vitals, .icon]
            MenuBarSettings.shared.displayMode = modes[max(0, min(2, modePopup.indexOfSelectedItem))]
            MenuBarSettings.shared.setLaunchAtLogin(loginCheck.state == .on)
            updateStatusItemDisplay()
            bootstrapAndLoad()
        }
    }

    // MARK: HudPopoverDelegate

    func hudDidUpdateTelemetry(_ t: StatusTelemetry) {
        telemetry = t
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
