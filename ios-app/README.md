# MKart Store — iOS App (SwiftUI + Kotlin Multiplatform)

Native iOS e-commerce application for **MKart Mobile Accessories & Gadgets**, sharing core business logic, Supabase API contracts, coupon engine, filter/sort engine, pricing formatters, and data models with the Android app via the Kotlin Multiplatform (`:shared`) module (`MKartShared.framework`).

---

## Architecture

- **Shared KMP Module (`../android-app/shared`)**
  - `commonMain`: `StoreConfig`, `StoreModels`, `StoreEngine`, `StoreJsonCodec`, `StorePreferencesHelper`, `PlatformBridge`
  - `iosMain`: `IosBridge` (`NSUserDefaults`, `NSURLSession`, `UIApplication`, `UIActivityViewController`, `MKartIosBridge`)
  - Exports static Apple framework `MKartShared.framework` for `iosArm64`, `iosSimulatorArm64`, and `iosX64`
- **Native SwiftUI App (`ios-app/MKartStore`)**
  - `MKartStoreApp.swift` & `ContentView.swift`: Launch screen with original MKart logo + *"Welcome to MKart Mobile Accessories & Gadgets"*, top bar (Search / Wishlist / Refresh), 5-tab navigation (`Home`, `Categories`, `Trending`, `Bag`, `Account`), global Search overlay
  - `HomeView.swift`: Promo carousel, flash deal strip, 2-column product grid, and Filter & Sort sheet
  - `CategoriesView.swift`: Split-pane category explorer with inline budget chips and sort bar
  - `TrendingView.swift`: Full-screen vertical Studio Reels browser (`TabView` paging)
  - `ProductDetailView.swift`: Image gallery with pinch/double-tap zoom lightbox, trust promises, pincode ETA check, and sticky Add-to-Bag / Buy-Now bar
  - `CartView.swift`: Bag items, stepper controls, coupon applicator (`MKART10`, `NEW50`, `FIRST100`, `FREEDEL`), and bill breakdown
  - `CheckoutView.swift`: 3-step checkout (Address selection/entry -> Payment mode with UPI deep links / COD -> Order confirmation + Supabase sync + WhatsApp confirm)
  - `AccountView.swift`: Customer profile, Cloud Orders sync, Recently Viewed horizontal rail, and Saved Addresses CRUD (Add / Edit / Delete)

---

## Building & Running on macOS

> **Note:** Compiling `MKartShared.framework` for iOS (`iosArm64` / `iosSimulatorArm64`) and building `MKartStore.xcodeproj` requires **macOS + Xcode (15+)** and **JDK 17**. Windows cannot compile Apple native binaries or launch iOS Simulator.

### Option 1: Open in Xcode (Recommended)
1. Clone/open this repository on a Mac with Xcode 15+ and JDK 17 installed.
2. Make sure Gradle wrapper is executable:
   ```bash
   chmod +x ../android-app/gradlew
   ```
3. Open `ios-app/MKartStore.xcodeproj` in Xcode.
4. Select an iPhone Simulator (e.g., **iPhone 15 / iOS 17+**) or a connected iPhone.
5. Press **Cmd + R** (Run).
   Xcode's **"Compile Kotlin Multiplatform Framework"** pre-build script automatically runs:
   ```bash
   cd ../android-app && ./gradlew :shared:embedAndSignAppleFrameworkForXcode
   ```

### Option 2: Command-Line Build (`xcodebuild`)
```bash
# Pre-build the KMP framework for iOS Simulator (arm64)
cd android-app
./gradlew :shared:linkDebugFrameworkIosSimulatorArm64

# Build the iOS app via xcodebuild
cd ../ios-app
xcodebuild -project MKartStore.xcodeproj \
  -scheme MKartStore \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 15' \
  build
```

### Troubleshooting
- **Gradle Java not found from Xcode:** Xcode runs `/bin/sh` without shell profile `JAVA_HOME`. Add `org.gradle.java.home=/path/to/jdk-17` to `android-app/gradle.properties` if Xcode reports missing Java.
- **User Script Sandboxing:** Already disabled (`ENABLE_USER_SCRIPT_SANDBOXING = NO`) in `MKartStore.xcodeproj` so Gradle can write to `shared/build/xcode-frameworks`.
