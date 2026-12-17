package com.syncdesk.app.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.syncdesk.app.model.*
import com.syncdesk.app.network.FileTransferClient
import com.syncdesk.app.network.SyncWebSocketClient
import kotlinx.coroutines.launch
import org.json.JSONObject
import kotlin.math.roundToInt

private val BgPrimary = Color(0xFF080808)
private val BgCard = Color(0xFF111111)
private val AccentBlue = Color(0xFF536DFF)
private val AccentPurple = Color(0xFF9B6CFF)
private val TextSecondary = Color(0xFFA0A0A0)

@Composable
fun SyncDeskAppScreen(
    discoveredDevices: List<DiscoveredLaptop>,
    wsClient: SyncWebSocketClient,
    fileClient: FileTransferClient,
    onEnsureForegroundService: (Boolean) -> Unit
) {
    val connected by wsClient.connected.collectAsState()
    val statusText by wsClient.statusText.collectAsState()
    val prompt by wsClient.pendingPrompt.collectAsState()
    val privateMode by wsClient.privateMode.collectAsState()
    val latencyMs by wsClient.latencyMs.collectAsState()
    val transfers by fileClient.transfers.collectAsState()
    val desktopFiles by fileClient.desktopFiles.collectAsState()

    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var activeHost by rememberSaveable { mutableStateOf("") }
    var activeFilePort by rememberSaveable { mutableIntStateOf(4546) }
    var manualHost by rememberSaveable { mutableStateOf("192.168.1.100") }
    var manualPort by rememberSaveable { mutableStateOf("4545") }
    var showQrScanner by remember { mutableStateOf(false) }
    var keyboardDraft by remember { mutableStateOf("") }
    var fileNotice by remember { mutableStateOf<String?>(null) }

    val scope = rememberCoroutineScope()

    LaunchedEffect(connected) {
        onEnsureForegroundService(connected)
    }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null && activeHost.isNotBlank()) {
            val token = wsClient.getSavedToken(activeHost)
            if (token == null) {
                fileNotice = "Complete two-way pairing approval before sending files."
                return@rememberLauncherForActivityResult
            }
            fileNotice = null
            scope.launch {
                fileClient.uploadUri(uri, activeHost, activeFilePort, wsClient.deviceId, token)
            }
        }
    }

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = AccentBlue,
            secondary = AccentPurple,
            background = BgPrimary,
            surface = BgCard,
            onPrimary = Color.White,
            onSecondary = Color.White,
            onBackground = Color.White,
            onSurface = Color.White
        )
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = BgPrimary) {
        Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("SYNCDESK", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                    Text(
                        text = if (latencyMs != null && connected) "$statusText (${latencyMs} ms)" else statusText,
                        color = TextSecondary,
                        fontSize = 12.sp
                    )
                }
                if (connected) {
                    Button(
                        onClick = { wsClient.disconnect() },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C))
                    ) {
                        Text("Disconnect")
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            TabRow(selectedTabIndex = selectedTab, containerColor = BgCard) {
                listOf("Connect", "Remote", "Files", "Privacy").forEachIndexed { index, title ->
                    Tab(
                        selected = selectedTab == index,
                        onClick = { selectedTab = index },
                        text = { Text(title, color = if (selectedTab == index) Color.White else TextSecondary) }
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            when (selectedTab) {
                0 -> ConnectTab(
                    discoveredDevices = discoveredDevices,
                    manualHost = manualHost,
                    manualPort = manualPort,
                    showQrScanner = showQrScanner,
                    onManualHostChange = { manualHost = it },
                    onManualPortChange = { manualPort = it },
                    onToggleQr = { showQrScanner = !showQrScanner },
                    onConnect = { host, wsPort, filePort, name ->
                        activeHost = host
                        activeFilePort = filePort
                        wsClient.connect(host, wsPort, name)
                    },
                    onQrRaw = { raw ->
                        val parsed = runCatching {
                            val trimmed = raw.trim()
                            if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                                val uri = Uri.parse(trimmed)
                                val host = uri.getQueryParameter("host") ?: uri.host ?: ""
                                val wsPort = uri.getQueryParameter("ws")?.toIntOrNull() ?: 4545
                                val filePort = uri.getQueryParameter("file")?.toIntOrNull() ?: 4546
                                Triple(host, wsPort, Pair(filePort, "Windows Laptop"))
                            } else {
                                val json = JSONObject(trimmed)
                                Triple(
                                    json.getString("host"),
                                    json.getInt("wsPort"),
                                    Pair(json.optInt("filePort", 4546), json.optString("deviceName", "Windows Laptop"))
                                )
                            }
                        }.getOrNull()
                        if (parsed != null && parsed.first.isNotBlank()) {
                            showQrScanner = false
                            activeHost = parsed.first
                            activeFilePort = parsed.third.first
                            wsClient.connect(parsed.first, parsed.second, parsed.third.second)
                        }
                    }
                )

                1 -> RemoteTab(
                    connected = connected,
                    keyboardDraft = keyboardDraft,
                    onKeyboardDraftChange = { keyboardDraft = it },
                    wsClient = wsClient
                )

                2 -> FilesTab(
                    connected = connected,
                    fileNotice = fileNotice,
                    transfers = transfers,
                    desktopFiles = desktopFiles,
                    onPickUpload = { filePicker.launch(arrayOf("*/*")) },
                    onRefreshDesktop = {
                        val token = wsClient.getSavedToken(activeHost)
                        if (activeHost.isNotBlank() && token != null) {
                            fileNotice = null
                            scope.launch {
                                fileClient.fetchDesktopQueue(activeHost, activeFilePort, wsClient.deviceId, token)
                            }
                        } else {
                            fileNotice = "Pair and approve the laptop connection first."
                        }
                    },
                    onDownloadDesktopFile = { item ->
                        val token = wsClient.getSavedToken(activeHost)
                        if (activeHost.isNotBlank() && token != null) {
                            fileNotice = null
                            scope.launch {
                                fileClient.downloadFile(item, activeHost, activeFilePort, wsClient.deviceId, token)
                            }
                        } else {
                            fileNotice = "Pair and approve the laptop connection first."
                        }
                    },
                    onCancelTransfer = { fileClient.cancelTransfer(it) }
                )

                3 -> PrivacyTab(
                    privateMode = privateMode,
                    onUpdatePrivateMode = { wsClient.updatePrivateMode(it) },
                    onForgetLaptop = {
                        if (activeHost.isNotBlank()) wsClient.clearSavedToken(activeHost)
                        wsClient.disconnect()
                    }
                )
            }
        }
    }
    } // End MaterialTheme

    // Two-Way Approval Prompt
    prompt?.let { activePrompt ->
        AlertDialog(
            onDismissRequest = { wsClient.respondPairing(false) },
            containerColor = BgCard,
            title = { Text("Windows laptop detected!", color = Color.White) },
            text = {
                Text(
                    "\"${activePrompt.laptopName}\" would like to connect.\nCode: ${activePrompt.verificationCode}",
                    color = TextSecondary
                )
            },
            confirmButton = {
                Button(
                    onClick = { wsClient.respondPairing(true) },
                    colors = ButtonDefaults.buttonColors(containerColor = AccentBlue)
                ) {
                    Text("ACCEPT")
                }
            },
            dismissButton = {
                Button(
                    onClick = { wsClient.respondPairing(false) },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C))
                ) {
                    Text("REJECT")
                }
            }
        )
    }
}

