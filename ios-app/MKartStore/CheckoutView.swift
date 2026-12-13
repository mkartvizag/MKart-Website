import SwiftUI
import MKartShared

struct CheckoutView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    let items: [CartItem]

    @State private var step = 1
    @State private var deliveryType: DeliveryType = .homeDelivery
    @State private var paymentMethod: PaymentMethod = .upiDirect
    @State private var upiPaymentCompleted = false
    @State private var fullName = ""
    @State private var phone = ""
    @State private var addressLine = ""
    @State private var landmark = ""
    @State private var area = ""
    @State private var city = "Visakhapatnam"
    @State private var pincode = StoreConfig.shared.DEFAULT_PINCODE
    @State private var saveAddressToggle = true
    @State private var utrRef = ""
    @State private var placedOrder: StoreOrder? = nil

    private var summary: CartSummary {
        let coupon = viewModel.checkoutWasFromCart ? viewModel.appliedCouponCode : ""
        return StoreEngine.shared.calculateCartSummary(
            items: items,
            couponCode: coupon,
            availableCoupons: viewModel.appConfig.coupons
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
                                    if option == .storePickup && paymentMethod == .cashOnDelivery {
                                        paymentMethod = .payAtStore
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
                            let cleanPhone = phone.filter { $0.isNumber }
                            let cleanPin = pincode.filter { $0.isNumber }
                            if fullName.trimmingCharacters(in: .whitespaces).isEmpty {
                                viewModel.showToast("Enter your full name.")
                                return
                            }
                            if cleanPhone.count != 10 {
                                viewModel.showToast("Enter a valid 10-digit mobile number.")
                                return
                            }
                            if deliveryType == .homeDelivery &&
                                (addressLine.isEmpty || area.isEmpty || cleanPin.count != 6) {
                                viewModel.showToast("Complete street address, area & 6-digit PIN code.")
                                return
                            }
                            if deliveryType == .homeDelivery && saveAddressToggle {
                                viewModel.saveAddress(
                                    SavedAddress(
                                        id: "addr_\(StoreEngine.shared.generateOrderId(nowMillis: Int64(Date().timeIntervalSince1970 * 1000)))",
                                        label: "Home",
                                        fullName: fullName,
                                        phone: cleanPhone,
                                        addressLine: addressLine,
                                        landmark: landmark,
                                        area: area,
                                        city: city,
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
                            Text("Payable Amount: \(StoreEngine.shared.formatPrice(amount: summary.finalPayable))")
                                .font(.system(size: 16, weight: .heavy))
                                .foregroundColor(.mkartDark)

                            ForEach([PaymentMethod.upiDirect, .payAtStore, .cashOnDelivery], id: \.self) { method in
                                let isUnavailable = method == .cashOnDelivery
                                Button {
                                    if !isUnavailable {
                                        paymentMethod = method
                                    }
                                } label: {
                                    HStack {
                                        Image(systemName: (!isUnavailable && paymentMethod == method) ? "largecircle.fill.circle" : "circle")
                                            .foregroundColor(isUnavailable ? .mkartMuted : (paymentMethod == method ? .mkartRed : .mkartMuted))
                                        VStack(alignment: .leading) {
                                            Text(isUnavailable ? "\(method.title) (Unavailable)" : method.title)
                                                .font(.system(size: 13, weight: .bold))
                                                .foregroundColor(isUnavailable ? .mkartMuted : .mkartDark)
                                            Text(isUnavailable ? "Cash on Delivery is unavailable right now — use UPI or Pay at Store" : method.subtitle)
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
                                let upiId = viewModel.appConfig.merchantUpiId
                                if upiId.isEmpty {
                                    Text("Direct UPI app launch is disabled until merchant VPA is configured. Confirm order & pay via WhatsApp QR or Pay at Store.")
                                        .font(.system(size: 12))
                                        .foregroundColor(.mkartMuted)
                                } else {
                                    Text("HDFC Vyapar UPI: \(upiId)")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundColor(.mkartDark)
                                    if !upiPaymentCompleted && utrRef.isEmpty {
                                        Button("I Have Completed Payment → Enter UTR") {
                                            upiPaymentCompleted = true
                                        }
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundColor(.white)
                                        .frame(maxWidth: .infinity)
                                        .frame(height: 36)
                                        .background(Color.mkartGreen)
                                        .cornerRadius(8)
                                    } else {
                                        TextField("12-digit UPI UTR / Transaction Ref", text: $utrRef)
                                            .textFieldStyle(.roundedBorder)
                                    }
                                }
                                Button("Payment failed? Switch to Pay at Store (Pickup)") {
                                    deliveryType = .storePickup
                                    paymentMethod = .payAtStore
                                    upiPaymentCompleted = false
                                    utrRef = ""
                                }
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.mkartRed)
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)

                        Button("Confirm Order") {
                            let orderId = StoreEngine.shared.generateOrderId(nowMillis: Int64(Date().timeIntervalSince1970 * 1000))
                            let liveUpi = viewModel.appConfig.merchantUpiId
                            let liveCode = viewModel.appConfig.merchantCode
                            if paymentMethod == .upiDirect && !liveUpi.isEmpty {
                                let uri = StoreEngine.shared.buildUpiPayUri(
                                    upiId: liveUpi,
                                    merchantCode: liveCode,
                                    orderId: orderId,
                                    amount: summary.finalPayable
                                )
                                _ = viewModel.bridge.actions.openUpiApp(upiUri: uri)
                            }
                            let storeAddr = viewModel.appConfig.storeAddress.isEmpty ? StoreConfig.shared.STORE_ADDRESS : viewModel.appConfig.storeAddress
                            let formattedAddr = deliveryType == .storePickup
                                ? "Store Pickup — \(storeAddr)"
                                : "\(addressLine), \(landmark.isEmpty ? "" : "Near \(landmark), ")\(area), \(city) - \(pincode)"

                            let snapshots = items.map {
                                OrderItemSnapshot(
                                    productId: $0.productId,
                                    title: $0.title,
                                    image: $0.image,
                                    unitPrice: $0.sellingPrice,
                                    quantity: $0.quantity
                                )
                            }
                            let order = StoreOrder(
                                orderId: orderId,
                                createdAtDisplay: "Just now",
                                items: snapshots,
                                totalAmount: summary.finalPayable,
                                deliveryType: deliveryType,
                                paymentMethod: paymentMethod,
                                paymentStatus: paymentMethod == .upiDirect ? "UPI Pending Verification" : "Pending",
                                utrRef: utrRef,
                                orderStatus: "Placed",
                                customerName: fullName,
                                customerPhone: phone.filter { $0.isNumber },
                                formattedAddress: formattedAddr
                            )
                            viewModel.placeOrder(order)
                            placedOrder = order
                            step = 3
                        }
                        .font(.system(size: 14, weight: .heavy))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .background(Color.mkartRed)
                        .cornerRadius(12)
                    } else if let order = placedOrder {
                        VStack(spacing: 12) {
                            Image(systemName: "checkmark.seal.fill")
                                .font(.system(size: 52))
                                .foregroundColor(.mkartGreen)
                            Text("Order Confirmed!")
                                .font(.system(size: 20, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            Text("Order ID: \(order.orderId)")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundColor(.flipkartBlue)
                            if !order.utrRef.isEmpty {
                                Text("UTR / Ref: \(order.utrRef)")
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(.mkartGreen)
                            }
                            Text("Total Payable: \(StoreEngine.shared.formatPrice(amount: order.totalAmount))")
                                .font(.system(size: 15, weight: .heavy))

                            Button("Send Order on WhatsApp") {
                                let wa = viewModel.appConfig.whatsappNumber.isEmpty ? StoreConfig.shared.WHATSAPP_NUMBER : viewModel.appConfig.whatsappNumber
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
        .onAppear {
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
