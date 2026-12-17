package com.syncdesk.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import com.syncdesk.app.network.DiscoveryManager
import com.syncdesk.app.network.FileTransferClient
import com.syncdesk.app.network.SyncWebSocketClient
import com.syncdesk.app.service.SyncForegroundService
import com.syncdesk.app.ui.SyncDeskAppScreen

class MainActivity : ComponentActivity() {
    private lateinit var discoveryManager: DiscoveryManager
    private lateinit var wsClient: SyncWebSocketClient
    private lateinit var fileClient: FileTransferClient

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        discoveryManager = DiscoveryManager(this)
        wsClient = SyncWebSocketClient(this)
        fileClient = FileTransferClient(this)

        val permissions = mutableListOf(Manifest.permission.CAMERA)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(permissions.toTypedArray())

        discoveryManager.startDiscovery()

        setContent {
            val devices by discoveryManager.devices.collectAsState()
            SyncDeskAppScreen(
                discoveredDevices = devices,
                wsClient = wsClient,
                fileClient = fileClient,
                onEnsureForegroundService = { active ->
                    val intent = Intent(this, SyncForegroundService::class.java)
                    if (active) {
                        ContextCompat.startForegroundService(this, intent)
                    } else {
                        stopService(intent)
                    }
                }
            )
        }
    }

    override fun onDestroy() {
        discoveryManager.stopDiscovery()
        wsClient.disconnect()
        super.onDestroy()
    }
}
