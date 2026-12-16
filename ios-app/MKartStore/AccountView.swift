import SwiftUI
import MKartShared

struct AccountView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @State private var selectedSubTab = 0
    @State private var phoneLookupInput = ""
    @State private var showAddressEditor = false
    @State private var editingAddress: SavedAddress? = nil
    @State private var pendingDeleteAddress: SavedAddress? = nil
    @State private var activePolicySheet: IosLegalSheetContent? = nil
    @State private var showClearDataAlert = false
    @State private var showUpdateSheet = false

    private var installedVersionName: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String)
            ?? StoreConfig.shared.APP_VERSION_NAME
    }

    private var installedVersionCode: Int32 {
        let raw = Bundle.main.infoDictionary?["CFBundleVersion"] as? String
        return Int32(raw ?? "") ?? StoreConfig.shared.APP_VERSION_CODE
    }

    private var hasNewUpdate: Bool {
        StoreEngine.shared.isUpdateAvailable(
            currentVersionCode: installedVersionCode,
            latestVersionCode: viewModel.appConfig.latestVersionCode
        )
    }

    private var mergedOrders: [StoreOrder] {
        var seen = Set<String>()
        var result: [StoreOrder] = []
        // Cloud orders come first so Admin status updates override stale local entries
        for order in viewModel.cloudOrders + viewModel.localOrders {
            if !seen.contains(order.orderId) {
                seen.insert(order.orderId)
                result.append(order)
            }
        }
        return result
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 12) {
                // 1. Store Header & Stats
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 12) {
                        Image("MKartLogo")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 44, height: 44)
                            .cornerRadius(12)

                        VStack(alignment: .leading, spacing: 2) {
                            Text(StoreConfig.shared.STORE_NAME)
                                .font(.system(size: 15, weight: .heavy))
                                .foregroundColor(.white)
                            let liveTimings = viewModel.appConfig.storeTimings.isEmpty ? StoreConfig.shared.STORE_TIMINGS : viewModel.appConfig.storeTimings
                            Text(liveTimings)
                                .font(.system(size: 11))
                                .foregroundColor(.white.opacity(0.8))
                        }
                        Spacer()
                    }

                    HStack(spacing: 8) {
                        statBadge("Orders", "\(mergedOrders.count)") { selectedSubTab = 0 }
                        statBadge("Wishlist", "\(viewModel.wishlistProducts.count)") { selectedSubTab = 1 }
                        statBadge("Addresses", "\(viewModel.savedAddresses.count)") { selectedSubTab = 2 }
                    }
                }
                .padding(16)
                .background(
                    LinearGradient(
                        colors: [.mkartDark, Color(red: 30/255, green: 41/255, blue: 59/255)],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                )
                .cornerRadius(16)

                // 2. Sub-tabs
                HStack(spacing: 8) {
                    subTabButton("Orders (\(mergedOrders.count))", index: 0)
                    subTabButton("Wishlist (\(viewModel.wishlistProducts.count))", index: 1)
                    subTabButton("Addresses (\(viewModel.savedAddresses.count))", index: 2)
                }

                // 3. Sub-tab Content
                if selectedSubTab == 0 {
                    ordersSection
                } else if selectedSubTab == 1 {
                    wishlistSection
                } else {
                    addressesSection
                }

                // 4. Recently Viewed Products Rail (Moved from Home!)
                if !viewModel.recentlyViewedProducts.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Image(systemName: "clock.arrow.circlepath")
                                .foregroundColor(.mkartMuted)
                            Text("Recently Viewed")
                                .font(.system(size: 15, weight: .heavy))
                                .foregroundColor(.mkartDark)
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 10) {
                                ForEach(viewModel.recentlyViewedProducts, id: \.id) { product in
                                    HorizontalProductRailCard(
                                        product: product,
                                        inCartQty: viewModel.cartQuantities[product.id] ?? 0,
                                        onOpenDetail: { viewModel.openProductDetail(product) },
                                        onAddToCart: { viewModel.addToCart(product) }
                                    )
                                }
                            }
                        }
                    }
                }

                // 5. Gajuwaka Branch Support
                VStack(alignment: .leading, spacing: 10) {
                    Text("MKart Gajuwaka Store & Support")
                        .font(.system(size: 14, weight: .heavy))
                        .foregroundColor(.mkartDark)
                    let liveAddress = viewModel.appConfig.storeAddress.isEmpty ? StoreConfig.shared.STORE_ADDRESS : viewModel.appConfig.storeAddress
                    Text(liveAddress)
                        .font(.system(size: 12))
                        .foregroundColor(.mkartMuted)
                    HStack(spacing: 8) {
                        Button {
                            let phone = viewModel.appConfig.storePhone.isEmpty ? StoreConfig.shared.STORE_PHONE_E164 : viewModel.appConfig.storePhone
                            viewModel.bridge.actions.openUrl(url: "tel:\(phone)")
                        } label: {
                            Label("Call", systemImage: "phone.fill")
                                .font(.system(size: 12, weight: .bold))
                                .frame(maxWidth: .infinity)
                                .frame(height: 36)
                                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartBorder))
                        }
                        Button {
                            let wa = viewModel.appConfig.whatsappNumber.isEmpty ? StoreConfig.shared.WHATSAPP_NUMBER : viewModel.appConfig.whatsappNumber
                            let encoded = StoreEngine.shared.urlEncode(value: "Hi MKart Store! I need help with an accessory/order.")
                            viewModel.bridge.actions.openUrl(url: "https://wa.me/\(wa)?text=\(encoded)")
                        } label: {
                            Label("WhatsApp", systemImage: "message.fill")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.white)
                                .frame(maxWidth: .infinity)
                                .frame(height: 36)
                                .background(Color.mkartGreen)
                                .cornerRadius(10)
                        }
                        Button {
                            viewModel.bridge.actions.openMapsToStore()
                        } label: {
                            Label("Maps", systemImage: "map.fill")
                                .font(.system(size: 12, weight: .bold))
                                .frame(maxWidth: .infinity)
                                .frame(height: 36)
                                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartBorder))
                        }
                    }
                }
                .padding(14)
                .background(Color.white)
                .cornerRadius(14)
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))

                // 6. About, Legal & Data Privacy
                legalAndAboutSection
            }
            .padding(12)
        }
        .background(Color.mkartBg)
        .onAppear {
            if phoneLookupInput.isEmpty {
                phoneLookupInput = viewModel.savedAddresses.first?.phone ?? ""
            }
        }
        .sheet(isPresented: $showAddressEditor) {
            AddressEditorSheet(initialAddress: editingAddress) { saved in
                viewModel.saveAddress(saved)
                showAddressEditor = false
                editingAddress = nil
            }
        }
        .sheet(item: $activePolicySheet) { policy in
            PolicySheetView(policy: policy) { url in
                viewModel.bridge.actions.openUrl(url: url)
            }
        }
        .sheet(isPresented: $showUpdateSheet) {
            AppUpdateSheetView(
                installedVersionName: installedVersionName,
                installedVersionCode: installedVersionCode,
                latestVersionName: viewModel.appConfig.latestVersionName,
                latestVersionCode: viewModel.appConfig.latestVersionCode,
                updateNotes: viewModel.appConfig.updateNotes,
                updateUrl: viewModel.appConfig.iosUpdateUrl.isEmpty
                    ? StoreConfig.shared.IOS_UPDATE_URL
                    : viewModel.appConfig.iosUpdateUrl,
                hasNewUpdate: hasNewUpdate,
                isCheckingUpdate: viewModel.isCheckingUpdate,
                onCheckAgain: { viewModel.checkForAppUpdate() },
                onOpenUrl: { url in viewModel.bridge.actions.openUrl(url: url) }
            )
        }
        .alert("Delete Address?", isPresented: Binding(
            get: { pendingDeleteAddress != nil },
            set: { if !$0 { pendingDeleteAddress = nil } }
        )) {
            Button("Delete", role: .destructive) {
                if let addr = pendingDeleteAddress {
                    viewModel.deleteAddress(addr.id)
                }
                pendingDeleteAddress = nil
            }
            Button("Cancel", role: .cancel) {
                pendingDeleteAddress = nil
            }
        } message: {
            if let addr = pendingDeleteAddress {
                Text("Remove \(addr.fullName) (\(addr.label)) from your saved addresses?")
            }
        }
        .alert("Clear App Data & Delete Info", isPresented: $showClearDataAlert) {
            Button("Clear Device Data", role: .destructive) {
                viewModel.clearAllUserData()
            }
            Button("Request Cloud Deletion") {
                viewModel.bridge.actions.openUrl(url: StoreConfig.shared.DATA_DELETION_URL)
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Clear all locally saved addresses, shopping bag, wishlist, search history, and order history from this device. Tap \"Request Cloud Deletion\" to remove past server order records.")
        }
    }

    private var ordersSection: some View {
        VStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Sync Cloud Orders by Phone")
                    .font(.system(size: 13, weight: .heavy))
                    .foregroundColor(.mkartDark)
                HStack(spacing: 8) {
                    TextField("10-digit mobile number", text: $phoneLookupInput)
                        .keyboardType(.phonePad)
                        .padding(10)
                        .background(Color.mkartBg)
                        .cornerRadius(8)

                    Button {
                        viewModel.lookupOrdersByPhone(phoneLookupInput)
                    } label: {
                        if viewModel.isLoadingCloudOrders {
                            ProgressView()
                                .tint(.white)
                                .frame(width: 68, height: 40)
                        } else {
                            Text("Find")
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(.white)
                                .frame(width: 68, height: 40)
                        }
                    }
                    .background(Color.flipkartBlue)
                    .cornerRadius(10)
                    .disabled(viewModel.isLoadingCloudOrders)
                }
                if let err = viewModel.cloudOrdersError {
                    Text(err)
                        .font(.system(size: 11))
                        .foregroundColor(.mkartRed)
                }
            }
            .padding(12)
            .background(Color.white)
            .cornerRadius(14)
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))

            if mergedOrders.isEmpty {
                emptyNote("No Orders Yet", "Place an order from your bag or look up past orders using your mobile number above.")
            } else {
                ForEach(mergedOrders, id: \.orderId) { order in
                    let statusLower = order.orderStatus.lowercased()
                    let payLower = order.paymentStatus.lowercased()
                    let isCancelled = statusLower.contains("cancel") || statusLower.contains("declined")
                    let isNotReceived = statusLower.contains("not received") || payLower.contains("not received")
                    let isDeclined = statusLower.contains("declined") || payLower.contains("declined") || payLower.contains("failed")
                    let isPayIssue = isNotReceived || isDeclined
                    let isDelivered = statusLower == "delivered"
                    let pillBg: Color = isDelivered ? .mkartGreenBg : ((isCancelled || isPayIssue) ? .mkartRedBg : .blueTintBg)
                    let pillFg: Color = isDelivered ? .mkartGreen : ((isCancelled || isPayIssue) ? .mkartRedDark : .flipkartBlue)
                    let alertHeading = isNotReceived
                        ? "Order Cancelled: Payment Not Received"
                        : (isDeclined ? "Order Cancelled: Payment Declined" : (isCancelled ? "Order Cancelled" : ""))
                    let alertSub = isNotReceived
                        ? "Payment was not received or verified for this order. If money was debited, tap WhatsApp Update with your UPI screenshot."
                        : (isDeclined ? "Your payment was declined or failed verification. Place a new order or tap WhatsApp Update if debited." : (isCancelled ? "\(order.paymentStatus). Tap WhatsApp Update if you need help." : ""))

                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("Order \(order.orderId)")
                                .font(.system(size: 14, weight: .heavy))
                            Spacer()
                            Text(order.orderStatus)
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(pillFg)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(pillBg)
                                .cornerRadius(6)
                        }
                        Text("\(order.createdAtDisplay) • \(order.deliveryType.title)")
                            .font(.system(size: 11))
                            .foregroundColor(.mkartMuted)
                        if !alertHeading.isEmpty {
                            HStack(alignment: .top, spacing: 8) {
                                Image(systemName: "exclamationmark.circle.fill")
                                    .foregroundColor(.mkartRedDark)
                                    .font(.system(size: 14))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(alertHeading)
                                        .font(.system(size: 12, weight: .heavy))
                                        .foregroundColor(.mkartRedDark)
                                    Text(alertSub)
                                        .font(.system(size: 11))
                                        .foregroundColor(.mkartRedDark)
                                }
                            }
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.mkartRedBg)
                            .cornerRadius(10)
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartRed.opacity(0.25)))
                        }
                        Divider()
                        ForEach(order.items, id: \.productId) { item in
                            Text("• \(item.title) x\(item.quantity) (\(StoreEngine.shared.formatPrice(amount: item.unitPrice * Double(item.quantity))))")
                                .font(.system(size: 12))
                                .lineLimit(1)
                        }
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Total: \(StoreEngine.shared.formatPrice(amount: order.totalAmount))")
                                    .font(.system(size: 14, weight: .heavy))
                                if !order.paymentStatus.isEmpty {
                                    Text(order.paymentStatus)
                                        .font(.system(size: 11, weight: isPayIssue ? .bold : .regular))
                                        .foregroundColor(isPayIssue ? .mkartRedDark : .mkartMuted)
                                }
                            }
                            Spacer()
                            Button("WhatsApp Update") {
                                let rawWa = viewModel.appConfig.whatsappNumber.isEmpty ? StoreConfig.shared.WHATSAPP_NUMBER : viewModel.appConfig.whatsappNumber
                                let wa = rawWa.filter { $0.isNumber }
                                let msg = StoreEngine.shared.formatWhatsAppOrderMessage(order: order)
                                let encoded = StoreEngine.shared.urlEncode(value: msg)
                                viewModel.bridge.actions.openUrl(url: "https://wa.me/\(wa)?text=\(encoded)")
                            }
                            .font(.system(size: 11, weight: .bold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.mkartBorder))
                        }
                    }
                    .padding(14)
                    .background((isCancelled || isPayIssue) ? Color.mkartRedBg.opacity(0.35) : Color.white)
                    .cornerRadius(14)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke((isCancelled || isPayIssue) ? Color.mkartRed.opacity(0.35) : Color.mkartBorder))
                }
            }
        }
    }

    private var wishlistSection: some View {
        Group {
            if viewModel.wishlistProducts.isEmpty {
                emptyNote("Your Wishlist is Empty", "Tap the heart icon on any accessory to save it here for quick buying.")
            } else {
                LazyVGrid(
                    columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                    spacing: 10
                ) {
                    ForEach(viewModel.wishlistProducts, id: \.id) { product in
                        StoreProductGridCard(
                            product: product,
                            isWishlisted: true,
                            inCartQty: viewModel.cartQuantities[product.id] ?? 0,
                            onOpenDetail: { viewModel.openProductDetail(product) },
                            onToggleWishlist: { viewModel.toggleWishlist(product) },
                            onAddToCart: { viewModel.addToCart(product) },
                            onDecrementCart: {
                                let current = Int32(viewModel.cartQuantities[product.id] ?? 0)
                                viewModel.updateCartItemQuantity(productId: product.id, newQty: current - 1)
                            }
                        )
                    }
                }
            }
        }
    }

    private var addressesSection: some View {
        VStack(spacing: 10) {
            Button {
                editingAddress = nil
                showAddressEditor = true
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "plus")
                    Text("Add New Address")
                }
                .font(.system(size: 13, weight: .heavy))
                .foregroundColor(.flipkartBlue)
                .frame(maxWidth: .infinity)
                .frame(height: 44)
                .background(Color.white)
                .cornerRadius(12)
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.flipkartBlue))
            }

            if viewModel.savedAddresses.isEmpty {
                emptyNote("No Saved Addresses", "Tap \"Add New Address\" above or save an address during checkout for one-tap reuse.")
            } else {
                ForEach(viewModel.savedAddresses, id: \.id) { addr in
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(addr.fullName)
                                .font(.system(size: 14, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            Text(addr.label.uppercased())
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(.flipkartBlue)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(Color.blueTintBg)
                                .cornerRadius(6)
                            Spacer()
                            Button {
                                editingAddress = addr
                                showAddressEditor = true
                            } label: {
                                Image(systemName: "pencil")
                                    .foregroundColor(.flipkartBlue)
                                    .padding(6)
                            }
                            Button {
                                pendingDeleteAddress = addr
                            } label: {
                                Image(systemName: "trash")
                                    .foregroundColor(.mkartRed)
                                    .padding(6)
                            }
                        }

                        let landmarkText = addr.landmark.isEmpty ? "" : " (Near \(addr.landmark))"
                        Text("\(addr.addressLine)\(landmarkText), \(addr.area), \(addr.city) - \(addr.pincode)")
                            .font(.system(size: 12))
                            .foregroundColor(.mkartMuted)
                        Text("Mobile: \(addr.phone)")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.mkartDark)
                    }
                    .padding(14)
                    .background(Color.white)
                    .cornerRadius(14)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
                }
            }
        }
    }

    private func statBadge(_ label: String, _ value: String, onTap: @escaping () -> Void) -> some View {
        Button(action: onTap) {
            VStack(spacing: 2) {
                Text(value)
                    .font(.system(size: 16, weight: .heavy))
                    .foregroundColor(.white)
                Text(label)
                    .font(.system(size: 10))
                    .foregroundColor(.white.opacity(0.8))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
            .background(Color.white.opacity(0.12))
            .cornerRadius(10)
        }
    }

    private func subTabButton(_ label: String, index: Int) -> some View {
        Button {
            selectedSubTab = index
        } label: {
            Text(label)
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(selectedSubTab == index ? .white : .mkartDark)
                .lineLimit(1)
                .frame(maxWidth: .infinity)
                .frame(height: 36)
                .background(selectedSubTab == index ? Color.mkartDark : Color.white)
                .cornerRadius(10)
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(selectedSubTab == index ? Color.mkartDark : Color.mkartBorder))
        }
    }

    private func emptyNote(_ title: String, _ subtitle: String) -> some View {
        VStack(spacing: 4) {
            Text(title)
                .font(.system(size: 15, weight: .bold))
                .foregroundColor(.mkartDark)
            Text(subtitle)
                .font(.system(size: 12))
                .foregroundColor(.mkartMuted)
                .multilineTextAlignment(.center)
        }
        .padding(22)
        .frame(maxWidth: .infinity)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
    }

    private var legalAndAboutSection: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("About, Legal & Data Privacy")
                .font(.system(size: 14, weight: .heavy))
                .foregroundColor(.mkartDark)
                .padding(.horizontal, 14)
                .padding(.vertical, 12)

            Divider()

            legalRow(
                icon: "arrow.down.app",
                title: "Update App to Latest Version",
                subtitle: hasNewUpdate
                    ? "New v\(viewModel.appConfig.latestVersionName) available • Tap to update"
                    : "Installed: v\(installedVersionName) • Tap to check & update",
                tint: hasNewUpdate ? .flipkartBlue : .mkartDark
            ) {
                showUpdateSheet = true
                viewModel.checkForAppUpdate()
            }
            Divider().padding(.horizontal, 14)

            legalRow(
                icon: "info.circle",
                title: "About MKart Store",
                subtitle: "App v\(installedVersionName) • Store & contact details",
                tint: .mkartDark
            ) {
                activePolicySheet = IosLegalSheetContent(
                    id: "about",
                    title: "About MKart Store",
                    body: StoreConfig.shared.ABOUT_APP_TEXT,
                    webUrl: StoreConfig.shared.SITE_URL,
                    webLabel: "Visit Website"
                )
            }
            Divider().padding(.horizontal, 14)

            legalRow(
                icon: "hand.raised",
                title: "Privacy Policy",
                subtitle: "How order & device data is handled",
                tint: .mkartDark
            ) {
                activePolicySheet = IosLegalSheetContent(
                    id: "privacy",
                    title: "Privacy Policy",
                    body: StoreConfig.shared.PRIVACY_POLICY_TEXT,
                    webUrl: StoreConfig.shared.PRIVACY_POLICY_URL,
                    webLabel: "Open Full Web Policy"
                )
            }
            Divider().padding(.horizontal, 14)

            legalRow(
                icon: "doc.text",
                title: "Terms & Conditions",
                subtitle: "Pricing, pickup, payments & terms of use",
                tint: .mkartDark
            ) {
                activePolicySheet = IosLegalSheetContent(
                    id: "terms",
                    title: "Terms & Conditions",
                    body: StoreConfig.shared.TERMS_AND_CONDITIONS_TEXT,
                    webUrl: StoreConfig.shared.TERMS_URL,
                    webLabel: "Open Full Web Terms"
                )
            }
            Divider().padding(.horizontal, 14)

            legalRow(
                icon: "shippingbox",
                title: "Shipping, Return & Refund Policy",
                subtitle: "Delivery, store pickup, warranty & refund rules",
                tint: .mkartDark
            ) {
                activePolicySheet = IosLegalSheetContent(
                    id: "refund",
                    title: "Shipping, Return & Refund Policy",
                    body: StoreConfig.shared.SHIPPING_RETURN_REFUND_TEXT,
                    webUrl: StoreConfig.shared.REFUND_POLICY_URL,
                    webLabel: "View Policy Online"
                )
            }
            Divider().padding(.horizontal, 14)

            legalRow(
                icon: "trash.slash",
                title: "Clear App Data & Delete Info",
                subtitle: "Erase saved addresses, bag, wishlist & request server deletion",
                tint: .mkartRed
            ) {
                showClearDataAlert = true
            }
        }
        .background(Color.white)
        .cornerRadius(14)
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
    }

    private func legalRow(
        icon: String,
        title: String,
        subtitle: String,
        tint: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(tint)
                    .frame(width: 22)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(tint)
                    Text(subtitle)
                        .font(.system(size: 11))
                        .foregroundColor(.mkartMuted)
                        .lineLimit(1)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(.mkartMuted)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
        }
    }
}

