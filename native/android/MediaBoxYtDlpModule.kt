package com.savano.mediabox

import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class MediaBoxYtDlpModule(
    reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()
    private val initialized = AtomicBoolean(false)

    override fun getName(): String = "MediaBoxYtDlp"

    private fun ensureInitialized() {
        if (initialized.compareAndSet(false, true)) {
            try {
                YoutubeDL.getInstance().init(reactApplicationContext)
                FFmpeg.getInstance().init(reactApplicationContext)
            } catch (e: Exception) {
                initialized.set(false)
                throw e
            }
        }
    }

    private fun detectPlatform(url: String): String {
        val lower = url.lowercase()
        return when {
            lower.contains("tiktok.com") -> "tiktok"
            lower.contains("x.com") || lower.contains("twitter.com") || lower.contains("t.co") -> "twitter"
            else -> "youtube"
        }
    }

    private fun emitProgress(progress: Double, etaSeconds: Long, line: String?) {
        val params = Arguments.createMap().apply {
            putDouble("progress", progress.coerceIn(0.0, 100.0))
            if (etaSeconds >= 0) {
                putDouble("etaSeconds", etaSeconds.toDouble())
            } else {
                putNull("etaSeconds")
            }
            if (!line.isNullOrBlank()) {
                putString("speedText", line.take(80))
            } else {
                putNull("speedText")
            }
            putString("status", if (progress >= 100.0) "muxing" else "downloading")
        }

        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("MediaBoxDownloadProgress", params)
    }

    @ReactMethod
    fun getMediaInfo(url: String, promise: Promise) {
        if (!url.startsWith("https://")) {
            promise.reject("INVALID_URL", "Apenas links https:// são aceitos.")
            return
        }

        executor.execute {
            try {
                ensureInitialized()
                val info = YoutubeDL.getInstance().getInfo(url)
                val formatsArray = Arguments.createArray()

                info.formats?.forEach { fmt ->
                    val formatId = fmt.formatId ?: return@forEach
                    val ext = fmt.ext ?: "mp4"
                    val vcodec = fmt.vcodec ?: "none"
                    val acodec = fmt.acodec ?: "none"
                    val hasVideo = vcodec != "none"
                    val hasAudio = acodec != "none"

                    val resolutionLabel = when {
                        fmt.height > 0 -> "${fmt.height}p"
                        !hasVideo && hasAudio -> "Áudio"
                        else -> "Padrão"
                    }

                    val map = Arguments.createMap().apply {
                        putString("formatId", formatId)
                        putString("ext", ext)
                        putString("label", "$resolutionLabel ($ext)")
                        if (fmt.height > 0) {
                            putString("resolution", "${fmt.width}x${fmt.height}")
                        } else {
                            putNull("resolution")
                        }
                        if (fmt.fps > 0) {
                            putDouble("fps", fmt.fps.toDouble())
                        } else {
                            putNull("fps")
                        }
                        if (fmt.fileSize > 0) {
                            putDouble("fileSizeBytes", fmt.fileSize.toDouble())
                        } else {
                            putNull("fileSizeBytes")
                        }
                        putBoolean("hasVideo", hasVideo)
                        putBoolean("hasAudio", hasAudio)
                        if (fmt.abr > 0) {
                            putDouble("abrKbps", fmt.abr.toDouble())
                        } else {
                            putNull("abrKbps")
                        }
                    }
                    formatsArray.pushMap(map)
                }

                val result = Arguments.createMap().apply {
                    putString("id", info.id ?: "unknown")
                    putString("url", url)
                    putString("platform", detectPlatform(url))
                    putString("title", info.title ?: "Mídia sem título")
                    if (!info.uploader.isNullOrBlank()) {
                        putString("author", info.uploader)
                    } else {
                        putNull("author")
                    }
                    if (info.duration > 0) {
                        putDouble("durationSeconds", info.duration.toDouble())
                    } else {
                        putNull("durationSeconds")
                    }
                    if (!info.thumbnail.isNullOrBlank() && info.thumbnail!!.startsWith("https://")) {
                        putString("thumbnailUrl", info.thumbnail)
                    } else {
                        putNull("thumbnailUrl")
                    }
                    putArray("formats", formatsArray)
                }

                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("EXTRACTOR_ERROR", e.message ?: "Erro ao obter informações da mídia.")
            }
        }
    }

    @ReactMethod
    fun downloadMedia(options: ReadableMap, promise: Promise) {
        val url = options.getString("url")
        if (url.isNullOrBlank() || !url.startsWith("https://")) {
            promise.reject("INVALID_URL", "Apenas links https:// são aceitos.")
            return
        }

        val mode = options.getString("mode") ?: "video"
        val format = options.getString("format") ?: "best"
        val extractAudio = options.hasKey("extractAudio") && options.getBoolean("extractAudio")
        val audioFormat = options.getString("audioFormat") ?: "m4a"
        val mergeOutputFormat = options.getString("mergeOutputFormat")
        val customOutputDir = options.getString("outputDir")

        executor.execute {
            try {
                ensureInitialized()

                val baseDir = if (!customOutputDir.isNullOrBlank()) {
                    File(customOutputDir)
                } else {
                    File(reactApplicationContext.cacheDir, "mediabox-downloads")
                }
                if (!baseDir.exists()) {
                    baseDir.mkdirs()
                }

                val info = YoutubeDL.getInstance().getInfo(url)
                val safeTitle = (info.title ?: "media-box")
                    .replace(Regex("[^a-zA-Z0-9._\\- ]"), "_")
                    .trim()
                    .ifEmpty { "media-box" }
                    .take(64)

                val request = YoutubeDLRequest(url).apply {
                    addOption("--no-playlist")
                    addOption("--no-warnings")
                    addOption("-f", format)
                    addOption("-o", "${baseDir.absolutePath}/$safeTitle.%(ext)s")

                    if (extractAudio) {
                        addOption("-x")
                        addOption("--audio-format", audioFormat)
                    } else if (!mergeOutputFormat.isNullOrBlank()) {
                        addOption("--merge-output-format", mergeOutputFormat)
                    }
                }

                YoutubeDL.getInstance().execute(request, null) { progress, etaInSeconds, line ->
                    emitProgress(progress.toDouble(), etaInSeconds, line)
                }

                val downloadedFile = baseDir
                    .listFiles()
                    ?.filter { it.isFile && it.name.startsWith(safeTitle) }
                    ?.maxByOrNull { it.lastModified() }
                    ?: throw IllegalStateException("Arquivo baixado não encontrado.")

                val mimeType = if (mode == "audio") {
                    if (downloadedFile.extension.equals("mp3", ignoreCase = true)) {
                        "audio/mpeg"
                    } else {
                        "audio/mp4"
                    }
                } else {
                    "video/mp4"
                }

                val result = Arguments.createMap().apply {
                    putString("filePath", downloadedFile.absolutePath)
                    putString("fileName", downloadedFile.name)
                    putString("mimeType", mimeType)
                    putString("mode", mode)
                    putDouble("fileSizeBytes", downloadedFile.length().toDouble())
                    putString("title", info.title ?: safeTitle)
                }

                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("DOWNLOAD_ERROR", e.message ?: "Erro ao baixar mídia.")
            }
        }
    }

    @ReactMethod
    fun updateYtDlp(promise: Promise) {
        executor.execute {
            try {
                ensureInitialized()
                val status = YoutubeDL.getInstance().updateYoutubeDL(
                    reactApplicationContext,
                    YoutubeDL.UpdateChannel._STABLE
                )
                val updated = status == YoutubeDL.UpdateStatus.DONE
                val version = YoutubeDL.getInstance().version(reactApplicationContext) ?: "unknown"
                val message = if (updated) {
                    "Extrator yt-dlp atualizado com sucesso."
                } else {
                    "O extrator yt-dlp já está na versão mais recente."
                }

                val result = Arguments.createMap().apply {
                    putBoolean("updated", updated)
                    putString("version", version)
                    putString("message", message)
                }
                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("UPDATE_ERROR", e.message ?: "Erro ao atualizar yt-dlp.")
            }
        }
    }

    @ReactMethod
    fun getSharedText(promise: Promise) {
        try {
            val activity = reactApplicationContext.currentActivity
            val intent = activity?.intent
            if (intent != null && Intent.ACTION_SEND == intent.action && intent.type == "text/plain") {
                val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)
                intent.removeExtra(Intent.EXTRA_TEXT)
                intent.action = null
                promise.resolve(sharedText)
                return
            }
            promise.resolve(null)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }
}
