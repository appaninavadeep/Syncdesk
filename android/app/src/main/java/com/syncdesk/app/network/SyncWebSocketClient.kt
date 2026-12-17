package com.syncdesk.app.network

import android.content.Context
import android.os.Build
import com.syncdesk.app.model.PendingPairingPrompt
import com.syncdesk.app.model.PrivateModeState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.TimeUnit

class SyncWebSocketClient(context: Context) {
    private val prefs = context.getSharedPreferences("syncdesk_auth", Context.MODE_PRIVATE)
    private val client = OkHttpClient.Builder()
        .pingInterval(15, TimeUnit.SECONDS)
        .build()

    private var socket: WebSocket? = null
    private var currentLaptopName: String = "Windows Laptop"

    val deviceId: String = prefs.getString("device_id", null) ?: UUID.randomUUID().toString().also {
        prefs.edit().putString("device_id", it).apply()
    }
    val deviceName: String = "${Build.MANUFACTURER} ${Build.MODEL}".trim()

    private val _connected = MutableStateFlow(false)
    val connected: StateFlow<Boolean> = _connected.asStateFlow()

    private val _statusText = MutableStateFlow("Not connected")
    val statusText: StateFlow<String> = _statusText.asStateFlow()

    private val _pendingPrompt = MutableStateFlow<PendingPairingPrompt?>(null)
    val pendingPrompt: StateFlow<PendingPairingPrompt?> = _pendingPrompt.asStateFlow()

    private val _privateMode = MutableStateFlow(PrivateModeState())
    val privateMode: StateFlow<PrivateModeState> = _privateMode.asStateFlow()

    private val _latencyMs = MutableStateFlow<Long?>(null)
    val latencyMs: StateFlow<Long?> = _latencyMs.asStateFlow()

    fun getSavedToken(hostKey: String): String? = prefs.getString("token_$hostKey", null)

    private fun saveToken(hostKey: String, token: String) {
        prefs.edit().putString("token_$hostKey", token).apply()
    }

    fun clearSavedToken(hostKey: String) {
        prefs.edit().remove("token_$hostKey").apply()
    }

