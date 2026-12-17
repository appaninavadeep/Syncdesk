package com.syncdesk.app.network

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import com.syncdesk.app.model.DiscoveredLaptop
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Discovers nearby SyncDesk Windows laptops over local Wi-Fi using Android's NsdManager (mDNS).
 */
class DiscoveryManager(context: Context) {
    private val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val wifiManager =
        context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    private var multicastLock: WifiManager.MulticastLock? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null

    private val _devices = MutableStateFlow<List<DiscoveredLaptop>>(emptyList())
    val devices: StateFlow<List<DiscoveredLaptop>> = _devices.asStateFlow()

    fun startDiscovery() {
        if (discoveryListener != null) return

        multicastLock = wifiManager.createMulticastLock("syncdesk-mdns").apply {
            setReferenceCounted(true)
            acquire()
        }

        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {}

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                if (!serviceInfo.serviceType.contains("_syncdesk")) return
                resolveSafely(serviceInfo)
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                _devices.value = _devices.value.filterNot {
                    it.serviceName == serviceInfo.serviceName
                }
            }

            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
        }

        discoveryListener = listener
        nsdManager.discoverServices("_syncdesk._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
    }

    @Suppress("DEPRECATION")
    private fun resolveSafely(serviceInfo: NsdServiceInfo) {
        runCatching {
            nsdManager.resolveService(serviceInfo, object : NsdManager.ResolveListener {
                override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {}

                override fun onServiceResolved(resolved: NsdServiceInfo) {
                    val host = resolved.host?.hostAddress ?: return
                    val wsPort = resolved.attributes["wsPort"]
                        ?.toString(Charsets.UTF_8)?.toIntOrNull() ?: resolved.port
                    val filePort = resolved.attributes["filePort"]
                        ?.toString(Charsets.UTF_8)?.toIntOrNull() ?: (wsPort + 1)

                    val item = DiscoveredLaptop(
                        serviceName = resolved.serviceName,
                        host = host,
                        wsPort = wsPort,
                        filePort = filePort
                    )
                    val updated = (_devices.value.filterNot { it.host == host } + item)
                    _devices.value = updated
                }
            })
        }
    }

    fun stopDiscovery() {
        discoveryListener?.let {
            runCatching { nsdManager.stopServiceDiscovery(it) }
        }
        discoveryListener = null
        if (multicastLock?.isHeld == true) {
            runCatching { multicastLock?.release() }
        }
        multicastLock = null
    }
}
