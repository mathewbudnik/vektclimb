import Capacitor
import UIKit

/// US letter with no margins: the page brings its own, and the phone's would shrink it and push its foot onto a second sheet.
private final class LetterRenderer: UIPrintPageRenderer {
    override var paperRect: CGRect { CGRect(x: 0, y: 0, width: 612, height: 792) }
    override var printableRect: CGRect { paperRect }

    func pdf() -> Data {
        UIGraphicsPDFRenderer(bounds: paperRect).pdfData { context in
            let pages = NSRange(location: 0, length: numberOfPages)
            prepare(forDrawingPages: pages)
            for page in 0..<pages.length {
                context.beginPage()
                drawPage(at: page, in: paperRect)
            }
        }
    }
}

// The phone's own print sheet for the page on screen, through its print styles (window.print() does nothing in a web view).
@objc(VektPrintPlugin)
public class VektPrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VektPrintPlugin"
    public let jsName = "VektPrint"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "print", returnType: CAPPluginReturnPromise)]

    @objc func print(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.bridge?.webView else { return call.reject("No page to print") }
            let renderer = LetterRenderer()
            renderer.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)
            let info = UIPrintInfo(dictionary: nil)
            info.jobName = call.getString("name") ?? "VEKT"
            info.outputType = .general
            let sheet = UIPrintInteractionController.shared
            sheet.printInfo = info
            sheet.printingItem = renderer.pdf()
            sheet.present(animated: true) { _, _, error in
                if let error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }
}
