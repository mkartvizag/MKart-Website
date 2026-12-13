import SwiftUI
import MKartShared

struct ProductDetailView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    let product: StoreProduct

    @State private var selectedPage = 0
    @State private var showZoomLightbox = false
    @State private var pincodeInput = ""
    @State private var checkedPincode = ""

    private var gallery: [String] {
        product.images.isEmpty ? [product.image] : product.images
    }

    private var relatedProducts: [StoreProduct] {
        viewModel.products
            .filter { $0.id != product.id && $0.category.caseInsensitiveCompare(product.category) == .orderedSame }
            .prefix(8)
            .map { $0 }
    }

    private var pincodeResult: PincodeEstimate {
        StoreEngine.shared.checkPincode(
            pincode: checkedPincode.isEmpty ? viewModel.selectedPincode : checkedPincode,
            isAvailable: product.isAvailable
        )
    }

    var body: some View {
        VStack(spacing: 0) {
            // Top Nav Bar
            HStack {
                Button {
                    viewModel.activeDetailProduct = nil
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundColor(.mkartDark)
                        .padding(8)
                }
                Text(product.brand)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(.mkartDark)
                Spacer()
                Button {
                    viewModel.shareProduct(product)
                } label: {
                    Image(systemName: "square.and.arrow.up")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(.mkartDark)
                        .padding(8)
                }
                Button {
                    viewModel.toggleWishlist(product)
                } label: {
                    let wished = viewModel.wishlistIds.contains(product.id)
                    Image(systemName: wished ? "heart.fill" : "heart")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundColor(wished ? .myntraPink : .mkartDark)
                        .padding(8)
                }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 6)
            .background(Color.white)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    // Edge-to-edge Image Pager + Thumbnails
                    VStack(spacing: 8) {
                        ZStack(alignment: .bottomTrailing) {
                            TabView(selection: $selectedPage) {
                                ForEach(Array(gallery.enumerated()), id: \.offset) { idx, img in
                                    RemoteProductImage(rawUrl: img, contentMode: .fit)
                                        .padding(18)
                                        .tag(idx)
                                        .onTapGesture { showZoomLightbox = true }
                                }
                            }
                            .frame(height: 300)
                            .tabViewStyle(.page(indexDisplayMode: .never))
                            .background(Color.white)

                            HStack(spacing: 4) {
                                Image(systemName: "magnifyingglass.circle.fill")
                                Text("Tap to Zoom • \(selectedPage + 1)/\(gallery.count)")
                                    .font(.system(size: 11, weight: .semibold))
                            }
                            .foregroundColor(.white)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(Color.mkartDark.opacity(0.75))
                            .cornerRadius(20)
                            .padding(12)
                            .onTapGesture { showZoomLightbox = true }
                        }

                        if gallery.count > 1 {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(Array(gallery.enumerated()), id: \.offset) { idx, img in
                                        RemoteProductImage(rawUrl: img, contentMode: .fit)
                                            .frame(width: 54, height: 54)
                                            .padding(4)
                                            .background(Color.white)
                                            .cornerRadius(8)
                                            .overlay(
                                                RoundedRectangle(cornerRadius: 8)
                                                    .stroke(selectedPage == idx ? Color.mkartRed : Color.mkartBorder, lineWidth: selectedPage == idx ? 2 : 1)
                                            )
                                            .onTapGesture { selectedPage = idx }
                                    }
                                }
                                .padding(.horizontal, 14)
                            }
                        }
                    }

                    // Price & Rating Block
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Text(product.brand.uppercased())
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundColor(.flipkartBlue)
                            if !product.badge.isEmpty {
                                Text(product.badge)
                                    .font(.system(size: 10, weight: .heavy))
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(Color.mkartDark)
                                    .cornerRadius(4)
                            }
                        }

                        Text(product.title)
                            .font(.system(size: 19, weight: .heavy))
                            .foregroundColor(.mkartDark)

                        HStack(spacing: 8) {
                            HStack(spacing: 3) {
                                Text(String(format: "%.1f", product.rating))
                                    .font(.system(size: 12, weight: .heavy))
                                Image(systemName: "star.fill")
                                    .font(.system(size: 10))
                            }
                            .foregroundColor(.white)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(Color.mkartGreen)
                            .cornerRadius(6)

                            Text("\(product.ratingCount) verified ratings")
                                .font(.system(size: 12))
                                .foregroundColor(.mkartMuted)
                        }

                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(StoreEngine.shared.formatPrice(amount: product.sellingPrice))
                                .font(.system(size: 24, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            if product.mrp > product.sellingPrice {
                                Text(StoreEngine.shared.formatPrice(amount: product.mrp))
                                    .font(.system(size: 14))
                                    .strikethrough()
                                    .foregroundColor(.mkartMuted)
                            }
                            if product.discountPercent > 0 {
                                Text("\(product.discountPercent)% OFF")
                                    .font(.system(size: 13, weight: .heavy))
                                    .foregroundColor(.mkartRed)
                            }
                        }

                        Text("Coupons: MKART50 (₹50 OFF ₹599+) • UPI30 (₹30 OFF ₹349+)")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundColor(.mkartGreen)
                            .padding(8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.mkartGreenBg)
                            .cornerRadius(8)
                    }
                    .padding(14)
                    .background(Color.white)
                    .cornerRadius(14)
                    .padding(.horizontal, 12)

                    // Pincode Check Card
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Check Delivery & Pickup")
                            .font(.system(size: 14, weight: .heavy))
                            .foregroundColor(.mkartDark)

                        HStack(spacing: 8) {
                            TextField("Enter 6-digit PIN", text: $pincodeInput)
                                .keyboardType(.numberPad)
                                .padding(10)
                                .background(Color.mkartBg)
                                .cornerRadius(8)

                            Button("Check") {
                                let clean = pincodeInput.filter { $0.isNumber }
                                checkedPincode = clean
                                if clean.count == 6 {
                                    viewModel.updatePincode(clean)
                                }
                            }
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(.white)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)
                            .background(Color.flipkartBlue)
                            .cornerRadius(8)
                        }

                        Text(pincodeResult.headline)
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(pincodeResult.isValid ? .mkartGreen : .mkartRed)
                        Text(pincodeResult.details)
                            .font(.system(size: 11))
                            .foregroundColor(.mkartMuted)
                    }
                    .padding(14)
                    .background(Color.white)
                    .cornerRadius(14)
                    .padding(.horizontal, 12)

                    // Highlights & Description
                    if !product.highlights.isEmpty || !product.description_.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            if !product.highlights.isEmpty {
                                Text("Key Highlights")
                                    .font(.system(size: 14, weight: .heavy))
                                    .foregroundColor(.mkartDark)
                                ForEach(product.highlights, id: \.self) { h in
                                    HStack(alignment: .top, spacing: 6) {
                                        Text("•")
                                            .fontWeight(.bold)
                                            .foregroundColor(.mkartRed)
                                        Text(h)
                                            .font(.system(size: 12))
                                            .foregroundColor(.mkartDark)
                                    }
                                }
                            }
                            if !product.description_.isEmpty {
                                Text(product.description_)
                                    .font(.system(size: 12))
                                    .foregroundColor(.mkartMuted)
                                    .padding(.top, 4)
                            }
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.white)
                        .cornerRadius(14)
                        .padding(.horizontal, 12)
                    }

                    // Specs & Policy Table
                    if !product.specs.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Specifications & Store Policy")
                                .font(.system(size: 14, weight: .heavy))
                                .foregroundColor(.mkartDark)

                            ForEach(Array(product.specs.keys.sorted()), id: \.self) { key in
                                HStack {
                                    Text(key)
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundColor(.mkartMuted)
                                        .frame(width: 120, alignment: .leading)
                                    Text(product.specs[key] ?? "")
                                        .font(.system(size: 12, weight: .medium))
                                        .foregroundColor(.mkartDark)
                                    Spacer()
                                }
                                Divider()
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)
                        .padding(.horizontal, 12)
                    }

                    // Similar Products Rail
                    if !relatedProducts.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Similar Accessories")
                                .font(.system(size: 15, weight: .heavy))
                                .foregroundColor(.mkartDark)
                                .padding(.horizontal, 14)

                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 10) {
                                    ForEach(relatedProducts, id: \.id) { rel in
                                        HorizontalProductRailCard(
                                            product: rel,
                                            inCartQty: viewModel.cartQuantities[rel.id] ?? 0,
                                            onOpenDetail: { viewModel.openProductDetail(rel) },
                                            onAddToCart: { viewModel.addToCart(rel) }
                                        )
                                    }
                                }
                                .padding(.horizontal, 12)
                            }
                        }
                    }
                }
                .padding(.vertical, 10)
            }
            .background(Color.mkartBg)

            // Sticky Add to Bag / Buy Now Bar
            let inBagQty = viewModel.cartQuantities[product.id] ?? 0
            HStack(spacing: 10) {
                Button {
                    if inBagQty > 0 {
                        viewModel.selectTab(.cart)
                    } else {
                        viewModel.addToCart(product)
                    }
                } label: {
                    Text(inBagQty > 0 ? "Go to Bag (\(inBagQty))" : "Add to Bag")
                        .font(.system(size: 14, weight: .heavy))
                        .foregroundColor(.mkartDark)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .background(Color.white)
                        .cornerRadius(12)
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.mkartDark, lineWidth: 1.3))
                }
                .disabled(!product.isAvailable && inBagQty == 0)

                Button {
                    viewModel.startSingleBuyNow(product)
                } label: {
                    Text(product.isAvailable ? "Buy Now" : "Out of Stock")
                        .font(.system(size: 14, weight: .heavy))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .background(product.isAvailable ? Color.mkartRed : Color.mkartMuted)
                        .cornerRadius(12)
                }
                .disabled(!product.isAvailable && inBagQty == 0)
            }
            .padding(12)
            .background(Color.white)
            .overlay(Rectangle().frame(height: 0.5).foregroundColor(.mkartBorder), alignment: .top)
        }
        .onAppear {
            pincodeInput = viewModel.selectedPincode
            checkedPincode = viewModel.selectedPincode
        }
        .fullScreenCover(isPresented: $showZoomLightbox) {
            ZoomImageLightbox(imageUrl: gallery[min(selectedPage, gallery.count - 1)])
        }
    }
}

private struct ZoomImageLightbox: View {
    let imageUrl: String
    @Environment(\.dismiss) private var dismiss
    @State private var scale: CGFloat = 1.0

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            RemoteProductImage(rawUrl: imageUrl, contentMode: .fit)
                .scaleEffect(scale)
                .gesture(
                    MagnificationGesture()
                        .onChanged { value in scale = min(max(value, 1.0), 4.0) }
                        .onEnded { _ in if scale < 1.05 { scale = 1.0 } }
                )
                .onTapGesture(count: 2) {
                    withAnimation { scale = scale > 1.2 ? 1.0 : 2.2 }
                }

            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark.circle.fill")
                    .font(.system(size: 28))
                    .foregroundColor(.white)
                    .padding(20)
            }
        }
    }
}