@Composable
private fun ConnectTab(
    discoveredDevices: List<DiscoveredLaptop>,
    manualHost: String,
    manualPort: String,
    showQrScanner: Boolean,
    onManualHostChange: (String) -> Unit,
    onManualPortChange: (String) -> Unit,
    onToggleQr: () -> Unit,
    onConnect: (String, Int, Int, String) -> Unit,
    onQrRaw: (String) -> Unit
) {
    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("Nearby Windows Laptops (Wi-Fi mDNS)", color = Color.White, fontWeight = FontWeight.SemiBold)
                    Spacer(modifier = Modifier.height(6.dp))
                    if (discoveredDevices.isEmpty()) {
                        Text("Scanning local Wi-Fi for SyncDesk...", color = TextSecondary, fontSize = 13.sp)
                    }
                }
            }
        }

        items(discoveredDevices) { laptop ->
            Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(laptop.serviceName, color = Color.White, fontWeight = FontWeight.Bold)
                        Text("${laptop.host}:${laptop.wsPort}", color = TextSecondary, fontSize = 12.sp)
                    }
                    Button(
                        onClick = { onConnect(laptop.host, laptop.wsPort, laptop.filePort, laptop.serviceName) },
                        colors = ButtonDefaults.buttonColors(containerColor = AccentBlue)
                    ) {
                        Text("Connect")
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("QR Code or Manual IP Pairing", color = Color.White, fontWeight = FontWeight.SemiBold)
                    Button(
                        onClick = onToggleQr,
                        colors = ButtonDefaults.buttonColors(containerColor = AccentPurple)
                    ) {
                        Text(if (showQrScanner) "Close QR Scanner" else "Scan QR Code on Laptop")
                    }
                    if (showQrScanner) {
                        QrScannerView(onQrScanned = onQrRaw)
                    }
                    OutlinedTextField(
                        value = manualHost,
                        onValueChange = onManualHostChange,
                        label = { Text("Laptop IP Address") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = manualPort,
                        onValueChange = onManualPortChange,
                        label = { Text("WebSocket Port (default 4545)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            onConnect(manualHost.trim(), manualPort.toIntOrNull() ?: 4545, 4546, "Windows Laptop")
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = AccentBlue)
                    ) {
                        Text("Connect Manually")
                    }
                }
            }
        }
    }
}