private struct IosLegalSheetContent: Identifiable {
    let id: String
    let title: String
    let body: String
    let webUrl: String?
    let webLabel: String?
}

private struct PolicySheetView: View {
    let policy: IosLegalSheetContent
    let onOpenUrl: (String) -> Unit
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(policy.body)
                        .font(.system(size: 13))
                        .foregroundColor(.mkartDark)
                        .lineSpacing(4)

                    if let url = policy.webUrl {
                        Button {
                            dismiss()
                            onOpenUrl(url)
                        } label: {
                            HStack {
                                Image(systemName: "safari")
                                Text(policy.webLabel ?? "Open Online")
                            }
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.white)
                            .frame(maxWidth: .infinity)
                            .frame(height: 44)
                            .background(Color.flipkartBlue)
                            .cornerRadius(12)
                        }
                    }
                }
                .padding(16)
            }
            .navigationTitle(policy.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .fontWeight(.bold)
                }
            }
        }
    }
}

private struct AppUpdateSheetView: View {
    let installedVersionName: String
    let installedVersionCode: Int32
    let latestVersionName: String
    let latestVersionCode: Int32
    let updateNotes: String
    let updateUrl: String
    let hasNewUpdate: Bool
    let isCheckingUpdate: Bool
    let onCheckAgain: () -> Void
    let onOpenUrl: (String) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Installed Version: v\(installedVersionName) (Build \(installedVersionCode))")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(.mkartMuted)
                        Text("Latest Version: v\(latestVersionName) (Build \(latestVersionCode))")
                            .font(.system(size: 15, weight: .heavy))
                            .foregroundColor(hasNewUpdate ? .flipkartBlue : .mkartGreen)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(hasNewUpdate ? Color.blueTintBg : Color.mkartBg)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(hasNewUpdate ? Color.flipkartBlue : Color.mkartBorder))

                    if isCheckingUpdate {
                        HStack(spacing: 10) {
                            ProgressView()
                            Text("Checking MKart server for latest version...")
                                .font(.system(size: 13))
                                .foregroundColor(.mkartMuted)
                        }
                    } else if hasNewUpdate {
                        Text("A newer version of MKart Store is ready! Tap below to open the download/install page for the latest release.")
                            .font(.system(size: 13))
                            .foregroundColor(.mkartDark)
                            .lineSpacing(3)
                    } else {
                        Text("You're running the latest configured version. You can tap below anytime to visit the download & install page.")
                            .font(.system(size: 13))
                            .foregroundColor(.mkartMuted)
                            .lineSpacing(3)
                    }

                    if !updateNotes.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("What's New")
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(.mkartDark)
                            Text(updateNotes)
                                .font(.system(size: 13))
                                .foregroundColor(.mkartDark)
                                .lineSpacing(3)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.white)
                        .cornerRadius(10)
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartBorder))
                    }

                    Button {
                        dismiss()
                        onOpenUrl(updateUrl)
                    } label: {
                        HStack {
                            Image(systemName: "arrow.down.circle.fill")
                            Text(hasNewUpdate ? "Download & Update Now" : "Open Update / Install Page")
                        }
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .background(Color.flipkartBlue)
                        .cornerRadius(12)
                    }

                    Button {
                        onCheckAgain()
                    } label: {
                        HStack {
                            Image(systemName: "arrow.clockwise")
                            Text("Check Again")
                        }
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.flipkartBlue)
                        .frame(maxWidth: .infinity)
                        .frame(height: 42)
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.flipkartBlue))
                    }
                    .disabled(isCheckingUpdate)
                }
                .padding(16)
            }
            .navigationTitle("App Update")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Close") { dismiss() }
                        .fontWeight(.bold)
                }
            }
        }
    }
}

