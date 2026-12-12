package app.vibesync

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.net.wifi.rtt.RangingRequest
import android.net.wifi.rtt.RangingResult
import android.net.wifi.rtt.RangingResultCallback
import android.net.wifi.rtt.WifiRttManager
import android.os.Build
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.sqrt

/** Busola (cu câmpul magnetic), barometrul și mișcarea. Fiecare pornește doar cât îl folosește pagina. */
class Sensors(context: Context, private val emit: (String, JSONObject) -> Unit) : SensorEventListener {
    private val manager = context.getSystemService(SensorManager::class.java)
    private val groups = mapOf(
        "heading" to listOf(Sensor.TYPE_ROTATION_VECTOR, Sensor.TYPE_MAGNETIC_FIELD),
        "pressure" to listOf(Sensor.TYPE_PRESSURE),
        "motion" to listOf(Sensor.TYPE_ACCELEROMETER, Sensor.TYPE_LINEAR_ACCELERATION),
    )
    /* Câte unelte folosesc fiecare senzor: se oprește abia când a terminat ultima. */
    private val active = HashMap<String, Int>()
    private val matrix = FloatArray(9)
    private val turned = FloatArray(9)
    private val angles = FloatArray(3)
    private var field = 0f
    private var full = 9.81f
    private var lastHeading = 0L
    /* Busola arată nordul magnetic; în Costinești, nordul adevărat e cu câteva grade mai la stânga. */
    private val declination = GeomagneticField(43.95f, 28.63f, 0f, System.currentTimeMillis()).declination

    fun has(group: String) = groups.getValue(group).any { manager.getDefaultSensor(it) != null }
    fun start(group: String): Boolean {
        val sensors = groups.getValue(group).mapNotNull { manager.getDefaultSensor(it) }
        if (sensors.isEmpty()) return false
        active[group] = (active[group] ?: 0) + 1
        if (active[group] == 1) sensors.forEach { manager.registerListener(this, it, if (group == "motion") SensorManager.SENSOR_DELAY_GAME else SensorManager.SENSOR_DELAY_UI) }
        return true
    }
    fun stop(group: String) {
        val users = (active[group] ?: return) - 1
        if (users > 0) { active[group] = users; return }
        active -= group
        groups.getValue(group).mapNotNull { manager.getDefaultSensor(it) }.forEach { manager.unregisterListener(this, it) }
    }
    fun stopAll() = active.keys.toList().forEach { active[it] = 1; stop(it) }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    override fun onSensorChanged(event: SensorEvent) {
        val v = event.values
        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> field = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
            Sensor.TYPE_ROTATION_VECTOR -> {
                val time = SystemClock.elapsedRealtime()
                if (time - lastHeading < 90) return
                lastHeading = time
                SensorManager.getRotationMatrixFromVector(matrix, v)
                SensorManager.getOrientation(matrix, angles)
                /* Ținut în picioare (ca la cameră), direcția e cea spre care se uită spatele telefonului. */
                if (abs(Math.toDegrees(angles[1].toDouble())) > 50) {
                    SensorManager.remapCoordinateSystem(matrix, SensorManager.AXIS_X, SensorManager.AXIS_Z, turned)
                    SensorManager.getOrientation(turned, angles)
                }
                val degrees = (Math.toDegrees(angles[0].toDouble()) + declination + 720) % 360
                emit("heading", JSONObject().put("deg", Math.round(degrees * 10) / 10.0).put("ut", Math.round(field * 10) / 10.0))
            }
            Sensor.TYPE_PRESSURE -> emit("pressure", JSONObject().put("hpa", Math.round(v[0] * 1000) / 1000.0))
            Sensor.TYPE_ACCELEROMETER -> full = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
            Sensor.TYPE_LINEAR_ACCELERATION -> {
                val move = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
                emit("motion", JSONObject().put("f", Math.round(full * 100) / 100.0).put("m", Math.round(move * 100) / 100.0))
            }
        }
    }
}

/** Distanța până la routerele Wi-Fi care știu măsurarea timpului (802.11mc / RTT): ~1 m. Nu toate telefoanele și routerele pot. */
object WifiDistance {
    @SuppressLint("MissingPermission")   /* Bridge verifică locația înainte */
    fun measure(context: Context, done: (JSONArray) -> Unit) {
        val empty = JSONArray()
        if (Build.VERSION.SDK_INT < 28) return done(empty)
        val rtt = context.getSystemService(WifiRttManager::class.java)
        val wifi = context.applicationContext.getSystemService(WifiManager::class.java)
        if (rtt == null || wifi == null || !rtt.isAvailable) return done(empty)
        try {
            val points: List<ScanResult> = wifi.scanResults.filter { it.is80211mcResponder }.take(RangingRequest.getMaxPeers())
            if (points.isEmpty()) return done(empty)
            rtt.startRanging(RangingRequest.Builder().addAccessPoints(points).build(), context.mainExecutor, object : RangingResultCallback() {
                override fun onRangingFailure(code: Int) = done(empty)
                override fun onRangingResults(results: List<RangingResult>) {
                    val list = JSONArray()
                    for (r in results) if (r.status == RangingResult.STATUS_SUCCESS) list.put(JSONObject().put("bssid", r.macAddress.toString()).put("m", r.distanceMm / 1000.0).put("sd", r.distanceStdDevMm / 1000.0))
                    done(list)
                }
            })
        } catch (_: Exception) { done(empty) }
    }
}
