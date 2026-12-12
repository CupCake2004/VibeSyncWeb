package app.vibesync

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import org.json.JSONObject
import java.security.SecureRandom

/**
 * Rețeaua fără semnal. Două lucruri merg în paralel, și cu ecranul stins:
 *  - Google Nearby Connections (P2P_CLUSTER) leagă telefoanele prin Bluetooth și Wi-Fi; mesajele le dă mai departe [MeshRouter];
 *  - un semnal Bluetooth LE cu un cod întâmplător de 8 octeți, din care celelalte telefoane estimează distanța (RSSI).
 * Pagina află totul prin [Mesh.listener] (Bridge.kt).
 */
class MeshService : Service() {
    companion object {
        private const val TAG = "VibeSyncMesh"
        private const val SERVICE_ID = "app.vibesync.mesh"
        private const val MAX_LINKS = 4
        /* Semnalul: date de producător (0xFFFF, rezervat pentru probe) = „VSYN” + codul de 8 octeți. Filtrul acesta e făcut de
           cipul Bluetooth pe aproape toate telefoanele, deci scanarea merge și cu ecranul stins. */
        private const val MAKER = 0xFFFF
        private val MAGIC = "VSYN".toByteArray()
    }

    private val main = Handler(Looper.getMainLooper())
    private val client by lazy { Nearby.getConnectionsClient(this) }
    private val links = HashSet<String>()
    private val asked = HashMap<String, Long>()
    private val found = HashMap<String, String>()      /* telefoanele văzute și codul lor */
    private var name = "VibeSync"
    private var low = false
    private var running = false

    private val link = object : MeshRouter.Link {
        override fun send(peer: String, text: String) {
            client.sendPayload(peer, Payload.fromBytes(text.toByteArray())).addOnFailureListener { Log.w(TAG, "trimitere: ${it.message}") }
        }
        override fun deliver(packet: JSONObject) = Mesh.deliver(packet)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            "stop" -> { stopSelf(); return START_NOT_STICKY }
            "power" -> { if (running) setPower(intent.getBooleanExtra("low", false)); return START_NOT_STICKY }
        }
        name = intent?.getStringExtra("name")?.take(30) ?: name
        try {
            ServiceCompat.startForeground(this, 1, notification(), if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0)
        } catch (error: Exception) {
            Mesh.update(on = false, error = "Telefonul nu a lăsat rețeaua să pornească.")
            stopSelf()
            return START_NOT_STICKY
        }
        if (!running) {
            running = true
            Mesh.service = this
            Mesh.update(on = true, error = "")
            startNearby()
            startBeacon()
            main.postDelayed(retry, 12_000)
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        main.removeCallbacksAndMessages(null)
        client.stopAllEndpoints(); client.stopAdvertising(); client.stopDiscovery()
        stopBeacon()
        links.forEach { Mesh.router.disconnected(it) }
        links.clear(); found.clear(); asked.clear()
        if (Mesh.service === this) Mesh.service = null
        Mesh.update(on = false, peers = 0)
        super.onDestroy()
    }

    fun publish(id: String, kind: String, data: JSONObject) = Mesh.router.publish(id, kind, data, link)

    private fun notification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("mesh", getString(R.string.mesh_channel), NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, MeshService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        val count = links.size
        return NotificationCompat.Builder(this, "mesh").setSmallIcon(R.drawable.ic_note).setColor(0xFFB6FF3B.toInt())
            .setContentTitle(if (count == 0) "Caut telefoane VibeSync în jur" else "Legat cu $count ${if (count == 1) "telefon" else "telefoane"}")
            .setContentText("Mesajele și SOS-ul merg și fără semnal.").setContentIntent(open).setOngoing(true).addAction(0, "Oprește", stop).build()
    }

    private fun changed() {
        Mesh.update(peers = links.size)
        if (running) getSystemService(NotificationManager::class.java).notify(1, notification())
    }

