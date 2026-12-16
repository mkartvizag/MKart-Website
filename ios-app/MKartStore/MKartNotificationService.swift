import Foundation
import UIKit
import UserNotifications
import BackgroundTasks
import MKartShared

final class MKartNotificationService: NSObject, UNUserNotificationCenterDelegate {
    static let shared = MKartNotificationService()
    static let bgRefreshIdentifier = "com.mkart.store.backgroundRefresh"

    private let knownStatusesKey = "mkart_ios_known_order_statuses"
    private let seenPillKey = "mkart_ios_seen_pill_id"
    private let knownCouponsKey = "mkart_ios_known_coupons"

    var onDeepLinkTarget: ((String) -> Void)?

    private override init() {
        super.init()
    }

    func configureOnLaunch() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.requestAuthorization(options: [.alert, .badge, .sound]) { _, _ in }

        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.bgRefreshIdentifier, using: nil) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            self.handleBackgroundRefresh(task: refreshTask)
        }
        scheduleNextBackgroundRefresh()
    }

    func scheduleNextBackgroundRefresh() {
        let request = BGAppRefreshTaskRequest(identifier: Self.bgRefreshIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }

    func recordPlacedOrderStatus(_ order: StoreOrder) {
        var map = loadKnownStatuses()
        map[order.orderId] = "\(order.orderStatus)||\(order.paymentStatus)"
        saveKnownStatuses(map)
    }

    func evaluateConfigAlerts(_ cfg: RemoteAppConfig, fireSystemNotification: Bool) {
        if let pill = cfg.livePill, pill.enabled, !pill.id.isEmpty, !pill.title.isEmpty {
            let lastSeen = UserDefaults.standard.string(forKey: seenPillKey) ?? ""
            if lastSeen != pill.id {
                UserDefaults.standard.set(pill.id, forKey: seenPillKey)
                if fireSystemNotification {
                    postLocalNotification(
                        id: "pill_\(pill.id)",
                        title: pill.title,
                        body: pill.subtitle.isEmpty ? "MKart Old Gajuwaka • Tap to view offer" : pill.subtitle,
                        target: pill.targetType.isEmpty ? "tab:trending" : pill.targetType
                    )
                }
            }
        }

        let activeCoupons = cfg.coupons.filter { $0.active && !$0.code.isEmpty }
        let currentCodes = activeCoupons.map { $0.code.uppercased() }
        if UserDefaults.standard.object(forKey: knownCouponsKey) == nil {
            UserDefaults.standard.set(currentCodes, forKey: knownCouponsKey)
        } else {
            let previous = Set(UserDefaults.standard.stringArray(forKey: knownCouponsKey) ?? [])
            let added = activeCoupons.filter { !previous.contains($0.code.uppercased()) }
            UserDefaults.standard.set(currentCodes, forKey: knownCouponsKey)
            if fireSystemNotification, let first = added.first {
                postLocalNotification(
                    id: "coupon_\(first.code.uppercased())",
                    title: "New Offer: Use \(first.code.uppercased()) (\(first.title))",
                    body: first.description_.isEmpty ? "Tap to apply coupon automatically in your Bag." : first.description_,
                    target: "coupon:\(first.code.uppercased())"
                )
            }
        }
    }

    func evaluateOrderAlerts(_ orders: [StoreOrder], localSnapshot: [StoreOrder], fireSystemNotification: Bool) {
        var map = loadKnownStatuses()
        let localById = Dictionary(uniqueKeysWithValues: localSnapshot.map { ($0.orderId, $0) })
        var dirty = false

        for order in orders {
            let sig = "\(order.orderStatus)||\(order.paymentStatus)"
            let prev = map[order.orderId]
            let localBaseline = localById[order.orderId].map { "\($0.orderStatus)||\($0.paymentStatus)" }
            let baseline = prev ?? localBaseline

            if fireSystemNotification, let base = baseline, base != sig {
                let (title, body) = formatOrderCopy(order)
                postLocalNotification(
                    id: "order_\(order.orderId)_\(order.orderStatus)",
                    title: title,
                    body: body,
                    target: "orders"
                )
            }
            if prev != sig {
                map[order.orderId] = sig
                dirty = true
            }
        }
        if dirty {
            saveKnownStatuses(map)
        }
    }

    private func formatOrderCopy(_ order: StoreOrder) -> (String, String) {
        let status = order.orderStatus.trimmingCharacters(in: .whitespacesAndNewlines)
        let statusLower = status.lowercased()
        let payLower = order.paymentStatus.lowercased()
        let price = StoreEngine.shared.formatPrice(amount: order.totalAmount)
        if status.caseInsensitiveCompare("Confirmed") == .orderedSame {
            return ("Order #\(order.orderId) Confirmed!", "Your order (\(price)) is confirmed & being packed at MKart Old Gajuwaka.")
        }
        if status.caseInsensitiveCompare("Ready for Pickup") == .orderedSame {
            return ("Ready for Pickup! — Order #\(order.orderId)", "Your items (\(price)) are packed & ready at MKart Old Gajuwaka counter!")
        }
        if status.caseInsensitiveCompare("Out for Delivery") == .orderedSame {
            return ("Out for Delivery! — Order #\(order.orderId)", "Your MKart order (\(price)) is on the way.")
        }
        if status.caseInsensitiveCompare("Delivered") == .orderedSame {
            return ("Delivered! — Order #\(order.orderId)", "Your order (\(price)) was delivered. Thank you for shopping at MKart!")
        }
        if statusLower.contains("not received") || payLower.contains("not received") {
            return ("Order #\(order.orderId) Cancelled — Payment Not Received", "Payment was not received for your order (\(price)). Share your UPI screenshot on WhatsApp if debited.")
        }
        if statusLower.contains("declined") || payLower.contains("declined") || payLower.contains("failed") {
            return ("Order #\(order.orderId) Cancelled — Payment Declined", "Payment was declined/failed for your order (\(price)). Place a new order or contact MKart support.")
        }
        if statusLower.contains("cancel") {
            return ("Order #\(order.orderId) Cancelled", "Status updated (\(order.paymentStatus)). Tap to view order details or contact MKart support.")
        }
        return ("Order #\(order.orderId): \(status)", "\(order.paymentStatus) • \(price)")
    }

    private func handleBackgroundRefresh(task: BGAppRefreshTask) {
        scheduleNextBackgroundRefresh()
        let bridge = MKartIosBridge()
        let addresses = bridge.preferences.loadAddresses()
        let locals = bridge.preferences.loadLocalOrders()
        let rawPhone = addresses.first?.phone ?? locals.first?.customerPhone ?? ""
        let cleanPhone = String(rawPhone.filter { $0.isNumber }.suffix(10))

        let group = DispatchGroup()
        var succeeded = true

        group.enter()
        bridge.fetchAppConfig(
            onSuccess: { cfg in
                bridge.preferences.saveCachedAppConfig(config: cfg)
                self.evaluateConfigAlerts(cfg, fireSystemNotification: true)
                group.leave()
            },
            onError: { _ in
                succeeded = false
                group.leave()
            }
        )

        if cleanPhone.count == 10 {
            group.enter()
            bridge.fetchOrdersByPhone(
                phone: cleanPhone,
                onSuccess: { fetched in
                    self.evaluateOrderAlerts(fetched, localSnapshot: locals, fireSystemNotification: true)
                    group.leave()
                },
                onError: { _ in
                    group.leave()
                }
            )
        }

        task.expirationHandler = {
            succeeded = false
        }

        group.notify(queue: .main) {
            task.setTaskCompleted(success: succeeded)
        }
    }

    func postLocalNotification(id: String, title: String, body: String, target: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = ["target": target]

        let req = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .list])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let target = (response.notification.request.content.userInfo["target"] as? String) ?? "orders"
        DispatchQueue.main.async {
            self.onDeepLinkTarget?(target)
        }
        completionHandler()
    }

    private func loadKnownStatuses() -> [String: String] {
        (UserDefaults.standard.dictionary(forKey: knownStatusesKey) as? [String: String]) ?? [:]
    }

    private func saveKnownStatuses(_ map: [String: String]) {
        UserDefaults.standard.set(map, forKey: knownStatusesKey)
    }
}
