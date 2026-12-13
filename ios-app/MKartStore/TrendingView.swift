import SwiftUI
import MKartShared

struct TrendingView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel

    private var slides: [TrendingSlide] {
        StoreEngine.shared.buildTrendingSlides(products: viewModel.products)
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 14) {
                HStack(spacing: 10) {
                    Image(systemName: "flame.fill")
                        .font(.system(size: 20))
                        .foregroundColor(.mkartRed)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("MKART STUDIO • VIRAL REELS")
                            .font(.system(size: 11, weight: .heavy))
                            .foregroundColor(.mkartRed)
                        Text("Top Ranked Gadgets in Visakhapatnam")
                            .font(.system(size: 16, weight: .heavy))
                            .foregroundColor(.white)
                    }
                    Spacer()
                }
                .padding(16)
                .background(
                    LinearGradient(
                        colors: [.mkartDark, Color(red: 30/255, green: 27/255, blue: 75/255)],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                )
                .cornerRadius(16)

                ForEach(slides, id: \.product.id) { slide in
                    let product = slide.product
                    let inCartQty = viewModel.cartQuantities[product.id] ?? 0

                    VStack(alignment: .leading, spacing: 10) {
                        ZStack(alignment: .topLeading) {
                            RemoteProductImage(rawUrl: product.image, contentMode: .fit)
                                .frame(height: 200)
                                .frame(maxWidth: .infinity)
                                .padding(12)
                                .background(Color.mkartBg)
                                .cornerRadius(12)

                            HStack {
                                Text("#\(slide.rank) TRENDING • \(slide.badgeHeadline.uppercased())")
                                    .font(.system(size: 10, weight: .heavy))
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(Color.mkartDark.opacity(0.85))
                                    .cornerRadius(8)

                                Spacer()

                                Button {
                                    viewModel.bridge.actions.openUrl(url: slide.videoUrl)
                                } label: {
                                    HStack(spacing: 4) {
                                        Image(systemName: "play.circle.fill")
                                        Text("Reel")
                                    }
                                    .font(.system(size: 11, weight: .bold))
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(Color.mkartRed)
                                    .cornerRadius(8)
                                }
                            }
                            .padding(10)
                        }

                        Text(product.title)
                            .font(.system(size: 16, weight: .heavy))
                            .foregroundColor(.mkartDark)

                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(StoreEngine.shared.formatPrice(amount: product.sellingPrice))
                                .font(.system(size: 18, weight: .heavy))
                                .foregroundColor(.mkartDark)
                            if product.mrp > product.sellingPrice {
                                Text(StoreEngine.shared.formatPrice(amount: product.mrp))
                                    .font(.system(size: 12))
                                    .strikethrough()
                                    .foregroundColor(.mkartMuted)
                            }
                            if product.discountPercent > 0 {
                                Text("\(product.discountPercent)% OFF")
                                    .font(.system(size: 11, weight: .heavy))
                                    .foregroundColor(.mkartRed)
                            }
                        }

                        HStack(spacing: 8) {
                            Button {
                                viewModel.addToCart(product)
                            } label: {
                                Text(!product.isAvailable ? "Sold Out" : (inCartQty > 0 ? "Added (\(inCartQty)) • +1" : "Add to Bag"))
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(.white)
                                    .frame(maxWidth: .infinity)
                                    .frame(height: 40)
                                    .background(product.isAvailable ? Color.mkartRed : Color.mkartMuted)
                                    .cornerRadius(10)
                            }
                            .disabled(!product.isAvailable)

                            Button {
                                viewModel.openProductDetail(product)
                            } label: {
                                Text("Details")
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(.mkartDark)
                                    .padding(.horizontal, 18)
                                    .frame(height: 40)
                                    .background(Color.white)
                                    .cornerRadius(10)
                                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartBorder))
                            }
                        }
                    }
                    .padding(12)
                    .background(Color.white)
                    .cornerRadius(16)
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.mkartBorder))
                    .onTapGesture {
                        viewModel.openProductDetail(product)
                    }
                }
            }
            .padding(12)
        }
        .background(Color.mkartBg)
    }
}
