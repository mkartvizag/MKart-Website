import SwiftUI
import MKartShared

struct CategoriesView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @State private var budgetIndex = 0

    private var activeMeta: CategoryMeta {
        StoreConfig.shared.CATEGORY_META.first {
            $0.name.caseInsensitiveCompare(viewModel.category) == .orderedSame
        } ?? StoreConfig.shared.CATEGORY_META.first!
    }

    private var categoryProducts: [StoreProduct] {
        let chips = StoreConfig.shared.BUDGET_CHIPS
        let chip = chips.indices.contains(budgetIndex) ? chips[budgetIndex] : chips[0]
        return viewModel.bridge.filterProducts(
            products: viewModel.products,
            query: "",
            category: viewModel.category,
            maxPrice: chip.maxPrice?.doubleValue ?? -1.0,
            minDiscountPercent: Int32(chip.minDiscountPercent?.intValue ?? -1),
            inStockOnly: false,
            sortOption: .featured
        )
    }

    var body: some View {
        HStack(spacing: 0) {
            // Left Vertical Category Rail
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(StoreConfig.shared.CATEGORY_META, id: \.name) { meta in
                        let selected = meta.name.caseInsensitiveCompare(viewModel.category) == .orderedSame
                        let count = meta.name == "All"
                            ? viewModel.products.count
                            : viewModel.products.filter { $0.category.caseInsensitiveCompare(meta.name) == .orderedSame }.count

                        Button {
                            viewModel.selectCategory(meta.name)
                            budgetIndex = 0
                        } label: {
                            HStack(spacing: 0) {
                                Rectangle()
                                    .fill(selected ? Color.mkartRed : Color.clear)
                                    .frame(width: 4, height: 48)

                                VStack(spacing: 4) {
                                    RemoteProductImage(rawUrl: meta.imagePath)
                                        .frame(width: 42, height: 42)
                                        .padding(4)
                                        .background(Color.mkartBg)
                                        .clipShape(Circle())
                                        .overlay(
                                            Circle()
                                                .stroke(selected ? Color.mkartRed : Color.mkartBorder, lineWidth: selected ? 1.5 : 0.6)
                                        )

                                    Text(meta.shortLabel)
                                        .font(.system(size: 11, weight: selected ? .heavy : .medium))
                                        .foregroundColor(selected ? .mkartRed : .mkartDark)
                                        .lineLimit(1)

                                    Text("\(count)")
                                        .font(.system(size: 9))
                                        .foregroundColor(.mkartMuted)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                            }
                            .background(selected ? Color.mkartRedBg : Color.white)
                        }
                    }
                }
            }
            .frame(width: 96)
            .background(Color.white)
            .overlay(Rectangle().frame(width: 0.5).foregroundColor(.mkartBorder), alignment: .trailing)

            // Right Category Pane
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(activeMeta.badgeText)
                                .font(.system(size: 9, weight: .heavy))
                                .foregroundColor(.white)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.mkartRed)
                                .cornerRadius(4)

                            Text(activeMeta.name)
                                .font(.system(size: 16, weight: .heavy))
                                .foregroundColor(.white)

                            Text(activeMeta.tagline)
                                .font(.system(size: 11))
                                .foregroundColor(.white.opacity(0.8))
                        }
                        Spacer()
                        RemoteProductImage(rawUrl: activeMeta.imagePath)
                            .frame(width: 58, height: 58)
                            .padding(6)
                            .background(Color.white.opacity(0.1))
                            .cornerRadius(10)
                    }
                    .padding(14)
                    .background(
                        LinearGradient(
                            colors: [.mkartDark, Color(red: 30/255, green: 41/255, blue: 59/255)],
                            startPoint: .leading,
                            endPoint: .trailing
                        )
                    )
                    .cornerRadius(14)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(Array(StoreConfig.shared.BUDGET_CHIPS.enumerated()), id: \.offset) { idx, chip in
                                Button {
                                    budgetIndex = idx
                                } label: {
                                    Text(chip.label)
                                        .font(.system(size: 11, weight: .semibold))
                                        .foregroundColor(budgetIndex == idx ? .white : .mkartDark)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(budgetIndex == idx ? Color.mkartRed : Color.white)
                                        .cornerRadius(8)
                                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.mkartBorder))
                                }
                            }
                        }
                    }

                    Text("\(categoryProducts.count) items")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.mkartMuted)

                    LazyVGrid(
                        columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)],
                        spacing: 8
                    ) {
                        ForEach(categoryProducts, id: \.id) { product in
                            StoreProductGridCard(
                                product: product,
                                isWishlisted: viewModel.wishlistIds.contains(product.id),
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
                .padding(10)
            }
            .background(Color.mkartBg)
        }
    }
}
