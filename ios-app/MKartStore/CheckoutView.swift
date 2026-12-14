import SwiftUI
import MKartShared

struct CheckoutView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    let items: [CartItem]

    @State private var step = 1
    @State private var deliveryType: DeliveryType = .homeDelivery
    @State private var paymentMethod: PaymentMethod = .upiDirect
    @State private var paymentLaunched = false
    @State private var fullName = ""
    @State private var phone = ""
    @State private var addressLine = ""
    @State private var landmark = ""
    @State private var area = ""
    @State private var city = "Visakhapatnam"
    @State private var pincode = StoreConfig.shared.DEFAULT_PINCODE
    @State private var saveAddressToggle = true
    @State private var pendingOrderId = StoreEngine.shared.generateOrderId(
        nowMillis: Int64(Date().timeIntervalSince1970 * 1000)
    )
    @State private var placedOrder: StoreOrder? = nil
    @State private var checkoutCoupon = ""
    @State private var checkoutCouponInput = ""
    @State private var upiStartedAt: Date? = nil
    @State private var nowDate = Date()
    private let upiTicker = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    private var summary: CartSummary {
        return StoreEngine.shared.calculateCartSummary(
            items: items,
            couponCode: checkoutCoupon,
            availableCoupons: viewModel.appConfig.coupons,
            deliveryType: deliveryType,
            paymentMethod: step == 1 ? nil : paymentMethod
        )
    }

    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                if step < 3 {
                    Button {
                        if step == 2 {
                            step = 1
                        } else {
                            viewModel.checkoutItems = nil
                            viewModel.checkoutWasFromCart = false
                        }
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 17, weight: .bold))
                            .foregroundColor(.mkartDark)
                            .padding(8)
                    }
                }
                Text(step == 1 ? "Delivery Details" : step == 2 ? "Payment Method" : "Order Confirmed")
                    .font(.system(size: 17, weight: .heavy))
                    .foregroundColor(.mkartDark)
                Spacer()
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .background(Color.white)

            ScrollView {
                VStack(spacing: 12) {
                    // 3-Step Indicator
                    HStack {
                        stepBadge(1, "Address")
                        Rectangle().frame(height: 2).foregroundColor(step >= 2 ? .mkartRed : .mkartBorder)
                        stepBadge(2, "Payment")
                        Rectangle().frame(height: 2).foregroundColor(step >= 3 ? .mkartGreen : .mkartBorder)
                        stepBadge(3, "Done")
                    }
                    .padding(12)
                    .background(Color.white)
                    .cornerRadius(12)

                    if step == 1 {
                        // Delivery Mode
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Select Fulfillment Method")
                                .font(.system(size: 14, weight: .heavy))
                            ForEach([DeliveryType.homeDelivery, .storePickup], id: \.self) { option in
                                Button {
                                    deliveryType = option
                                    if option == .storePickup {
                                        paymentMethod = .payAtStore
                                    } else if paymentMethod == .payAtStore || paymentMethod == .cashOnDelivery {
                                        paymentMethod = .upiDirect
                                    }
                                } label: {
                                    HStack {
                                        Image(systemName: deliveryType == option ? "largecircle.fill.circle" : "circle")
                                            .foregroundColor(deliveryType == option ? .mkartRed : .mkartMuted)
                                        VStack(alignment: .leading) {
                                            Text(option.title)
                                                .font(.system(size: 13, weight: .bold))
                                                .foregroundColor(.mkartDark)
                                            Text(option.subtitle)
                                                .font(.system(size: 11))
                                                .foregroundColor(.mkartMuted)
                                        }
                                        Spacer()
                                    }
                                    .padding(10)
                                    .background(deliveryType == option ? Color.mkartRedBg : Color.mkartBg)
                                    .cornerRadius(10)
                                }
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)

                        // Saved Addresses Quick Picker
                        if !viewModel.savedAddresses.isEmpty && deliveryType == .homeDelivery {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(viewModel.savedAddresses, id: \.id) { addr in
                                        Button {
                                            fullName = addr.fullName
                                            phone = addr.phone
                                            addressLine = addr.addressLine
                                            landmark = addr.landmark
                                            area = addr.area
                                            city = addr.city
                                            pincode = addr.pincode
                                        } label: {
                                            VStack(alignment: .leading, spacing: 2) {
                                                Text("\(addr.fullName) • \(addr.label)")
                                                    .font(.system(size: 12, weight: .bold))
                                                    .foregroundColor(.mkartDark)
                                                Text("\(addr.area), \(addr.pincode)")
                                                    .font(.system(size: 11))
                                                    .foregroundColor(.mkartMuted)
                                            }
                                            .padding(10)
                                            .background(Color.white)
                                            .cornerRadius(10)
                                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.flipkartBlue))
                                        }
                                    }
                                }
                            }
                        }

                        // Customer / Address Form
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Customer Information")
                                .font(.system(size: 14, weight: .heavy))
                            TextField("Full Name *", text: $fullName)
                                .textFieldStyle(.roundedBorder)
                            TextField("10-Digit Mobile *", text: $phone)
                                .keyboardType(.phonePad)
                                .textFieldStyle(.roundedBorder)

                            if deliveryType == .homeDelivery {
                                TextField("House / Flat / Street *", text: $addressLine)
                                    .textFieldStyle(.roundedBorder)
                                TextField("Landmark (Optional)", text: $landmark)
                                    .textFieldStyle(.roundedBorder)
                                TextField("Area / Locality *", text: $area)
                                    .textFieldStyle(.roundedBorder)
                                HStack {
                                    TextField("City *", text: $city)
                                        .textFieldStyle(.roundedBorder)
                                    TextField("PIN Code *", text: $pincode)
                                        .keyboardType(.numberPad)
                                        .textFieldStyle(.roundedBorder)
                                }
                                Toggle("Save address for future orders", isOn: $saveAddressToggle)
                                    .tint(.mkartRed)
                            } else {
                                let addr = viewModel.appConfig.storeAddress.isEmpty ? StoreConfig.shared.STORE_ADDRESS : viewModel.appConfig.storeAddress
                                Text("Pickup Location: \(addr)")
                                    .font(.system(size: 12))
                                    .foregroundColor(.mkartMuted)
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)

                        Button("Continue to Payment") {
                            let cleanName = fullName.trimmingCharacters(in: .whitespacesAndNewlines)
                            let cleanPhone = phone.filter { $0.isNumber }
                            let cleanAddr = addressLine.trimmingCharacters(in: .whitespacesAndNewlines)
                            let cleanLandmark = landmark.trimmingCharacters(in: .whitespacesAndNewlines)
                            let cleanArea = area.trimmingCharacters(in: .whitespacesAndNewlines)
                            let cleanCity = city.trimmingCharacters(in: .whitespacesAndNewlines)
                            let cleanPin = pincode.filter { $0.isNumber }
                            if cleanName.isEmpty {
                                viewModel.showToast("Enter your full name.")
                                return
                            }
                            if cleanPhone.count != 10 {
                                viewModel.showToast("Enter a valid 10-digit mobile number.")
                                return
                            }
                            if deliveryType == .homeDelivery &&
                                (cleanAddr.isEmpty || cleanArea.isEmpty || cleanCity.isEmpty || cleanPin.count != 6) {
                                viewModel.showToast("Complete street address, area, city & 6-digit PIN code.")
                                return
                            }
                            fullName = cleanName
                            addressLine = cleanAddr
                            landmark = cleanLandmark
                            area = cleanArea
                            city = cleanCity
                            pincode = cleanPin
                            if deliveryType == .homeDelivery && saveAddressToggle {
                                viewModel.saveAddress(
                                    SavedAddress(
                                        id: "addr_\(StoreEngine.shared.generateOrderId(nowMillis: Int64(Date().timeIntervalSince1970 * 1000)))",
                                        label: "Home",
                                        fullName: cleanName,
                                        phone: cleanPhone,
                                        addressLine: cleanAddr,
                                        landmark: cleanLandmark,
                                        area: cleanArea,
                                        city: cleanCity,
                                        pincode: cleanPin
                                    )
                                )
                            }
                            step = 2
                        }
                        .font(.system(size: 14, weight: .heavy))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .background(Color.mkartRed)
                        .cornerRadius(12)
                    } else if step == 2 {
                        VStack(alignment: .leading, spacing: 10) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Order Summary • ID \(pendingOrderId)")
                                    .font(.system(size: 13, weight: .heavy))
                                    .foregroundColor(.mkartDark)
                                ForEach(items, id: \.productId) { item in
                                    HStack {
                                        Text("\(item.title) × \(item.quantity)")
                                            .font(.system(size: 11))
                                            .foregroundColor(.mkartMuted)
                                            .lineLimit(1)
                                        Spacer()
                                        Text(StoreEngine.shared.formatPrice(amount: item.sellingPrice * Double(item.quantity)))
                                            .font(.system(size: 11, weight: .bold))
                                    }
                                }
                                if summary.couponDiscount > 0 {
                                    HStack {
                                        Text("Coupon (\(summary.couponCode))")
                                            .font(.system(size: 11))
                                            .foregroundColor(.mkartGreen)
                                        Spacer()
                                        Text("-\(StoreEngine.shared.formatPrice(amount: summary.couponDiscount))")
                                            .font(.system(size: 11, weight: .bold))
                                            .foregroundColor(.mkartGreen)
                                    }
                                }
                                Divider()
                                HStack {
                                    Text("Payable Amount")
                                        .font(.system(size: 14, weight: .heavy))
                                        .foregroundColor(.mkartDark)
                                    Spacer()
                                    Text(StoreEngine.shared.formatPrice(amount: summary.finalPayable))
                                        .font(.system(size: 16, weight: .heavy))
                                        .foregroundColor(.mkartRed)
                                }

                                let activeCoupons = viewModel.appConfig.coupons.filter { $0.active }
                                if !activeCoupons.isEmpty || !checkoutCoupon.isEmpty {
                                    Divider()
                                    if !activeCoupons.isEmpty {
                                        ScrollView(.horizontal, showsIndicators: false) {
                                            HStack(spacing: 6) {
                                                ForEach(activeCoupons, id: \.code) { offer in
                                                    let isSelected = summary.couponCode.caseInsensitiveCompare(offer.code) == .orderedSame
                                                    let ruleHint = StoreEngine.shared.couponRestrictionSummary(offer: offer)
                                                    Button {
                                                        checkoutCoupon = (checkoutCoupon.caseInsensitiveCompare(offer.code) == .orderedSame) ? "" : offer.code
                                                        checkoutCouponInput = checkoutCoupon
                                                        paymentLaunched = false
                                                    } label: {
                                                        VStack(alignment: .leading, spacing: 1) {
                                                            Text("\(offer.code) • \(offer.title)")
                                                                .font(.system(size: 10, weight: .bold))
                                                                .foregroundColor(isSelected ? .mkartGreen : .mkartDark)
                                                            if !ruleHint.isEmpty {
                                                                Text(ruleHint)
                                                                    .font(.system(size: 9))
                                                                    .foregroundColor(.mkartMuted)
                                                            }
                                                        }
                                                        .padding(.horizontal, 8)
                                                        .padding(.vertical, 5)
                                                        .background(isSelected ? Color.mkartGreenBg : Color.white)
                                                        .cornerRadius(8)
                                                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(isSelected ? Color.mkartGreen : Color.mkartBorder))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    HStack(spacing: 6) {
                                        TextField("Coupon code", text: $checkoutCouponInput)
                                            .textInputAutocapitalization(.characters)
                                            .padding(8)
                                            .background(Color.white)
                                            .cornerRadius(8)
                                        Button("Apply") {
                                            checkoutCoupon = checkoutCouponInput.trimmingCharacters(in: .whitespaces).uppercased()
                                            paymentLaunched = false
                                        }
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundColor(.white)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 8)
                                        .background(Color.mkartDark)
                                        .cornerRadius(8)
                                    }
                                    if !checkoutCoupon.isEmpty && !summary.couponMessage.isEmpty {
                                        Text(summary.couponMessage)
                                            .font(.system(size: 11, weight: .semibold))
                                            .foregroundColor(summary.couponDiscount > 0 ? .mkartGreen : .mkartRed)
                                    }
                                }
                            }
                            .padding(10)
                            .background(Color.mkartBg)
                            .cornerRadius(10)

                            ForEach([PaymentMethod.upiDirect, .payAtStore, .cashOnDelivery], id: \.self) { method in
                                let isCod = method == .cashOnDelivery
                                let isStoreOnly = method == .payAtStore && deliveryType == .homeDelivery
                                let isUnavailable = isCod || isStoreOnly
                                Button {
                                    if !isUnavailable {
                                        paymentMethod = method
                                    }
                                } label: {
                                    HStack {
                                        Image(systemName: (!isUnavailable && paymentMethod == method) ? "largecircle.fill.circle" : "circle")
                                            .foregroundColor(isUnavailable ? .mkartMuted : (paymentMethod == method ? .mkartRed : .mkartMuted))
                                        VStack(alignment: .leading) {
                                            Text(isCod ? "\(method.title) (Unavailable)" : (isStoreOnly ? "\(method.title) (Store Pickup Only)" : method.title))
                                                .font(.system(size: 13, weight: .bold))
                                                .foregroundColor(isUnavailable ? .mkartMuted : .mkartDark)
                                            Text(isCod ? "Cash on Delivery is unavailable right now — use UPI or Store Pickup" : (isStoreOnly ? "Switch fulfillment to Store Pickup to pay at store counter" : method.subtitle))
                                                .font(.system(size: 11))
                                                .foregroundColor(.mkartMuted)
                                        }
                                        Spacer()
                                    }
                                    .padding(10)
                                    .background(isUnavailable ? Color.mkartBg.opacity(0.6) : (paymentMethod == method ? Color.mkartRedBg : Color.mkartBg))
                                    .cornerRadius(10)
                                    .opacity(isUnavailable ? 0.65 : 1.0)
                                }
                                .disabled(isUnavailable)
                            }

                            if paymentMethod == .upiDirect {
                                let liveUpi = viewModel.appConfig.merchantUpiId.isEmpty ? StoreConfig.shared.DEFAULT_MERCHANT_UPI_ID : viewModel.appConfig.merchantUpiId
                                let liveCode = viewModel.appConfig.merchantCode.isEmpty ? StoreConfig.shared.DEFAULT_MERCHANT_CODE : viewModel.appConfig.merchantCode
                                let upiUri = StoreEngine.shared.buildUpiPayUri(
                                    upiId: liveUpi,
                                    merchantCode: liveCode,
                                    orderId: pendingOrderId,
                                    amount: summary.finalPayable
                                )
                                if !paymentLaunched {
                                    Button {
                                        upiStartedAt = Date()
                                        nowDate = Date()
                                        paymentLaunched = true
                                        if !viewModel.bridge.actions.openUpiApp(upiUri: upiUri) {
                                            viewModel.showToast("Could not launch UPI app — try Pay at Store.")
                                        }
                                    } label: {
                                        HStack {
                                            Image(systemName: "lock.fill")
                                            Text("Pay Now • \(StoreEngine.shared.formatPrice(amount: summary.finalPayable))")
                                        }
                                        .font(.system(size: 14, weight: .heavy))
                                        .foregroundColor(.white)
                                        .frame(maxWidth: .infinity)
                                        .frame(height: 48)
                                        .background(Color.flipkartBlue)
                                        .cornerRadius(12)
                                    }
                                    Text("Redirects securely to GPay, PhonePe, Paytm or Any UPI app")
                                        .font(.system(size: 11))
                                        .foregroundColor(.mkartMuted)
                                        .frame(maxWidth: .infinity, alignment: .center)
                                } else {
                                    let elapsed = max(0, Int(nowDate.timeIntervalSince(upiStartedAt ?? nowDate)))
                                    let totalRemain = max(0, 300 - elapsed)
                                    let waitRemain = max(0, 50 - elapsed)
                                    let mins = String(format: "%02d", totalRemain / 60)
                                    let secs = String(format: "%02d", totalRemain % 60)
                                    let isExpired = totalRemain == 0
                                    let isUnlocked = waitRemain == 0 && !isExpired
                                    let ringColor: Color = isExpired ? .red : (isUnlocked ? .mkartGreen : .cyan)

                                    VStack(spacing: 10) {
                                        Text(isExpired ? "SESSION EXPIRED" : (isUnlocked ? "READY TO CONFIRM" : "VERIFYING PAYMENT"))
                                            .font(.system(size: 10, weight: .heavy))
                                            .foregroundColor(ringColor)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 4)
                                            .background(ringColor.opacity(0.18))
                                            .cornerRadius(99)

                                        ZStack {
                                            Circle()
                                                .stroke(Color.white.opacity(0.15), lineWidth: 7)
                                            Circle()
                                                .trim(from: 0, to: CGFloat(Double(totalRemain) / 300.0))
                                                .stroke(ringColor, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                                                .rotationEffect(.degrees(-90))
                                            VStack(spacing: 1) {
                                                Text("\(mins):\(secs)")
                                                    .font(.system(size: 20, weight: .black))
                                                    .foregroundColor(.white)
                                                Text(isExpired ? "EXPIRED" : "REMAINING")
                                                    .font(.system(size: 8, weight: .bold))
                                                    .foregroundColor(.gray)
                                            }
                                        }
                                        .frame(width: 96, height: 96)

                                        if isExpired {
                                            Text("Payment window timed out")
                                                .font(.system(size: 14, weight: .heavy))
                                                .foregroundColor(.white)
                                            Button("Retry Pay Now • \(StoreEngine.shared.formatPrice(amount: summary.finalPayable))") {
                                                upiStartedAt = Date()
                                                nowDate = Date()
                                                _ = viewModel.bridge.actions.openUpiApp(upiUri: upiUri)
                                            }
                                            .font(.system(size: 14, weight: .heavy))
                                            .foregroundColor(.white)
                                            .frame(maxWidth: .infinity)
                                            .frame(height: 46)
                                            .background(Color.flipkartBlue)
                                            .cornerRadius(12)
                                        } else if waitRemain > 0 {
                                            Text("Verifying your payment... Please wait")
                                                .font(.system(size: 14, weight: .heavy))
                                                .foregroundColor(.white)
                                            Text("Complete payment in your UPI app and return here.")
                                                .font(.system(size: 11))
                                                .foregroundColor(.white.opacity(0.75))
                                                .multilineTextAlignment(.center)
                                            Text("Verifying payment... Wait \(waitRemain)s")
                                                .font(.system(size: 13, weight: .heavy))
                                                .foregroundColor(.white.opacity(0.85))
                                                .frame(maxWidth: .infinity)
                                                .frame(height: 46)
                                                .background(Color.white.opacity(0.14))
                                                .cornerRadius(12)
                                        } else {
                                            Text("Completed payment in your UPI app?")
                                                .font(.system(size: 14, weight: .heavy))
                                                .foregroundColor(.mkartGreen)
                                            Button("✓ Payment Done • \(StoreEngine.shared.formatPrice(amount: summary.finalPayable))") {
                                                let storeAddr = viewModel.appConfig.storeAddress.isEmpty ? StoreConfig.shared.STORE_ADDRESS : viewModel.appConfig.storeAddress
                                                let cleanPin = pincode.filter { $0.isNumber }
                                                let formattedAddr = deliveryType == .storePickup
                                                    ? "Store Pickup — \(storeAddr)"
                                                    : "\(addressLine), \(landmark.isEmpty ? "" : "Near \(landmark), ")\(area), \(city) - \(cleanPin)"
                                                let snapshots = items.map {
                                                    OrderItemSnapshot(productId: $0.productId, title: $0.title, image: $0.image, unitPrice: $0.sellingPrice, quantity: $0.quantity)
                                                }
                                                let pStatus = deliveryType == .storePickup ? "UPI Paid (Show Screenshot at Store)" : "UPI Paid (Verification Within 2 Hrs)"
                                                let order = StoreOrder(
                                                    orderId: pendingOrderId,
                                                    createdAtDisplay: "Just now",
                                                    items: snapshots,
                                                    totalAmount: summary.finalPayable,
                                                    deliveryType: deliveryType,
                                                    paymentMethod: .upiDirect,
                                                    paymentStatus: pStatus,
                                                    utrRef: "",
                                                    orderStatus: "Order Placed",
                                                    customerName: fullName,
                                                    customerPhone: phone.filter { $0.isNumber },
                                                    formattedAddress: formattedAddr,
                                                    couponCode: summary.couponCode
                                                )
                                                viewModel.placeOrder(order)
                                                placedOrder = order
                                                step = 3
                                            }
                                            .font(.system(size: 14, weight: .heavy))
                                            .foregroundColor(.white)
                                            .frame(maxWidth: .infinity)
                                            .frame(height: 48)
                                            .background(Color.mkartGreen)
                                            .cornerRadius(12)
                                        }

                                        HStack(spacing: 16) {
                                            Button("Retry UPI App") {
                                                upiStartedAt = Date()
                                                nowDate = Date()
                                                _ = viewModel.bridge.actions.openUpiApp(upiUri: upiUri)
                                            }
                                            .font(.system(size: 11, weight: .bold))
                                            .foregroundColor(.cyan)
                                            Button("Pay at Store") {
                                                deliveryType = .storePickup
                                                paymentMethod = .payAtStore
                                                paymentLaunched = false
                                                upiStartedAt = nil
                                            }
                                            .font(.system(size: 11, weight: .bold))
                                            .foregroundColor(.white.opacity(0.8))
                                        }
                                    }
                                    .padding(14)
                                    .background(Color.mkartDark)
                                    .cornerRadius(16)
                                }
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)

                        if paymentMethod != .upiDirect {
                            Button("Reserve Order — Pay at Store") {
                                let storeAddr = viewModel.appConfig.storeAddress.isEmpty ? StoreConfig.shared.STORE_ADDRESS : viewModel.appConfig.storeAddress
                                let cleanPin = pincode.filter { $0.isNumber }
                                let formattedAddr = deliveryType == .storePickup
                                    ? "Store Pickup — \(storeAddr)"
                                    : "\(addressLine), \(landmark.isEmpty ? "" : "Near \(landmark), ")\(area), \(city) - \(cleanPin)"

                                let snapshots = items.map {
                                    OrderItemSnapshot(
                                        productId: $0.productId,
                                        title: $0.title,
                                        image: $0.image,
                                        unitPrice: $0.sellingPrice,
                                        quantity: $0.quantity
                                    )
                                }
                                let pStatus = paymentMethod == .upiDirect
                                    ? (deliveryType == .storePickup ? "UPI Paid (Show Screenshot at Store)" : "UPI Paid (Verification Within 2 Hrs)")
                                    : "Pay at Store (Reserved)"
                                let order = StoreOrder(
                                    orderId: pendingOrderId,
                                    createdAtDisplay: "Just now",
                                    items: snapshots,
                                    totalAmount: summary.finalPayable,
                                    deliveryType: deliveryType,
                                    paymentMethod: paymentMethod,
                                    paymentStatus: pStatus,
                                    utrRef: "",
                                    orderStatus: "Order Placed",
                                    customerName: fullName,
                                    customerPhone: phone.filter { $0.isNumber },
                                    formattedAddress: formattedAddr,
                                    couponCode: summary.couponCode
                                )
                                viewModel.placeOrder(order)
                                placedOrder = order
                                step = 3
                            }
                            .font(.system(size: 14, weight: .heavy))
                            .foregroundColor(.white)
                            .frame(maxWidth: .infinity)
                            .frame(height: 46)
                            .background(Color.mkartGreen)
                            .cornerRadius(12)
                        }
                    } else if let order = placedOrder {
                        VStack(spacing: 12) {
                            Image(systemName: "checkmark.seal.fill")
                                .font(.system(size: 52))
                                .foregroundColor(.mkartGreen)
                            Text("Thank You for Your Purchase!")
                                .font(.system(size: 20, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            Text("Your Order ID is \(order.orderId)")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundColor(.flipkartBlue)
                            Text(order.deliveryType == .storePickup
                                ? (order.paymentMethod == .upiDirect
                                    ? "We are verifying your payment (takes up to 2 hours max). Once verified we will process your order, or show your UPI screenshot at our Old Gajuwaka store counter."
                                    : "Your order is reserved — pay at our Old Gajuwaka store counter & collect your order.")
                                : "We are verifying your payment. It takes up to 2 hours max — once verified, we will process and dispatch your order.")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.mkartDark)
                                .multilineTextAlignment(.center)
                                .padding(10)
                                .background(Color.mkartBg)
                                .cornerRadius(10)
                            Text("Total Payable: \(StoreEngine.shared.formatPrice(amount: order.totalAmount))")
                                .font(.system(size: 15, weight: .heavy))

                            Button("Send Order on WhatsApp") {
                                let rawWa = viewModel.appConfig.whatsappNumber.isEmpty ? StoreConfig.shared.WHATSAPP_NUMBER : viewModel.appConfig.whatsappNumber
                                let wa = rawWa.filter { $0.isNumber }
                                let msg = StoreEngine.shared.formatWhatsAppOrderMessage(order: order)
                                let encoded = StoreEngine.shared.urlEncode(value: msg)
                                viewModel.bridge.actions.openUrl(url: "https://wa.me/\(wa)?text=\(encoded)")
                            }
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.white)
                            .frame(maxWidth: .infinity)
                            .frame(height: 44)
                            .background(Color.mkartGreen)
                            .cornerRadius(12)

                            Button("View in My Orders") {
                                viewModel.finishCheckoutToOrders()
                            }
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.mkartDark)
                            .frame(maxWidth: .infinity)
                            .frame(height: 44)
                            .background(Color.white)
                            .cornerRadius(12)
                            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.mkartBorder))
                        }
                        .padding(20)
                        .background(Color.white)
                        .cornerRadius(16)
                    }
                }
                .padding(14)
            }
            .background(Color.mkartBg)
        }
        .onReceive(upiTicker) { _ in
            if step == 2 && paymentLaunched && paymentMethod == .upiDirect {
                nowDate = Date()
            }
        }
        .onAppear {
            if viewModel.checkoutWasFromCart && checkoutCoupon.isEmpty {
                checkoutCoupon = viewModel.appliedCouponCode
                checkoutCouponInput = viewModel.appliedCouponCode
            }
            if let first = viewModel.savedAddresses.first {
                fullName = first.fullName
                phone = first.phone
                addressLine = first.addressLine
                landmark = first.landmark
                area = first.area
                city = first.city
                pincode = first.pincode
            }
        }
    }

    private func stepBadge(_ num: Int, _ label: String) -> some View {
        HStack(spacing: 4) {
            Text("\(num)")
                .font(.system(size: 11, weight: .heavy))
                .foregroundColor(.white)
                .frame(width: 22, height: 22)
                .background(step >= num ? Color.mkartRed : Color.mkartBorder)
                .clipShape(Circle())
            Text(label)
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(step >= num ? .mkartDark : .mkartMuted)
        }
    }
}