@Composable
private fun RemoteTab(
    connected: Boolean,
    keyboardDraft: String,
    onKeyboardDraftChange: (String) -> Unit,
    wsClient: SyncWebSocketClient
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (!connected) {
            Text("Connect to your Windows laptop first to enable remote controls.", color = TextSecondary)
        }

        // Wireless Touchpad Surface
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(190.dp)
                .background(BgCard, RoundedCornerShape(16.dp))
                .border(1.dp, AccentBlue.copy(alpha = 0.5f), RoundedCornerShape(16.dp))
                .pointerInput(Unit) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        wsClient.sendMouseMove(
                            (dragAmount.x * 1.4f).roundToInt(),
                            (dragAmount.y * 1.4f).roundToInt()
                        )
                    }
                },
            contentAlignment = Alignment.Center
        ) {
            Text("Drag here for Wireless Mouse / Touchpad", color = TextSecondary)
        }

        // Mouse Buttons + Scroll
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = { wsClient.sendMouseClick("left") }, modifier = Modifier.weight(1f)) {
                Text("Left Click")
            }
            Button(onClick = { wsClient.sendMouseClick("right") }, modifier = Modifier.weight(1f)) {
                Text("Right Click")
            }
            Button(onClick = { wsClient.sendScroll(2) }) { Text("↑") }
            Button(onClick = { wsClient.sendScroll(-2) }) { Text("↓") }
        }

        // Wireless Keyboard Input
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = keyboardDraft,
                onValueChange = onKeyboardDraftChange,
                label = { Text("Type text to laptop") },
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    wsClient.sendText(keyboardDraft)
                    onKeyboardDraftChange("")
                },
                colors = ButtonDefaults.buttonColors(containerColor = AccentBlue)
            ) {
                Text("Send")
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = { wsClient.sendKey("BACKSPACE") }, modifier = Modifier.weight(1f)) {
                Text("Backspace")
            }
            Button(onClick = { wsClient.sendKey("ENTER") }, modifier = Modifier.weight(1f)) {
                Text("Enter")
            }
        }

        // Media, Presentation & Shortcuts
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = { wsClient.sendKey("MEDIA_PREV") }, modifier = Modifier.weight(1f)) { Text("Prev") }
            Button(onClick = { wsClient.sendKey("MEDIA_PLAY_PAUSE") }, modifier = Modifier.weight(1f)) { Text("Play/Pause") }
            Button(onClick = { wsClient.sendKey("MEDIA_NEXT") }, modifier = Modifier.weight(1f)) { Text("Next") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = { wsClient.sendKey("VOLUME_DOWN") }, modifier = Modifier.weight(1f)) { Text("Vol -") }
            Button(onClick = { wsClient.sendKey("VOLUME_UP") }, modifier = Modifier.weight(1f)) { Text("Vol +") }
            Button(onClick = { wsClient.sendKey("LEFT") }, modifier = Modifier.weight(1f)) { Text("Slide ←") }
            Button(onClick = { wsClient.sendKey("RIGHT") }, modifier = Modifier.weight(1f)) { Text("Slide →") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = { wsClient.sendShortcut("ALT", "TAB") }, modifier = Modifier.weight(1f)) {
                Text("Alt + Tab")
            }
            Button(
                onClick = { wsClient.lockLaptop() },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C)),
                modifier = Modifier.weight(1f)
            ) {
                Text("Lock Laptop")
            }
        }
    }
}

