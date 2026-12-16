package com.mkart.admin

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

object AdminRingtonePlayer {
    private var mediaPlayer: MediaPlayer? = null
    private var fallbackRingtone: Ringtone? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var autoStopRunnable: Runnable? = null

    @Synchronized
    fun startRinging(context: Context) {
        val prefs = AdminSessionPrefs(context)
        if (prefs.isRingMuted()) return
        stopRinging(context)

        val appCtx = context.applicationContext
        val rawPlayed = runCatching {
            val afd = appCtx.resources.openRawResourceFd(R.raw.mkart_order_siren)
            val mp = MediaPlayer()
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
            afd.close()
            mp.isLooping = true
            mp.prepare()
            mp.start()
            mediaPlayer = mp
            true
        }.getOrDefault(false)

        if (!rawPlayed) {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

            if (uri != null) {
                val started = runCatching {
                    val mp = MediaPlayer()
                    mp.setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    mp.setDataSource(appCtx, uri)
                    mp.isLooping = true
                    mp.prepare()
                    mp.start()
                    mediaPlayer = mp
                    true
                }.getOrDefault(false)

                if (!started) {
                    runCatching {
                        val rt = RingtoneManager.getRingtone(appCtx, uri)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            rt?.isLooping = true
                        }
                        rt?.play()
                        fallbackRingtone = rt
                    }
                }
            }
        }

        startVibration(appCtx)

        val stopTask = Runnable { stopRinging(appCtx) }
        autoStopRunnable = stopTask
        mainHandler.postDelayed(stopTask, 90_000L)
    }

    @Synchronized
    fun stopRinging(context: Context) {
        autoStopRunnable?.let { mainHandler.removeCallbacks(it) }
        autoStopRunnable = null

        runCatching {
            mediaPlayer?.apply {
                if (isPlaying) stop()
                reset()
                release()
            }
        }
        mediaPlayer = null

        runCatching { fallbackRingtone?.stop() }
        fallbackRingtone = null

        stopVibration(context.applicationContext)
    }

    private fun startVibration(context: Context) {
        val pattern = longArrayOf(0L, 450L, 220L, 450L, 550L)
        runCatching {
            val vibrator = getVibrator(context) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(pattern, 0)
            }
        }
    }

    private fun stopVibration(context: Context) {
        runCatching {
            getVibrator(context)?.cancel()
        }
    }

    private fun getVibrator(context: Context): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }
}