private struct AddressEditorSheet: View {
    let initialAddress: SavedAddress?
    let onSave: (SavedAddress) -> Unit
    @Environment(\.dismiss) private var dismiss

    @State private var label = "Home"
    @State private var fullName = ""
    @State private var phone = ""
    @State private var addressLine = ""
    @State private var landmark = ""
    @State private var area = ""
    @State private var city = "Visakhapatnam"
    @State private var pincode = StoreConfig.shared.DEFAULT_PINCODE
    @State private var validationError: String? = nil

    var body: some View {
        NavigationStack {
            Form {
                Section("Address Type") {
                    Picker("Label", selection: $label) {
                        Text("Home").tag("Home")
                        Text("Work").tag("Work")
                        Text("Other").tag("Other")
                    }
                    .pickerStyle(.segmented)
                }

                Section("Contact & Address") {
                    TextField("Full Name *", text: $fullName)
                    TextField("10-Digit Mobile *", text: $phone)
                        .keyboardType(.phonePad)
                    TextField("House / Flat / Street *", text: $addressLine)
                    TextField("Landmark (Optional)", text: $landmark)
                    TextField("Area / Locality *", text: $area)
                    TextField("City *", text: $city)
                    TextField("6-Digit PIN Code *", text: $pincode)
                        .keyboardType(.numberPad)
                }

                if let err = validationError {
                    Section {
                        Text(err)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.mkartRed)
                    }
                }
            }
            .navigationTitle(initialAddress == nil ? "Add New Address" : "Edit Address")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(initialAddress == nil ? "Save" : "Update") {
                        let cleanPhone = phone.filter { $0.isNumber }
                        let cleanPin = pincode.filter { $0.isNumber }
                        if fullName.trimmingCharacters(in: .whitespaces).isEmpty {
                            validationError = "Enter recipient's full name."
                        } else if cleanPhone.count != 10 {
                            validationError = "Enter a valid 10-digit mobile number."
                        } else if addressLine.trimmingCharacters(in: .whitespaces).isEmpty {
                            validationError = "Enter house/door no. & street address."
                        } else if area.trimmingCharacters(in: .whitespaces).isEmpty {
                            validationError = "Enter area or locality."
                        } else if city.trimmingCharacters(in: .whitespaces).isEmpty {
                            validationError = "Enter city."
                        } else if cleanPin.count != 6 {
                            validationError = "Enter a valid 6-digit PIN code."
                        } else {
                            let id = initialAddress?.id ?? "addr_\(StoreEngine.shared.generateOrderId(nowMillis: Int64(Date().timeIntervalSince1970 * 1000)))"
                            onSave(
                                SavedAddress(
                                    id: id,
                                    label: label,
                                    fullName: fullName.trimmingCharacters(in: .whitespaces),
                                    phone: cleanPhone,
                                    addressLine: addressLine.trimmingCharacters(in: .whitespaces),
                                    landmark: landmark.trimmingCharacters(in: .whitespaces),
                                    area: area.trimmingCharacters(in: .whitespaces),
                                    city: city.trimmingCharacters(in: .whitespaces),
                                    pincode: cleanPin
                                )
                            )
                        }
                    }
                    .fontWeight(.bold)
                }
            }
            .onAppear {
                if let addr = initialAddress {
                    label = addr.label.isEmpty ? "Home" : addr.label
                    fullName = addr.fullName
                    phone = addr.phone
                    addressLine = addr.addressLine
                    landmark = addr.landmark
                    area = addr.area
                    city = addr.city.isEmpty ? "Visakhapatnam" : addr.city
                    pincode = addr.pincode
                }
            }
        }
    }
}