    fun connect(host: String, wsPort: Int, laptopName: String = "Windows Laptop") {
        disconnect()
        currentLaptopName = laptopName
        _statusText.value = "Connecting to $host:$wsPort..."

        val request = Request.Builder().url("ws://$host:$wsPort").build()
        socket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (webSocket !== socket) return
                val savedToken = getSavedToken(host)
                if (savedToken != null) {
                    sendJson(
                        JSONObject()
                            .put("type", "auth:hello")
                            .put("deviceId", deviceId)
                            .put("deviceName", deviceName)
                            .put("token", savedToken)
                    )
                } else {
                    val code = (100000..999999).random().toString()
                    sendJson(
                        JSONObject()
                            .put("type", "pair:request")
                            .put("deviceId", deviceId)
                            .put("deviceName", deviceName)
                            .put("verificationCode", code)
                    )
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                if (webSocket !== socket) return
                handleIncoming(host, text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (webSocket !== socket) return
                _connected.value = false
                _statusText.value = if (reason.isNotBlank()) "Disconnected: $reason" else "Disconnected"
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                if (webSocket !== socket) return
                _connected.value = false
                _statusText.value = "Connection error: ${t.message ?: "unreachable"}"
            }
        })
    }

    private fun handleIncoming(host: String, raw: String) {
        val msg = runCatching { JSONObject(raw) }.getOrNull() ?: return
        when (msg.optString("type")) {
            "pair:pending" -> {
                val reqId = msg.optString("requestId")
                val code = msg.optString("verificationCode")
                _statusText.value = "Approval required on both devices"
                _pendingPrompt.value = PendingPairingPrompt(
                    requestId = reqId,
                    laptopName = currentLaptopName,
                    verificationCode = code
                )
            }

            "pair:approved" -> {
                val token = msg.optString("token")
                if (token.isNotBlank()) saveToken(host, token)
                _pendingPrompt.value = null
                _connected.value = true
                _statusText.value = "Connected to $currentLaptopName"
                parsePrivateMode(msg.optJSONObject("privateMode"))
                sendPing()
            }

            "pair:rejected" -> {
                _pendingPrompt.value = null
                _connected.value = false
                _statusText.value = "Connection rejected on Windows laptop"
            }

            "auth:ok" -> {
                _connected.value = true
                _statusText.value = "Connected to $currentLaptopName"
                parsePrivateMode(msg.optJSONObject("privateMode"))
                sendPing()
            }

            "auth:failed" -> {
                clearSavedToken(host)
                _connected.value = false
                _statusText.value = "Saved authorization revoked. Re-pair required."
            }

            "private:state" -> {
                parsePrivateMode(msg.optJSONObject("privateMode"))
            }

            "pong" -> {
                val sentTs = msg.optLong("ts", 0L)
                if (sentTs > 0L) {
                    _latencyMs.value = (System.currentTimeMillis() - sentTs).coerceAtLeast(1L)
                }
            }

            "session:disconnect" -> {
                _connected.value = false
                _statusText.value = "Session ended"
            }
        }
    }

    private fun parsePrivateMode(obj: JSONObject?) {
        if (obj == null) return
        _privateMode.value = PrivateModeState(
            mirroringEnabled = obj.optBoolean("mirroringEnabled", false),
            remoteControlEnabled = obj.optBoolean("remoteControlEnabled", true),
            fileSharingEnabled = obj.optBoolean("fileSharingEnabled", true),
            paused = obj.optBoolean("paused", false)
        )
    }

    fun respondPairing(accepted: Boolean) {
        val prompt = _pendingPrompt.value ?: return
        sendJson(
            JSONObject()
                .put("type", "pair:mobile_decision")
                .put("requestId", prompt.requestId)
                .put("accepted", accepted)
        )
        _pendingPrompt.value = null
        if (!accepted) {
            _statusText.value = "Pairing rejected on phone"
            disconnect()
        }
    }

    fun sendMouseMove(dx: Int, dy: Int) {
        sendJson(JSONObject().put("type", "remote:mouse_move").put("dx", dx).put("dy", dy))
    }

    fun sendMouseClick(button: String = "left") {
        sendJson(JSONObject().put("type", "remote:mouse_click").put("button", button))
    }

    fun sendScroll(deltaY: Int) {
        sendJson(JSONObject().put("type", "remote:scroll").put("deltaY", deltaY))
    }

    fun sendKey(key: String) {
        sendJson(JSONObject().put("type", "remote:key").put("key", key))
    }

    fun sendText(text: String) {
        if (text.isNotEmpty()) {
            sendJson(JSONObject().put("type", "remote:text").put("text", text))
        }
    }

    fun sendShortcut(vararg keys: String) {
        sendJson(JSONObject().put("type", "remote:shortcut").put("keys", JSONArray(keys.toList())))
    }

    fun lockLaptop() {
        sendJson(JSONObject().put("type", "remote:lock"))
    }

    fun updatePrivateMode(next: PrivateModeState) {
        _privateMode.value = next
        val pm = JSONObject()
            .put("mirroringEnabled", next.mirroringEnabled)
            .put("remoteControlEnabled", next.remoteControlEnabled)
            .put("fileSharingEnabled", next.fileSharingEnabled)
            .put("paused", next.paused)
        sendJson(JSONObject().put("type", "private:update").put("privateMode", pm))
    }

    fun sendPing() {
        sendJson(JSONObject().put("type", "ping").put("ts", System.currentTimeMillis()))
    }

    fun disconnect() {
        socket?.let {
            runCatching {
                it.send(JSONObject().put("type", "session:disconnect").toString())
                it.close(1000, "User disconnected")
            }
        }
        socket = null
        _connected.value = false
    }

    private fun sendJson(obj: JSONObject) {
        socket?.send(obj.toString())
    }
}
