package com.syncdesk.app.network

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.provider.OpenableColumns
import com.syncdesk.app.model.OutgoingDesktopFile
import com.syncdesk.app.model.TransferProgress
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okio.BufferedSink
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID

class FileTransferClient(private val context: Context) {
    private val http = OkHttpClient()
    private val activeCalls = mutableMapOf<String, Call>()

    private val _transfers = MutableStateFlow<List<TransferProgress>>(emptyList())
    val transfers: StateFlow<List<TransferProgress>> = _transfers.asStateFlow()

    private val _desktopFiles = MutableStateFlow<List<OutgoingDesktopFile>>(emptyList())
    val desktopFiles: StateFlow<List<OutgoingDesktopFile>> = _desktopFiles.asStateFlow()

    private fun updateTransfer(item: TransferProgress) {
        val current = _transfers.value.filterNot { it.id == item.id }
        _transfers.value = listOf(item) + current
    }

    fun cancelTransfer(transferId: String) {
        activeCalls.remove(transferId)?.cancel()
        val existing = _transfers.value.firstOrNull { it.id == transferId } ?: return
        updateTransfer(existing.copy(status = "cancelled"))
    }

    suspend fun fetchDesktopQueue(host: String, filePort: Int, deviceId: String, token: String) {
        withContext(Dispatchers.IO) {
            val req = Request.Builder()
                .url("http://$host:$filePort/files/list")
                .addHeader("x-syncdesk-device-id", deviceId)
                .addHeader("x-syncdesk-token", token)
                .build()
            runCatching {
                http.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@use
                    val body = JSONObject(resp.body?.string().orEmpty())
                    val arr = body.optJSONArray("files") ?: return@use
                    val list = buildList {
                        for (i in 0 until arr.length()) {
                            val o = arr.getJSONObject(i)
                            add(
                                OutgoingDesktopFile(
                                    id = o.getString("id"),
                                    fileName = o.getString("fileName"),
                                    size = o.getLong("size")
                                )
                            )
                        }
                    }
                    _desktopFiles.value = list
                }
            }
        }
    }

    suspend fun uploadUri(
        uri: Uri,
        host: String,
        filePort: Int,
        deviceId: String,
        token: String
    ) = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val (fileName, fileSize) = queryFileMeta(resolver, uri)
        val transferId = UUID.randomUUID().toString()

        updateTransfer(
            TransferProgress(
                id = transferId,
                fileName = fileName,
                direction = "Mobile → Laptop",
                transferredBytes = 0L,
                totalBytes = fileSize,
                status = "in_progress"
            )
        )

        val body = object : RequestBody() {
            override fun contentType() = "application/octet-stream".toMediaType()
            override fun contentLength(): Long = if (fileSize > 0) fileSize else -1L

            override fun writeTo(sink: BufferedSink) {
                val input = resolver.openInputStream(uri)
                    ?: throw IOException("Cannot open selected file")
                input.use { stream ->
                    val buffer = ByteArray(16 * 1024)
                    var sent = 0L
                    while (true) {
                        val read = stream.read(buffer)
                        if (read == -1) break
                        sink.write(buffer, 0, read)
                        sent += read
                        updateTransfer(
                            TransferProgress(
                                id = transferId,
                                fileName = fileName,
                                direction = "Mobile → Laptop",
                                transferredBytes = sent,
                                totalBytes = fileSize,
                                status = "in_progress"
                            )
                        )
                    }
                }
            }
        }

        val req = Request.Builder()
            .url("http://$host:$filePort/files/upload")
            .addHeader("x-syncdesk-device-id", deviceId)
            .addHeader("x-syncdesk-token", token)
            .addHeader("x-file-name", fileName)
            .post(body)
            .build()

        val call = http.newCall(req)
        activeCalls[transferId] = call

        try {
            call.execute().use { resp ->
                val finalStatus = if (resp.isSuccessful) "completed" else "failed"
                val prev = _transfers.value.firstOrNull { it.id == transferId }
                if (prev != null && prev.status != "cancelled") {
                    updateTransfer(prev.copy(status = finalStatus))
                }
            }
        } catch (_: Exception) {
            val prev = _transfers.value.firstOrNull { it.id == transferId }
            if (prev != null && prev.status != "cancelled") {
                updateTransfer(prev.copy(status = "failed"))
            }
        } finally {
            activeCalls.remove(transferId)
        }
    }

    suspend fun downloadFile(
        file: OutgoingDesktopFile,
        host: String,
        filePort: Int,
        deviceId: String,
        token: String
    ) = withContext(Dispatchers.IO) {
        val transferId = UUID.randomUUID().toString()
        updateTransfer(
            TransferProgress(
                id = transferId,
                fileName = file.fileName,
                direction = "Laptop → Mobile",
                transferredBytes = 0L,
                totalBytes = file.size,
                status = "in_progress"
            )
        )

        val req = Request.Builder()
            .url("http://$host:$filePort/files/download/${file.id}")
            .addHeader("x-syncdesk-device-id", deviceId)
            .addHeader("x-syncdesk-token", token)
            .build()

        val call = http.newCall(req)
        activeCalls[transferId] = call

        val outDir = File(
            context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),
            "SyncDesk"
        ).apply { mkdirs() }
        val target = File(outDir, file.fileName)

        try {
            call.execute().use { resp ->
                if (!resp.isSuccessful) {
                    throw IllegalStateException("Download failed with HTTP ${resp.code}")
                }
                val stream = resp.body?.byteStream() ?: throw IllegalStateException("Empty body")
                FileOutputStream(target).use { out ->
                    val buf = ByteArray(16 * 1024)
                    var received = 0L
                    while (true) {
                        val read = stream.read(buf)
                        if (read == -1) break
                        out.write(buf, 0, read)
                        received += read
                        updateTransfer(
                            TransferProgress(
                                id = transferId,
                                fileName = file.fileName,
                                direction = "Laptop → Mobile",
                                transferredBytes = received,
                                totalBytes = file.size,
                                status = "in_progress"
                            )
                        )
                    }
                }
            }
            val prev = _transfers.value.firstOrNull { it.id == transferId }
            if (prev != null && prev.status != "cancelled") {
                updateTransfer(prev.copy(status = "completed"))
            }
        } catch (_: Exception) {
            target.delete()
            val prev = _transfers.value.firstOrNull { it.id == transferId }
            if (prev != null && prev.status != "cancelled") {
                updateTransfer(prev.copy(status = "failed"))
            }
        } finally {
            activeCalls.remove(transferId)
        }
    }

    private fun queryFileMeta(resolver: ContentResolver, uri: Uri): Pair<String, Long> {
        var name = "shared_file"
        var size = 0L
        resolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIdx >= 0) name = cursor.getString(nameIdx) ?: name
                if (sizeIdx >= 0) size = cursor.getLong(sizeIdx)
            }
        }
        return name to size
    }
}
