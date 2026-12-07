import SwiftUI
import MKartShared

extension Color {
    static let mkartRed = Color(red: 230/255, green: 0/255, blue: 0/255)
    static let mkartRedDark = Color(red: 185/255, green: 28/255, blue: 28/255)
    static let mkartRedBg = Color(red: 1.0, green: 241/255, blue: 242/255)
    static let mkartDark = Color(red: 15/255, green: 23/255, blue: 42/255)
    static let mkartLogoBg = Color(red: 17/255, green: 17/255, blue: 17/255)
    static let mkartBg = Color(red: 245/255, green: 247/255, blue: 250/255)
    static let mkartBorder = Color(red: 226/255, green: 232/255, blue: 240/255)
    static let mkartMuted = Color(red: 100/255, green: 116/255, blue: 139/255)
    static let mkartGreen = Color(red: 22/255, green: 163/255, blue: 74/255)
    static let mkartGreenBg = Color(red: 240/255, green: 253/255, blue: 244/255)
    static let flipkartBlue = Color(red: 40/255, green: 116/255, blue: 240/255)
    static let myntraPink = Color(red: 1.0, green: 63/255, blue: 108/255)
    static let amazonAmber = Color(red: 245/255, green: 158/255, blue: 11/255)
    static let dealYellowBg = Color(red: 1.0, green: 251/255, blue: 235/255)
    static let blueTintBg = Color(red: 239/255, green: 246/255, blue: 1.0)
}

struct RemoteProductImage: View {
    let rawUrl: String
    var contentMode: ContentMode = .fit

    var body: some View {
        let resolved = StoreEngine.shared.resolveImageUrl(rawUrl: rawUrl)
        AsyncImage(url: URL(string: resolved)) { phase in
            switch phase {
            case .success(let image):
                image
                    .resizable()
                    .aspectRatio(contentMode: contentMode)
            case .failure:
                Image(systemName: "photo")
                    .foregroundColor(.mkartMuted)
            case .empty:
                ProgressView()
                    .scaleEffect(0.75)
            @unknown default:
                EmptyView()
            }
        }
    }
}

struct StoreProductGridCard: View {
    let product: StoreProduct
    let isWishlisted: Bool
    let inCartQty: Int
    let onOpenDetail: () -> Void
    let onToggleWishlist: () -> Void
    let onAddToCart: () -> Void
    let onDecrementCart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack(alignment: .topLeading) {
                RemoteProductImage(rawUrl: product.image, contentMode: .fit)
                    .frame(height: 132)
                    .frame(maxWidth: .infinity)
                    .padding(10)
                    .background(Color.mkartBg)
                    .cornerRadius(10)

                HStack {
                    if product.discountPercent > 0 {
                        Text("\(product.discountPercent)% OFF")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundColor(.white)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 3)
                            .background(Color.mkartRed)
                            .cornerRadius(6)
                    }
                    Spacer()
                    Button(action: onToggleWishlist) {
                        Image(systemName: isWishlisted ? "heart.fill" : "heart")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundColor(isWishlisted ? .myntraPink : .mkartMuted)
                            .padding(6)
                            .background(Color.white.opacity(0.92))
                            .clipShape(Circle())
                    }
                }
                .padding(6)

