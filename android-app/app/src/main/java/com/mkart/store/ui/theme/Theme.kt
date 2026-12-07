package com.mkart.store.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val MKartRed = Color(0xFFE60000)
val MKartRedDark = Color(0xFFC40000)
val MKartDark = Color(0xFF0F172A)
val MKartBg = Color(0xFFF5F7FA)
val MKartBorder = Color(0xFFE2E8F0)
val MKartMuted = Color(0xFF64748B)
val MKartGreen = Color(0xFF16A34A)
val MKartGreenBg = Color(0xFFDCFCE7)
val MKartRedBg = Color(0xFFFEE2E2)
val FlipkartBlue = Color(0xFF2874F0)
val AmazonAmber = Color(0xFFFF9F00)
val MyntraPink = Color(0xFFFF3F6C)
val DealYellow = Color(0xFFF59E0B)
val DealYellowBg = Color(0xFFFEF3C7)
val BlueTintBg = Color(0xFFEFF6FF)
val ShimmerBase = Color(0xFFE2E8F0)
val ShimmerHighlight = Color(0xFFF8FAFC)

val MKartStoreLightScheme = lightColorScheme(
    primary = MKartRed,
    onPrimary = Color.White,
    primaryContainer = MKartRedBg,
    onPrimaryContainer = MKartRedDark,
    secondary = FlipkartBlue,
    onSecondary = Color.White,
    secondaryContainer = BlueTintBg,
    onSecondaryContainer = MKartDark,
    tertiary = AmazonAmber,
    onTertiary = MKartDark,
    background = MKartBg,
    onBackground = MKartDark,
    surface = Color.White,
    onSurface = MKartDark,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = MKartMuted,
    outline = MKartBorder,
    error = Color(0xFFDC2626),
    onError = Color.White
)

val MKartShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

val MKartTypography = Typography(
    headlineSmall = TextStyle(
        fontSize = 20.sp,
        lineHeight = 26.sp,
        fontWeight = FontWeight.ExtraBold,
        letterSpacing = (-0.3).sp
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.Bold
    ),
    titleSmall = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.SemiBold
    ),
    bodyMedium = TextStyle(
        fontSize = 13.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.Normal
    ),
    labelMedium = TextStyle(
        fontSize = 11.sp,
        lineHeight = 14.sp,
        fontWeight = FontWeight.Bold
    ),
    labelSmall = TextStyle(
        fontSize = 10.sp,
        lineHeight = 12.sp,
        fontWeight = FontWeight.SemiBold
    )
)

@Composable
fun MKartStoreTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = MKartStoreLightScheme,
        shapes = MKartShapes,
        typography = MKartTypography,
        content = content
    )
}