    /* ---------------- Nearby Connections ---------------- */
    private val payloads = object : PayloadCallback() {
        override fun onPayloadReceived(peer: String, payload: Payload) {
            val bytes = payload.asBytes() ?: return
            Mesh.router.received(peer, String(bytes), link)
        }
        override fun onPayloadTransferUpdate(peer: String, update: PayloadTransferUpdate) = Unit
    }
    private val lifecycle = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(peer: String, info: ConnectionInfo) {
            if (links.size >= MAX_LINKS) client.rejectConnection(peer) else client.acceptConnection(peer, payloads)
        }
        override fun onConnectionResult(peer: String, result: ConnectionResolution) {
            asked -= peer
            if (!result.status.isSuccess) return
            links += peer
            changed()
            Mesh.router.connected(peer, link)
        }
        override fun onDisconnected(peer: String) {
            links -= peer
            Mesh.router.disconnected(peer)
            changed()
        }
    }
    private val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(peer: String, info: DiscoveredEndpointInfo) {
            if (info.serviceId != SERVICE_ID) return
            found[peer] = info.endpointName.substringBefore('|')
            /* Amândouă telefoanele se văd deodată: cel cu codul mai mic cere legătura primul, celălalt doar dacă nu vine nimic. */
            main.postDelayed({ ask(peer) }, if (Mesh.beacon(this@MeshService) < found.getValue(peer)) (0..800L).random() else 6_000)
        }
        override fun onEndpointLost(peer: String) { found -= peer; asked -= peer }
    }
    /** O legătură ratată (prea multe telefoane, semnal slab) se încearcă din nou la 12 secunde. */
    private val retry = object : Runnable {
        override fun run() {
            found.keys.filter { it !in links }.shuffled().take(MAX_LINKS).forEach(::ask)
            main.postDelayed(this, 12_000)
        }
    }
    private fun ask(peer: String) {
        if (!running || low || peer in links || links.size >= MAX_LINKS) return
        if (SystemClock.elapsedRealtime() - (asked[peer] ?: -60_000) < 11_000) return
        asked[peer] = SystemClock.elapsedRealtime()
        client.requestConnection(endpointName(), peer, lifecycle).addOnFailureListener { Log.w(TAG, "legătură: ${it.message}") }
    }
    private fun endpointName() = "${Mesh.beacon(this)}|$name"
    private fun startNearby() {
        client.startAdvertising(endpointName(), SERVICE_ID, lifecycle, AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).setLowPower(low).build())
            .addOnFailureListener { problem("anunț", it) }
        if (low) return
        client.startDiscovery(SERVICE_ID, discovery, DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build())
            .addOnFailureListener { problem("căutare", it) }
    }
    private fun problem(what: String, error: Exception) {
        Log.w(TAG, "$what: ${error.message}")
        if (running) Mesh.update(error = "Pornește Bluetooth, Wi-Fi și Locația, apoi încearcă din nou.")
    }

    /** Modul 3%: rămâne doar semnalul Bluetooth de consum mic, ca telefonul să poată fi găsit. */
    private fun setPower(value: Boolean) {
        if (low == value) return
        low = value
        client.stopAdvertising(); client.stopDiscovery()
        stopBeacon()
        startNearby(); startBeacon()
    }

    /* ---------------- semnalul Bluetooth LE ---------------- */
    private val advertise = object : AdvertiseCallback() {
        override fun onStartFailure(code: Int) { Log.w(TAG, "semnal: cod $code") }
    }
    private val lastHeard = HashMap<String, Long>()
    private val scan = object : ScanCallback() {
        override fun onScanResult(type: Int, result: ScanResult) {
            val data = result.scanRecord?.getManufacturerSpecificData(MAKER) ?: return
            if (data.size != 12 || !data.copyOf(4).contentEquals(MAGIC)) return
            val id = data.copyOfRange(4, 12).joinToString("") { "%02x".format(it) }
            val time = SystemClock.elapsedRealtime()
            if (time - (lastHeard[id] ?: 0) < 700) return
            lastHeard[id] = time
            Mesh.near(id, result.rssi)
        }
        override fun onScanFailed(code: Int) { Log.w(TAG, "scanare: cod $code") }
    }

    @SuppressLint("MissingPermission")   /* Bridge cere permisiunile înainte să pornească serviciul */
    private fun startBeacon() {
        val adapter = getSystemService(BluetoothManager::class.java)?.adapter?.takeIf { it.isEnabled } ?: return
        val code = Mesh.beacon(this).chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        try {
            adapter.bluetoothLeAdvertiser?.startAdvertising(
                AdvertiseSettings.Builder().setConnectable(false).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
                    .setAdvertiseMode(if (low) AdvertiseSettings.ADVERTISE_MODE_LOW_POWER else AdvertiseSettings.ADVERTISE_MODE_BALANCED).build(),
                AdvertiseData.Builder().addManufacturerData(MAKER, MAGIC + code).build(), advertise)
            if (!low) adapter.bluetoothLeScanner?.startScan(
                listOf(ScanFilter.Builder().setManufacturerData(MAKER, MAGIC, ByteArray(4) { -1 }).build()),
                ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build(), scan)
        } catch (error: Exception) { Log.w(TAG, "Bluetooth: ${error.message}") }
    }
    @SuppressLint("MissingPermission")
    private fun stopBeacon() {
        val adapter = getSystemService(BluetoothManager::class.java)?.adapter?.takeIf { it.isEnabled } ?: return
        try { adapter.bluetoothLeAdvertiser?.stopAdvertising(advertise); adapter.bluetoothLeScanner?.stopScan(scan) } catch (_: Exception) { }
    }
}

/** Starea rețelei, comună pentru serviciu și pagină. Cât pagina nu ascultă, pachetele se țin minte puțin. */
object Mesh {
    interface Listener {
        fun state(state: JSONObject)
        fun packet(packet: JSONObject)
        fun near(id: String, rssi: Int)
    }
    val router = MeshRouter()
    @Volatile var service: MeshService? = null
    private var on = false
    private var peers = 0
    private var error = ""
    private var beacon = ""
    private val waiting = ArrayDeque<JSONObject>()
    private val main = Handler(Looper.getMainLooper())
    var listener: Listener? = null
        set(value) {
            field = value
            if (value != null) synchronized(waiting) { while (waiting.isNotEmpty()) value.packet(waiting.removeFirst()) }
        }

    /** Codul Bluetooth al telefonului: întâmplător, făcut la prima pornire. Nu spune nimic despre om sau telefon. */
    fun beacon(context: Context): String {
        if (beacon.isEmpty()) {
            val store = context.getSharedPreferences("mesh", Context.MODE_PRIVATE)
            beacon = store.getString("beacon", null) ?: ByteArray(8).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }.also { store.edit().putString("beacon", it).apply() }
        }
        return beacon
    }
    fun state(context: Context? = null): JSONObject {
        if (context != null) beacon(context)
        return JSONObject().put("on", on).put("peers", peers).put("error", error).put("beacon", beacon)
    }
    fun update(on: Boolean = this.on, peers: Int = this.peers, error: String = this.error) {
        this.on = on; this.peers = peers; this.error = error
        main.post { listener?.state(state()) }
    }
    fun deliver(packet: JSONObject) { main.post {
        val page = listener
        if (page != null) page.packet(packet) else synchronized(waiting) { waiting.addLast(packet); while (waiting.size > 60) waiting.removeFirst() }
    } }
    fun near(id: String, rssi: Int) { main.post { listener?.near(id, rssi) } }
}