@Composable
private fun FilesTab(
    connected: Boolean,
    fileNotice: String?,
    transfers: List<TransferProgress>,
    desktopFiles: List<OutgoingDesktopFile>,
    onPickUpload: () -> Unit,
    onRefreshDesktop: () -> Unit,
    onDownloadDesktopFile: (OutgoingDesktopFile) -> Unit,
    onCancelTransfer: (String) -> Unit
) {
    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (!fileNotice.isNullOrBlank()) {
            item {
                Text(fileNotice, color = Color(0xFFFCA5A5), fontSize = 13.sp)
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onPickUpload,
                    enabled = connected,
                    colors = ButtonDefaults.buttonColors(containerColor = AccentBlue)
                ) {
                    Text("Send File to Laptop")
                }
                Button(onClick = onRefreshDesktop, enabled = connected) {
                    Text("Check Laptop Queue")
                }
            }
        }

        items(desktopFiles) { file ->
            Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("${file.fileName} (${file.size} B)", color = Color.White)
                    Button(onClick = { onDownloadDesktopFile(file) }) { Text("Download") }
                }
            }
        }

        items(transfers) { tr ->
            val pct = if (tr.totalBytes > 0) ((tr.transferredBytes * 100) / tr.totalBytes).toInt() else 0
            Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("${tr.direction}: ${tr.fileName}", color = Color.White)
                        Text(
                            "${tr.transferredBytes} / ${tr.totalBytes} B • ${if (tr.status == "in_progress") "$pct%" else tr.status}",
                            color = TextSecondary,
                            fontSize = 12.sp
                        )
                    }
                    if (tr.status == "in_progress") {
                        Button(onClick = { onCancelTransfer(tr.id) }) { Text("Cancel") }
                    }
                }
            }
        }
    }
}

@Composable
private fun PrivacyTab(
    privateMode: PrivateModeState,
    onUpdatePrivateMode: (PrivateModeState) -> Unit,
    onForgetLaptop: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = BgCard)) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("SyncDesk Private Mode", color = Color.White, fontWeight = FontWeight.Bold)
                Text("Controls remain independent so your screen never broadcasts automatically.", color = TextSecondary, fontSize = 13.sp)

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Allow Screen Mirroring", color = Color.White)
                    Switch(
                        checked = privateMode.mirroringEnabled,
                        onCheckedChange = { onUpdatePrivateMode(privateMode.copy(mirroringEnabled = it)) }
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Allow Laptop Remote Control", color = Color.White)
                    Switch(
                        checked = privateMode.remoteControlEnabled,
                        onCheckedChange = { onUpdatePrivateMode(privateMode.copy(remoteControlEnabled = it)) }
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Allow File Sharing", color = Color.White)
                    Switch(
                        checked = privateMode.fileSharingEnabled,
                        onCheckedChange = { onUpdatePrivateMode(privateMode.copy(fileSharingEnabled = it)) }
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Pause All Sharing", color = Color.White)
                    Switch(
                        checked = privateMode.paused,
                        onCheckedChange = { onUpdatePrivateMode(privateMode.copy(paused = it)) }
                    )
                }
            }
        }

        Button(
            onClick = onForgetLaptop,
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C))
        ) {
            Text("Forget Saved Laptop Authorization")
        }
    }
}
