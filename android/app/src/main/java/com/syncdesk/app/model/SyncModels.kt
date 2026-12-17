package com.syncdesk.app.model

data class DiscoveredLaptop(
    val serviceName: String,
    val host: String,
    val wsPort: Int,
    val filePort: Int
)

data class PrivateModeState(
    val mirroringEnabled: Boolean = false,
    val remoteControlEnabled: Boolean = true,
    val fileSharingEnabled: Boolean = true,
    val paused: Boolean = false
)

data class PendingPairingPrompt(
    val requestId: String,
    val laptopName: String,
    val verificationCode: String
)

data class TransferProgress(
    val id: String,
    val fileName: String,
    val direction: String,
    val transferredBytes: Long,
    val totalBytes: Long,
    val status: String
)

data class OutgoingDesktopFile(
    val id: String,
    val fileName: String,
    val size: Long
)