                if !product.isAvailable {
                    VStack {
                        Spacer()
                        Text("OUT OF STOCK")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundColor(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Color.mkartDark.opacity(0.85))
                            .cornerRadius(6)
                            .padding(.bottom, 8)
                    }
                    .frame(maxWidth: .infinity)
                } else if !product.badge.isEmpty {
                    VStack {
                        Spacer()
                        HStack {
                            Text(product.badge)
                                .font(.system(size: 9, weight: .heavy))
                                .foregroundColor(.white)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.mkartDark)
                                .cornerRadius(4)
                            Spacer()
                        }
                        .padding(6)
                    }
                }
            }

            Text(product.brand.uppercased())
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(.mkartMuted)
                .lineLimit(1)

            Text(product.title)
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(.mkartDark)
                .lineLimit(2)
                .frame(height: 34, alignment: .topLeading)

            HStack(spacing: 4) {
                HStack(spacing: 2) {
                    Text(String(format: "%.1f", product.rating))
                        .font(.system(size: 10, weight: .heavy))
                    Image(systemName: "star.fill")
                        .font(.system(size: 8))
                }
                .foregroundColor(.white)
                .padding(.horizontal, 5)
                .padding(.vertical, 2)
                .background(Color.mkartGreen)
                .cornerRadius(4)

                Text("(\(product.ratingCount))")
                    .font(.system(size: 10))
                    .foregroundColor(.mkartMuted)
            }

            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(StoreEngine.shared.formatPrice(amount: product.sellingPrice))
                    .font(.system(size: 15, weight: .heavy))
                    .foregroundColor(.mkartDark)
                if product.mrp > product.sellingPrice {
                    Text(StoreEngine.shared.formatPrice(amount: product.mrp))
                        .font(.system(size: 11))
                        .strikethrough()
                        .foregroundColor(.mkartMuted)
                }
            }

            if !product.isAvailable {
                Text("Unavailable")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(.mkartMuted)
                    .frame(maxWidth: .infinity)
                    .frame(height: 32)
                    .background(Color.mkartBg)
                    .cornerRadius(8)
            } else if inCartQty > 0 {
                HStack {
                    Button(action: onDecrementCart) {
                        Image(systemName: "minus")
                            .font(.system(size: 12, weight: .bold))
                            .frame(width: 30, height: 30)
                    }
                    Spacer()
                    Text("\(inCartQty) in Bag")
                        .font(.system(size: 12, weight: .heavy))
                    Spacer()
                    Button(action: onAddToCart) {
                        Image(systemName: "plus")
                            .font(.system(size: 12, weight: .bold))
                            .frame(width: 30, height: 30)
                    }
                }
                .foregroundColor(.white)
                .background(Color.mkartDark)
                .cornerRadius(8)
            } else {
                Button(action: onAddToCart) {
                    Text("ADD TO BAG")
                        .font(.system(size: 11, weight: .heavy))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 32)
                        .background(Color.mkartRed)
                        .cornerRadius(8)
                }
            }
        }
        .padding(8)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.mkartBorder, lineWidth: 1)
        )
        .contentShape(Rectangle())
        .onTapGesture(perform: onOpenDetail)
    }
}

struct HorizontalProductRailCard: View {
    let product: StoreProduct
    let inCartQty: Int
    let onOpenDetail: () -> Void
    let onAddToCart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            ZStack(alignment: .topLeading) {
                RemoteProductImage(rawUrl: product.image, contentMode: .fit)
                    .frame(height: 100)
                    .frame(maxWidth: .infinity)
                    .padding(8)
                    .background(Color.mkartBg)
                    .cornerRadius(10)

                if product.discountPercent > 0 {
                    Text("\(product.discountPercent)% OFF")
                        .font(.system(size: 9, weight: .heavy))
                        .foregroundColor(.white)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 2)
                        .background(Color.mkartRed)
                        .cornerRadius(5)
                        .padding(6)
                }
            }

            Text(product.title)
                .font(.system(size: 12, weight: .bold))
                .foregroundColor(.mkartDark)
                .lineLimit(2)
                .frame(height: 32, alignment: .topLeading)

            HStack(spacing: 4) {
                Text(StoreEngine.shared.formatPrice(amount: product.sellingPrice))
                    .font(.system(size: 13, weight: .heavy))
                    .foregroundColor(.mkartDark)
                if product.mrp > product.sellingPrice {
                    Text(StoreEngine.shared.formatPrice(amount: product.mrp))
                        .font(.system(size: 10))
                        .strikethrough()
                        .foregroundColor(.mkartMuted)
                }
            }

            Button(action: onAddToCart) {
                Text(inCartQty > 0 ? "+1 (\(inCartQty))" : "ADD TO BAG")
                    .font(.system(size: 10, weight: .heavy))
                    .foregroundColor(inCartQty > 0 ? .white : .mkartRed)
                    .frame(maxWidth: .infinity)
                    .frame(height: 28)
                    .background(inCartQty > 0 ? Color.mkartDark : Color.mkartRedBg)
                    .cornerRadius(7)
            }
            .disabled(!product.isAvailable)
        }
        .padding(8)
        .frame(width: 152)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.mkartBorder, lineWidth: 1)
        )
        .contentShape(Rectangle())
        .onTapGesture(perform: onOpenDetail)
    }
}
