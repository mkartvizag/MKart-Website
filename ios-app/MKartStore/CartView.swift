import SwiftUI
import MKartShared

struct CartView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @State private var couponInput = ""

    private var activeCoupons: [CouponOffer] {
        viewModel.appConfig.coupons.filter { $0.active }
    }

    private var summary: CartSummary {
        StoreEngine.shared.calculateCartSummary(
            items: viewModel.cartItems,
            couponCode: viewModel.appliedCouponCode,
            availableCoupons: viewModel.appConfig.coupons
        )
    }

    private var upsellProducts: [StoreProduct] {
        let inBag = Set(viewModel.cartItems.map { $0.productId })
        return viewModel.products
            .filter { $0.isAvailable && !inBag.contains($0.id) && $0.sellingPrice <= 499 }
            .prefix(8)
            .map { $0 }
    }

    var body: some View {
        if viewModel.cartItems.isEmpty {
            VStack(spacing: 12) {
                Image(systemName: "bag")
                    .font(.system(size: 48))
                    .foregroundColor(.mkartMuted)
                Text("Your MKart Bag is Empty")
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundColor(.mkartDark)
                Text("Explore trending MagSafe cases, 65W chargers & smart gadgets.")
                    .font(.system(size: 13))
                    .foregroundColor(.mkartMuted)
                    .multilineTextAlignment(.center)
                Button("Browse Accessories") {
                    viewModel.selectTab(.home)
                }
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(.white)
                .padding(.horizontal, 22)
                .padding(.vertical, 12)
                .background(Color.mkartRed)
                .cornerRadius(12)
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.mkartBg)
        } else {
            VStack(spacing: 0) {
                ScrollView {
                    VStack(spacing: 12) {
                        // Milestone Banner
                        let bestCoupon = activeCoupons
                            .filter { $0.minOrderAmount > 0 }
                            .min { $0.minOrderAmount < $1.minOrderAmount }
                        let threshold = bestCoupon?.minOrderAmount ?? 599.0
                        let progress = min(1.0, summary.totalSelling / threshold)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(
                                bestCoupon == nil
                                ? "FREE Delivery & 15-Min Store Pickup Unlocked!"
                                : (summary.totalSelling >= threshold
                                    ? "Coupon \(bestCoupon!.code) (\(bestCoupon!.title)) unlocked!"
                                    : "Add \(StoreEngine.shared.formatPrice(amount: threshold - summary.totalSelling)) more to unlock \(bestCoupon!.title) (\(bestCoupon!.code))")
                            )
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(.mkartDark)
                            ProgressView(value: progress)
                                .tint(.mkartGreen)
                        }
                        .padding(12)
                        .background(Color.mkartGreenBg)
                        .cornerRadius(12)

                        // Cart Items
                        ForEach(viewModel.cartItems, id: \.productId) { item in
                            HStack(spacing: 10) {
                                RemoteProductImage(rawUrl: item.image)
                                    .frame(width: 72, height: 72)
                                    .padding(6)
                                    .background(Color.mkartBg)
                                    .cornerRadius(10)

                                VStack(alignment: .leading, spacing: 4) {
                                    Text(item.title)
                                        .font(.system(size: 13, weight: .bold))
                                        .foregroundColor(.mkartDark)
                                        .lineLimit(2)

                                    HStack(spacing: 6) {
                                        Text(StoreEngine.shared.formatPrice(amount: item.sellingPrice * Double(item.quantity)))
                                            .font(.system(size: 15, weight: .heavy))
                                            .foregroundColor(.mkartDark)
                                        if item.mrp > item.sellingPrice {
                                            Text(StoreEngine.shared.formatPrice(amount: item.mrp * Double(item.quantity)))
                                                .font(.system(size: 11))
                                                .strikethrough()
                                                .foregroundColor(.mkartMuted)
                                        }
                                    }

                                    HStack {
                                        HStack(spacing: 10) {
                                            Button {
                                                viewModel.updateCartItemQuantity(productId: item.productId, newQty: item.quantity - 1)
                                            } label: {
                                                Image(systemName: "minus")
                                                    .font(.system(size: 11, weight: .bold))
                                                    .frame(width: 26, height: 26)
                                                    .background(Color.mkartBg)
                                                    .cornerRadius(6)
                                            }
                                            Text("\(item.quantity)")
                                                .font(.system(size: 13, weight: .heavy))
                                            Button {
                                                viewModel.updateCartItemQuantity(productId: item.productId, newQty: item.quantity + 1)
                                            } label: {
                                                Image(systemName: "plus")
                                                    .font(.system(size: 11, weight: .bold))
                                                    .frame(width: 26, height: 26)
                                                    .background(Color.mkartBg)
                                                    .cornerRadius(6)
                                            }
                                        }
                                        .foregroundColor(.mkartDark)

                                        Spacer()

                                        Button("Move to Wishlist") {
                                            viewModel.moveCartItemToWishlist(item)
                                        }
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundColor(.flipkartBlue)
                                    }
                                }
                            }
                            .padding(12)
                            .background(Color.white)
                            .cornerRadius(14)
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
                        }

                        // Coupon Box
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Apply Coupon")
                                .font(.system(size: 14, weight: .heavy))
                                .foregroundColor(.mkartDark)

                            HStack(spacing: 8) {
                                TextField("Enter coupon (MKART50 / UPI30)", text: $couponInput)
                                    .textInputAutocapitalization(.characters)
                                    .padding(10)
                                    .background(Color.mkartBg)
                                    .cornerRadius(8)

                                Button("Apply") {
                                    viewModel.applyCoupon(couponInput)
                                }
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(.white)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(Color.mkartDark)
                                .cornerRadius(8)
                            }

                            if !summary.couponCode.isEmpty {
                                HStack {
                                    Text("\(summary.couponCode) applied (-₹\(Int(summary.couponDiscount)))")
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundColor(.mkartGreen)
                                    Spacer()
                                    Button("Remove") {
                                        viewModel.removeCoupon()
                                    }
                                    .font(.system(size: 11, weight: .bold))
                                    .foregroundColor(.mkartRed)
                                }
                            }

                            if !activeCoupons.isEmpty {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 8) {
                                        ForEach(activeCoupons, id: \.code) { offer in
                                        Button {
                                            couponInput = offer.code
                                            viewModel.applyCoupon(offer.code)
                                        } label: {
                                            VStack(alignment: .leading, spacing: 2) {
                                                let ruleHint = StoreEngine.shared.couponRestrictionSummary(offer: offer)
                                                Text(offer.code)
                                                    .font(.system(size: 11, weight: .heavy))
                                                    .foregroundColor(.mkartRed)
                                                Text(offer.title)
                                                    .font(.system(size: 10, weight: .semibold))
                                                    .foregroundColor(.mkartDark)
                                                if !ruleHint.isEmpty {
                                                    Text(ruleHint)
                                                        .font(.system(size: 9, weight: .medium))
                                                        .foregroundColor(.mkartMuted)
                                                }
                                            }
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 6)
                                            .background(Color.mkartRedBg)
                                            .cornerRadius(8)
                                        }
                                        }
                                    }
                                }
                            }
                        }
                        .padding(12)
                        .background(Color.white)
                        .cornerRadius(14)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))

                        // Last-Minute Add-ons
                        if !upsellProducts.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Last-Minute Add-ons")
                                    .font(.system(size: 14, weight: .heavy))
                                    .foregroundColor(.mkartDark)
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 10) {
                                        ForEach(upsellProducts, id: \.id) { up in
                                            HorizontalProductRailCard(
                                                product: up,
                                                inCartQty: viewModel.cartQuantities[up.id] ?? 0,
                                                onOpenDetail: { viewModel.openProductDetail(up) },
                                                onAddToCart: { viewModel.addToCart(up) }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Price Details Breakdown
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Price Details (\(summary.totalItems) items)")
                                .font(.system(size: 14, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            priceRow("Total MRP", StoreEngine.shared.formatPrice(amount: summary.totalMrp), .mkartDark)
                            priceRow("MKart Discount", "-\(StoreEngine.shared.formatPrice(amount: summary.totalDiscount))", .mkartGreen)
                            if summary.couponDiscount > 0 {
                                priceRow("Coupon (\(summary.couponCode))", "-\(StoreEngine.shared.formatPrice(amount: summary.couponDiscount))", .mkartGreen)
                            }
                            priceRow("Delivery / Store Pickup", "FREE", .mkartGreen)
                            Divider()
                            priceRow("Total Payable", StoreEngine.shared.formatPrice(amount: summary.finalPayable), .mkartDark, bold: true)
                        }
                        .padding(12)
                        .background(Color.white)
                        .cornerRadius(14)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
                    }
                    .padding(12)
                }
                .background(Color.mkartBg)

                HStack {
                    VStack(alignment: .leading) {
                        Text(StoreEngine.shared.formatPrice(amount: summary.finalPayable))
                            .font(.system(size: 18, weight: .heavy))
                            .foregroundColor(.mkartDark)
                        Text("You save \(StoreEngine.shared.formatPrice(amount: summary.totalSavings))")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundColor(.mkartGreen)
                    }
                    Spacer()
                    Button("Proceed to Checkout") {
                        viewModel.startCartCheckout()
                    }
                    .font(.system(size: 14, weight: .heavy))
                    .foregroundColor(.white)
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(Color.mkartRed)
                    .cornerRadius(12)
                }
                .padding(12)
                .background(Color.white)
                .overlay(Rectangle().frame(height: 0.5).foregroundColor(.mkartBorder), alignment: .top)
            }
        }
    }

    private func priceRow(_ label: String, _ value: String, _ color: Color, bold: Bool = false) -> some View {
        HStack {
            Text(label)
                .font(.system(size: bold ? 14 : 12, weight: bold ? .heavy : .medium))
                .foregroundColor(.mkartDark)
            Spacer()
            Text(value)
                .font(.system(size: bold ? 16 : 12, weight: bold ? .heavy : .bold))
                .foregroundColor(color)
        }
    }
}
