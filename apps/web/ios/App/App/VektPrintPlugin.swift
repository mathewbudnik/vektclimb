import Capacitor
import UIKit

// The phone's own print sheet for the page on screen, through its print styles (window.print() does nothing in a web view).
@objc(VektPrintPlugin)
public class VektPrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VektPrintPlugin"
    public let jsName = "VektPrint"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "print", returnType: CAPPluginReturnPromise)]

    @objc func print(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.bridge?.webView else { return call.reject("No page to print") }
            let info = UIPrintInfo(dictionary: nil)
            info.jobName = call.getString("name") ?? "VEKT"
            info.outputType = .general
            let sheet = UIPrintInteractionController.shared
            sheet.printInfo = info
            sheet.printFormatter = webView.viewPrintFormatter()
            sheet.present(animated: true) { _, _, error in
                if let error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }
}
