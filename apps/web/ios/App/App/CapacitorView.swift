import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        VektBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// No edge swipe back through the web history (owner 2026-12-17, on the setter's zone maps: "they make me swipe out of
// the app"). A drag near the screen's edge stays in the app; going back is the header's back button.
class VektBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.allowsBackForwardNavigationGestures = false
        // The app's own plugins (not npm packages), registered by hand.
        bridge?.registerPluginInstance(VektHealthPlugin())
        bridge?.registerPluginInstance(VektPrintPlugin())
    }
}
