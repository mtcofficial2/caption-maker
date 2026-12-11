import AVFoundation
import Capacitor
import UIKit

/// Presents the native export plugin once the Capacitor bridge is ready.
@objc(ChameleonBridgeViewController)
class ChameleonBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ChameleonExportPlugin())
    }
}

/// Hardware export. AVFoundation decodes and encodes on the device and composites the caption
/// with Core Animation. Frame timing follows the source track so pictures are not repeated.
@objc(ChameleonExportPlugin)
public class ChameleonExportPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ChameleonExportPlugin"
    public let jsName = "ChameleonExport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(#selector(beginFile(_:))),
        CAPPluginMethod(#selector(appendFile(_:))),
        CAPPluginMethod(#selector(export(_:))),
        CAPPluginMethod(#selector(cancelExport(_:)))
    ]

    private var handle: FileHandle?
    private var session: AVAssetExportSession?
    private var progressTimer: Timer?

    private func sourceURL() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("chameleon-source.mp4")
    }

    @objc func beginFile(_ call: CAPPluginCall) {
        do {
            try handle?.close()
            handle = nil
            let url = sourceURL()
            if FileManager.default.fileExists(atPath: url.path) {
                try FileManager.default.removeItem(at: url)
            }
            FileManager.default.createFile(atPath: url.path, contents: nil)
            handle = try FileHandle(forWritingTo: url)
            call.resolve()
        } catch {
            call.reject("The video could not be prepared.")
        }
    }

    @objc func appendFile(_ call: CAPPluginCall) {
        guard let data = call.getString("data"), let handle, let bytes = Data(base64Encoded: data) else {
            call.reject("The video file is not open.")
            return
        }
        do {
            try handle.write(contentsOf: bytes)
            call.resolve()
        } catch {
            call.reject("The video could not be written.")
        }
    }

    @objc func cancelExport(_ call: CAPPluginCall) {
        session?.cancelExport()
        progressTimer?.invalidate()
        call.resolve()
    }

    @objc func export(_ call: CAPPluginCall) {
        do {
            try handle?.close()
        } catch {
            call.reject("The video could not be closed.")
            return
        }
        handle = nil
        let width = CGFloat(call.getInt("width") ?? 1080)
        let height = CGFloat(call.getInt("height") ?? 1920)
        let trimStart = call.getDouble("trimStart") ?? 0
        let trimEnd = call.getDouble("trimEnd") ?? 0
        let fit = call.getString("fit") ?? "cover"
        let focusX = CGFloat(call.getDouble("focusX") ?? 0.5)
        let focusY = CGFloat(call.getDouble("focusY") ?? 0.5)
        let filename = call.getString("filename") ?? "chameleon-video.mp4"
        let background = call.getString("background") ?? "#101216"
        guard let overlay = call.getString("overlay"),
              let bytes = Data(base64Encoded: overlay),
              let image = UIImage(data: bytes) else {
            call.reject("The caption overlay could not be read.")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let output = try self.render(
                    source: self.sourceURL(),
                    overlay: image,
                    width: width,
                    height: height,
                    trimStart: trimStart,
                    trimEnd: trimEnd,
                    fit: fit,
                    focusX: focusX,
                    focusY: focusY,
                    background: background,
                    call: call
                )
                DispatchQueue.main.async {
                    self.share(output, filename: filename, call: call)
                }
            } catch {
                let message = error.localizedDescription
                DispatchQueue.main.async { call.reject(message) }
            }
        }
    }

    private func render(
        source: URL,
        overlay: UIImage,
        width: CGFloat,
        height: CGFloat,
        trimStart: Double,
        trimEnd: Double,
        fit: String,
        focusX: CGFloat,
        focusY: CGFloat,
        background: String,
        call: CAPPluginCall
    ) throws -> URL {
        let asset = AVURLAsset(url: source)
        guard let sourceVideo = asset.tracks(withMediaType: .video).first else {
            throw ExportFailure("This video has no picture.")
        }
        let composition = AVMutableComposition()
        guard let compVideo = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
            throw ExportFailure("The video track could not be opened.")
        }
        let timescale: CMTimeScale = 600
        let start = CMTime(seconds: max(0, trimStart), preferredTimescale: timescale)
        let length = CMTime(seconds: max(0.1, trimEnd - trimStart), preferredTimescale: timescale)
        let range = CMTimeRange(start: start, duration: length)
        try compVideo.insertTimeRange(range, of: sourceVideo, at: .zero)
        if let sourceAudio = asset.tracks(withMediaType: .audio).first,
           let compAudio = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
            try? compAudio.insertTimeRange(range, of: sourceAudio, at: .zero)
        }

        let natural = sourceVideo.naturalSize
        let preferred = sourceVideo.preferredTransform
        let oriented = CGRect(origin: .zero, size: natural).applying(preferred)
        let srcW = abs(oriented.width)
        let srcH = abs(oriented.height)
        let upright = preferred.concatenating(CGAffineTransform(translationX: -oriented.origin.x, y: -oriented.origin.y))
        let scale: CGFloat = fit == "contain" ? min(width / srcW, height / srcH) : max(width / srcW, height / srcH)
        let scaledW = srcW * scale
        let scaledH = srcH * scale
        let dx: CGFloat
        let dy: CGFloat
        if fit == "contain" {
            dx = (width - scaledW) / 2
            dy = (height - scaledH) / 2
        } else {
            dx = -(scaledW - width) * min(1, max(0, focusX))
            dy = -(scaledH - height) * min(1, max(0, focusY))
        }
        let fitted = upright
            .concatenating(CGAffineTransform(scaleX: scale, y: scale))
            .concatenating(CGAffineTransform(translationX: dx, y: dy))

        let instruction = AVMutableVideoCompositionInstruction()
        instruction.timeRange = CMTimeRange(start: .zero, duration: composition.duration)
        let layerInstruction = AVMutableVideoCompositionLayerInstruction(assetTrack: compVideo)
        layerInstruction.setTransform(fitted, at: .zero)
        instruction.layerInstructions = [layerInstruction]
        instruction.backgroundColor = barColor(background)

        let videoComposition = AVMutableVideoComposition()
        // Full design frame, never the source track's naturalSize. A 360p clip is scaled into this.
        videoComposition.renderSize = CGSize(width: width, height: height)
        videoComposition.renderScale = 1
        videoComposition.frameDuration = CMTime(value: 1, timescale: 30)
        videoComposition.sourceTrackIDForFrameTiming = compVideo.trackID
        videoComposition.instructions = [instruction]

        let parent = CALayer()
        parent.frame = CGRect(x: 0, y: 0, width: width, height: height)
        parent.backgroundColor = barColor(background)
        parent.isGeometryFlipped = true
        let videoLayer = CALayer()
        videoLayer.frame = parent.bounds
        let caption = CALayer()
        caption.frame = parent.bounds
        caption.contents = overlay.cgImage
        caption.contentsGravity = .resize
        caption.opacity = 1
        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = 0
        fade.toValue = 1
        fade.duration = 0.45
        fade.beginTime = AVCoreAnimationBeginTimeAtZero
        fade.fillMode = .forwards
        fade.isRemovedOnCompletion = false
        caption.add(fade, forKey: "intro")
        parent.addSublayer(videoLayer)
        parent.addSublayer(caption)
        videoComposition.animationTool = AVVideoCompositionCoreAnimationTool(postProcessingAsVideoLayer: videoLayer, in: parent)

        let output = FileManager.default.temporaryDirectory.appendingPathComponent("chameleon-export.mp4")
        if FileManager.default.fileExists(atPath: output.path) {
            try FileManager.default.removeItem(at: output)
        }
        // HighestQuality encodes the composition render size, not the source dimensions.
        guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
            throw ExportFailure("The hardware encoder could not be opened.")
        }
        exporter.videoComposition = videoComposition
        exporter.outputURL = output
        exporter.outputFileType = .mp4
        exporter.shouldOptimizeForNetworkUse = true
        session = exporter
        DispatchQueue.main.async {
            self.progressTimer?.invalidate()
            self.progressTimer = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self, weak exporter] _ in
                guard let exporter else { return }
                self?.notifyListeners("progress", data: ["value": exporter.progress])
            }
        }
        let group = DispatchGroup()
        group.enter()
        var failure: Error?
        exporter.exportAsynchronously {
            if exporter.status != .completed {
                failure = exporter.error ?? ExportFailure("The video could not be created.")
            }
            group.leave()
        }
        group.wait()
        DispatchQueue.main.async {
            self.progressTimer?.invalidate()
            self.session = nil
        }
        if let failure { throw failure }
        return output
    }

    private func share(_ url: URL, filename: String, call: CAPPluginCall) {
        guard let presenter = bridge?.viewController else {
            call.resolve(["note": "The video was exported. Use the Files app to keep \(filename)."])
            return
        }
        let controller = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        controller.popoverPresentationController?.sourceView = presenter.view
        controller.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
        controller.completionWithItemsHandler = { _, _, _, _ in
            call.resolve(["note": "Use the share sheet to save \(filename)."])
        }
        presenter.present(controller, animated: true)
    }
}

private func barColor(_ hex: String) -> CGColor {
    let fallback = UIColor(red: 16.0 / 255.0, green: 18.0 / 255.0, blue: 22.0 / 255.0, alpha: 1).cgColor
    let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    guard digits.count == 6, let value = Int(digits, radix: 16) else { return fallback }
    return UIColor(
        red: CGFloat((value >> 16) & 0xFF) / 255.0,
        green: CGFloat((value >> 8) & 0xFF) / 255.0,
        blue: CGFloat(value & 0xFF) / 255.0,
        alpha: 1
    ).cgColor
}

private struct ExportFailure: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}
