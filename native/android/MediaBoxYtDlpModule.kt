package com.savano.mediabox

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import android.os.Build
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
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONObject

class MediaBoxYtDlpModule(
    reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val DOWNLOAD_CHANNEL_ID = "mediabox_downloads"
        private const val DOWNLOAD_CHANNEL_NAME = "Downloads (progresso)"
        private const val DOWNLOAD_DONE_CHANNEL_ID = "mediabox_downloads_done"
        private const val DOWNLOAD_DONE_CHANNEL_NAME = "Downloads concluídos"
        private const val ACTIVE_DOWNLOAD_PROCESS_ID = "mediabox_active_download"
    }

    private val executor = Executors.newFixedThreadPool(2)
    private val updateExecutor = Executors.newSingleThreadExecutor()
    private val initialized = AtomicBoolean(false)
    private val notificationCounter = AtomicInteger(1001)

    override fun getName(): String = "MediaBoxYtDlp"

    @ReactMethod
    fun addListener(eventName: String) {
        // Necessário para evitar warnings do NativeEventEmitter no React Native
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Necessário para evitar warnings do NativeEventEmitter no React Native
    }

    private fun getNotificationManager(): NotificationManager? {
        return reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    }

    private fun ensureDownloadChannel(manager: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (manager.getNotificationChannel(DOWNLOAD_CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    DOWNLOAD_CHANNEL_ID,
                    DOWNLOAD_CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Progresso dos downloads do Media Box"
                    setShowBadge(false)
                }
                manager.createNotificationChannel(channel)
            }
            if (manager.getNotificationChannel(DOWNLOAD_DONE_CHANNEL_ID) == null) {
                val doneChannel = NotificationChannel(
                    DOWNLOAD_DONE_CHANNEL_ID,
                    DOWNLOAD_DONE_CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Avisos quando um download termina no Media Box"
                }
                manager.createNotificationChannel(doneChannel)
            }
        }
    }

    private fun createNotificationBuilder(channelId: String = DOWNLOAD_CHANNEL_ID): Notification.Builder {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(reactApplicationContext, channelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(reactApplicationContext)
        }
    }

    private fun notifyDownloadProgress(
        notificationId: Int,
        title: String,
        pct: Int,
        indeterminate: Boolean
    ) {
        try {
            val manager = getNotificationManager() ?: return
            ensureDownloadChannel(manager)
            val notification = createNotificationBuilder()
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(title)
                .setContentText(if (indeterminate) "Preparando download..." else "Baixando... $pct%")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setProgress(100, pct.coerceIn(0, 100), indeterminate)
                .build()
            manager.notify(notificationId, notification)
        } catch (_: Exception) {
            // Ignora falha de permissão/notificação para não interromper o download
        }
    }

    private fun notifyDownloadFinished(
        notificationId: Int,
        title: String,
        success: Boolean
    ) {
        try {
            val manager = getNotificationManager() ?: return
            ensureDownloadChannel(manager)
            manager.cancel(notificationId)

            val statusText = if (success) "Download concluído" else "Falha no download"
            val bodyText = if (success) {
                "$title • Salvo em Download/MediaBox"
            } else {
                title
            }
            val smallIcon = if (success) {
                android.R.drawable.stat_sys_download_done
            } else {
                android.R.drawable.stat_notify_error
            }

            val launchIntent = reactApplicationContext.packageManager
                .getLaunchIntentForPackage(reactApplicationContext.packageName)
            val pendingIntent = if (launchIntent != null) {
                PendingIntent.getActivity(
                    reactApplicationContext,
                    notificationId + 10000,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            } else {
                null
            }

            val builder = createNotificationBuilder(DOWNLOAD_DONE_CHANNEL_ID)
                .setSmallIcon(smallIcon)
                .setContentTitle(statusText)
                .setContentText(bodyText)
                .setOngoing(false)
                .setAutoCancel(true)
            if (pendingIntent != null) {
                builder.setContentIntent(pendingIntent)
            }
            manager.notify(notificationId + 10000, builder.build())
        } catch (_: Exception) {
            // Ignora falha de permissão/notificação
        }
    }

    @Synchronized
    private fun ensureInitialized() {
        if (initialized.compareAndSet(false, true)) {
            val startNs = System.nanoTime()
            try {
                YoutubeDL.getInstance().init(reactApplicationContext)
                FFmpeg.getInstance().init(reactApplicationContext)
                pruneOrphanedCacheFiles()
                val elapsedMs = (System.nanoTime() - startNs) / 1_000_000L
                Log.i("MediaBoxPerf", "phase=ensureInitialized durationMs=$elapsedMs")
            } catch (e: Exception) {
                initialized.set(false)
                Log.e("MediaBoxYtDlp", "Falha ao inicializar YoutubeDL/FFmpeg", e)
                throw e
            }
        }
    }

    private fun pruneOrphanedCacheFiles() {
        try {
            val cacheSubdir = File(reactApplicationContext.cacheDir, "mediabox-downloads")
            if (!cacheSubdir.exists() || !cacheSubdir.isDirectory) return
            val cutoffMs = System.currentTimeMillis() - 2L * 60L * 60L * 1000L
            cacheSubdir.listFiles()?.forEach { file ->
                if (file.isFile && file.lastModified() < cutoffMs) {
                    file.delete()
                }
            }
        } catch (_: Exception) {
            // Limpeza silenciosa
        }
    }

    private fun detectPlatform(url: String): String {
        val lower = url.lowercase()
        return when {
            lower.contains("tiktok.com") -> "tiktok"
            lower.contains("x.com") || lower.contains("twitter.com") || lower.contains("t.co") -> "twitter"
            lower.contains("instagram.com") || lower.contains("instagr.am") -> "instagram"
            else -> "youtube"
        }
    }

    private fun applyPlatformOptions(
        request: YoutubeDLRequest,
        url: String,
        tiktokHostname: String? = null
    ) {
        request.addOption("--no-playlist")
        request.addOption("--no-warnings")
        request.addOption("--force-ipv4")
        request.addOption("--socket-timeout", "15")
        request.addOption("--retries", "2")

        if (detectPlatform(url) == "tiktok") {
            request.addOption(
                "--user-agent",
                "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
            )
            request.addOption("--add-header", "Referer:https://www.tiktok.com/")
            if (!tiktokHostname.isNullOrBlank()) {
                request.addOption("--extractor-args", "tiktok:api_hostname=$tiktokHostname")
            }
        }
    }

    private fun fetchInfoWithFallback(url: String): Pair<com.yausername.youtubedl_android.mapper.VideoInfo, String?> {
        if (detectPlatform(url) != "tiktok") {
            val req = YoutubeDLRequest(url).apply { applyPlatformOptions(this, url) }
            return YoutubeDL.getInstance().getInfo(req) to null
        }

        val hostnames: List<String?> = listOf(
            "api22-normal-c-useast2a.tiktokv.com",
            "api16-normal-c-useast1a.tiktokv.com",
            null
        )
        var lastError: Exception? = null
        for (hostname in hostnames) {
            try {
                val req = YoutubeDLRequest(url).apply { applyPlatformOptions(this, url, hostname) }
                return YoutubeDL.getInstance().getInfo(req) to hostname
            } catch (e: Exception) {
                lastError = e
                Log.w("MediaBoxYtDlp", "TikTok getInfo falhou (api_hostname=$hostname): ${e.message}")
            }
        }
        throw lastError ?: IllegalStateException("Erro ao extrair mídia do TikTok.")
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
            val startNs = System.nanoTime()
            try {
                ensureInitialized()
                val (info, _) = fetchInfoWithFallback(url)
                val infoElapsedMs = (System.nanoTime() - startNs) / 1_000_000L
                Log.i("MediaBoxPerf", "phase=getMediaInfo platform=${detectPlatform(url)} durationMs=$infoElapsedMs")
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
                Log.e("MediaBoxYtDlp", "Erro em getMediaInfo", e)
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
        val providedTitle = options.getString("title")
        val downloadSections = options.getString("downloadSections")

        executor.execute {
            val notificationId = notificationCounter.getAndIncrement()
            var displayTitle = "Media Box"
            try {
                notifyDownloadProgress(notificationId, "Preparando download...", 0, indeterminate = true)
                ensureInitialized()

                val baseDir = if (!customOutputDir.isNullOrBlank()) {
                    File(customOutputDir)
                } else {
                    File(reactApplicationContext.cacheDir, "mediabox-downloads")
                }
                if (!baseDir.exists()) {
                    baseDir.mkdirs()
                }

                val (resolvedTitle, workingTikTokHost) = if (!providedTitle.isNullOrBlank()) {
                    providedTitle to if (detectPlatform(url) == "tiktok") {
                        "api22-normal-c-useast2a.tiktokv.com"
                    } else {
                        null
                    }
                } else {
                    val (info, host) = fetchInfoWithFallback(url)
                    (info.title ?: "media-box") to host
                }

                val safeTitle = resolvedTitle
                    .replace(Regex("[^a-zA-Z0-9._\\- ]"), "_")
                    .trim()
                    .ifEmpty { "media-box" }
                    .take(64)
                displayTitle = resolvedTitle.take(60)
                notifyDownloadProgress(notificationId, displayTitle, 0, indeterminate = false)

                val candidateHosts: List<String?> = if (detectPlatform(url) == "tiktok") {
                    listOf(
                        workingTikTokHost,
                        "api22-normal-c-useast2a.tiktokv.com",
                        "api16-normal-c-useast1a.tiktokv.com",
                        null
                    ).distinct()
                } else {
                    listOf(null)
                }

                var lastNotifiedPct = -1
                var lastNotifiedAtMs = 0L
                var executeSucceeded = false
                var lastExecuteError: Exception? = null

                for (hostCandidate in candidateHosts) {
                    val request = YoutubeDLRequest(url).apply {
                        applyPlatformOptions(this, url, hostCandidate)
                        addOption("--concurrent-fragments", "4")
                        addOption("--write-info-json")
                        if (!downloadSections.isNullOrBlank()) {
                            addOption("--download-sections", "*$downloadSections")
                        }
                        addOption("-f", format)
                        addOption("-o", "${baseDir.absolutePath}/$safeTitle.%(ext)s")

                        if (extractAudio) {
                            addOption("-x")
                            addOption("--audio-format", audioFormat)
                        } else if (!mergeOutputFormat.isNullOrBlank()) {
                            addOption("--merge-output-format", mergeOutputFormat)
                        }
                    }

                    try {
                        YoutubeDL.getInstance().execute(request, ACTIVE_DOWNLOAD_PROCESS_ID) { progress, etaInSeconds, line ->
                            emitProgress(progress.toDouble(), etaInSeconds, line)
                            val pct = progress.toInt().coerceIn(0, 100)
                            val now = System.currentTimeMillis()
                            if (pct != lastNotifiedPct && (pct == 100 || pct - lastNotifiedPct >= 2 || now - lastNotifiedAtMs >= 500L)) {
                                lastNotifiedPct = pct
                                lastNotifiedAtMs = now
                                notifyDownloadProgress(notificationId, displayTitle, pct, indeterminate = false)
                            }
                        }
                        executeSucceeded = true
                        break
                    } catch (e: Exception) {
                        lastExecuteError = e
                        Log.w("MediaBoxYtDlp", "Download falhou (api_hostname=$hostCandidate): ${e.message}")
                    }
                }

                if (!executeSucceeded) {
                    throw lastExecuteError ?: IllegalStateException("Falha ao baixar mídia.")
                }

                val infoJsonFile = baseDir
                    .listFiles()
                    ?.firstOrNull { it.isFile && it.name.startsWith(safeTitle) && it.name.endsWith(".info.json") }

                var finalTitle = resolvedTitle.ifBlank { safeTitle }
                var thumbnailUrl: String? = null
                if (infoJsonFile != null) {
                    try {
                        val json = JSONObject(infoJsonFile.readText())
                        val jsonTitle = json.optString("title", "").trim()
                        if (jsonTitle.isNotBlank()) {
                            finalTitle = jsonTitle
                        }
                        val jsonThumb = json.optString("thumbnail", "").trim()
                        if (jsonThumb.startsWith("https://")) {
                            thumbnailUrl = jsonThumb
                        }
                    } catch (_: Exception) {
                        // Ignora erro de parse no info.json
                    } finally {
                        infoJsonFile.delete()
                    }
                }

                val downloadedFile = baseDir
                    .listFiles()
                    ?.filter { it.isFile && it.name.startsWith(safeTitle) && !it.name.endsWith(".info.json") }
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
                    putString("title", finalTitle)
                    if (thumbnailUrl != null) {
                        putString("thumbnailUrl", thumbnailUrl)
                    } else {
                        putNull("thumbnailUrl")
                    }
                }

                notifyDownloadFinished(notificationId, displayTitle, success = true)
                promise.resolve(result)
            } catch (e: Exception) {
                notifyDownloadFinished(notificationId, displayTitle, success = false)
                promise.reject("DOWNLOAD_ERROR", e.message ?: "Erro ao baixar mídia.")
            }
        }
    }

    @ReactMethod
    fun updateYtDlp(promise: Promise) {
        updateExecutor.execute {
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
                Log.e("MediaBoxYtDlp", "Erro em updateYtDlp", e)
                promise.reject("UPDATE_ERROR", e.message ?: "Erro ao atualizar yt-dlp.")
            }
        }
    }

    @ReactMethod
    fun cancelActiveDownload(promise: Promise) {
        try {
            YoutubeDL.getInstance().destroyProcessById(ACTIVE_DOWNLOAD_PROCESS_ID)
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e("MediaBoxYtDlp", "Erro ao cancelar download", e)
            promise.resolve(true)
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

    @ReactMethod
    fun saveToDownloads(filePath: String, mode: String, promise: Promise) {
        executor.execute {
            try {
                val cleanPath = filePath.removePrefix("file://")
                val sourceFile = File(cleanPath)
                if (!sourceFile.exists() || !sourceFile.isFile) {
                    promise.reject("FILE_NOT_FOUND", "Arquivo temporário não encontrado.")
                    return@execute
                }

                val mimeType = if (mode == "audio") {
                    if (sourceFile.extension.equals("mp3", ignoreCase = true)) "audio/mpeg" else "audio/mp4"
                } else {
                    "video/mp4"
                }

                val fileName = sourceFile.name
                val savedUri: String

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val resolver = reactApplicationContext.contentResolver
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
                        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
                        put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/MediaBox")
                        put(MediaStore.MediaColumns.IS_PENDING, 1)
                    }

                    val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    val itemUri = resolver.insert(collection, values)
                        ?: throw IllegalStateException("Não foi possível criar entrada no MediaStore.")

                    resolver.openOutputStream(itemUri)?.use { outStream ->
                        sourceFile.inputStream().use { inStream ->
                            inStream.copyTo(outStream)
                        }
                    } ?: throw IllegalStateException("Não foi possível abrir stream de gravação.")

                    val doneValues = ContentValues().apply {
                        put(MediaStore.MediaColumns.IS_PENDING, 0)
                    }
                    resolver.update(itemUri, doneValues, null, null)
                    savedUri = itemUri.toString()
                } else {
                    @Suppress("DEPRECATION")
                    val downloadsDir = File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                        "MediaBox"
                    )
                    if (!downloadsDir.exists()) {
                        downloadsDir.mkdirs()
                    }
                    val destFile = File(downloadsDir, fileName)
                    sourceFile.copyTo(destFile, overwrite = true)
                    savedUri = destFile.toURI().toString()
                }

                runCatching { sourceFile.delete() }

                val result = Arguments.createMap().apply {
                    putString("savedUri", savedUri)
                    putString("displayPath", "Download/MediaBox/$fileName")
                }
                promise.resolve(result)
            } catch (e: Exception) {
                Log.e("MediaBoxYtDlp", "Erro ao salvar em Download/MediaBox", e)
                promise.reject("SAVE_ERROR", e.message ?: "Erro ao salvar mídia em Downloads.")
            }
        }
    }

    @ReactMethod
    fun deleteMediaUri(uriString: String, promise: Promise) {
        executor.execute {
            try {
                if (uriString.startsWith("content://")) {
                    val deleted = reactApplicationContext.contentResolver.delete(
                        Uri.parse(uriString),
                        null,
                        null
                    )
                    promise.resolve(deleted > 0)
                    return@execute
                }
                val cleanPath = uriString.removePrefix("file://")
                val file = File(cleanPath)
                promise.resolve(file.exists() && file.delete())
            } catch (e: Exception) {
                Log.w("MediaBoxYtDlp", "Não foi possível apagar arquivo: ${e.message}")
                promise.resolve(false)
            }
        }
    }

    @ReactMethod
    fun openOrShareMedia(uriString: String, mimeType: String?, promise: Promise) {
        try {
            val targetUri = Uri.parse(uriString)
            val resolvedMime = mimeType?.takeIf { it.isNotBlank() } ?: "video/mp4"
            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(targetUri, resolvedMime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val activity = reactApplicationContext.currentActivity
            val pm = reactApplicationContext.packageManager
            if (viewIntent.resolveActivity(pm) != null) {
                val chooser = Intent.createChooser(viewIntent, "Abrir mídia").apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                (activity ?: reactApplicationContext).startActivity(chooser)
                promise.resolve(true)
                return
            }

            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = resolvedMime
                putExtra(Intent.EXTRA_STREAM, targetUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val chooser = Intent.createChooser(sendIntent, "Compartilhar mídia").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            (activity ?: reactApplicationContext).startActivity(chooser)
            promise.resolve(true)
        } catch (e: Exception) {
            Log.w("MediaBoxYtDlp", "Não foi possível abrir/compartilhar mídia: ${e.message}")
            promise.resolve(false)
        }
    }
}
