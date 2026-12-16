-keep class com.mkart.store.shared.** { *; }
-keep class com.mkart.admin.** { *; }
-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes *Annotation*,RuntimeVisibleAnnotations

# kotlinx.serialization
-keep,includedescriptorclasses class com.mkart.store.shared.**$$serializer { *; }
-keepclassmembers class com.mkart.store.shared.** {
    *** Companion;
}
-dontwarn kotlinx.serialization.**

# OkHttp / Okio / Coroutines
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
