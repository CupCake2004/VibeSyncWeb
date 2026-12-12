package app.vibesync

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.ContactsContract
import android.util.Base64
import android.view.WindowManager
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.roundToInt

/**
 * Comenzile pe care pagina le poate cere telefonului (backend/trusa/nativ.js). Obiectul `vsAndroid` ajunge doar la paginile
 * de pe [MainActivity.ORIGIN]; nicio altă adresă deschisă în aplicație nu îl vede. Lista comenzilor: android/README.md.
 */
class Bridge(private val page: MainActivity, private val web: WebView) : Mesh.Listener {
    private var proxy: JavaScriptReplyProxy? = null
    private val sensors = Sensors(page) { event, data -> emit(event, data) }
    private val work = Executors.newSingleThreadExecutor()
    private val reader = QRCodeReader()
    private var torchOn = false
    private var upload: Pair<File, FileOutputStream>? = null

    fun attach(): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false
        WebViewCompat.addWebMessageListener(web, "vsAndroid", setOf(MainActivity.ORIGIN)) { _, message, _, isMainFrame, reply ->
            if (!isMainFrame) return@addWebMessageListener
            proxy = reply
            Mesh.listener = this
            val ask = try { JSONObject(message.data ?: "") } catch (_: Exception) { return@addWebMessageListener }
            val id = ask.optInt("id")
            try { run(ask.optString("do"), ask.optJSONObject("data") ?: JSONObject()) { data -> answer(JSONObject().put("re", id).put("data", data)) } }
            catch (error: Exception) { answer(JSONObject().put("re", id).put("error", error.message ?: "Nu a mers.")) }
        }
        NfcShare.heard = { emit("nfc", JSONObject().put("text", it)) }
        return true
    }
    /** Pagina s-a reîncărcat sau aplicația se închide: se opresc senzorii, lanterna și schimbul NFC. Rețeaua rămâne. */
    fun reset() {
        sensors.stopAll(); torch(false); NfcShare.stop(); light(-1f); awake(false)
        upload?.second?.close(); upload = null
    }
    fun destroy() { reset(); Mesh.listener = null; NfcShare.heard = null; work.shutdown() }

    private fun answer(value: JSONObject) { page.runOnUiThread { try { proxy?.postMessage(value.toString()) } catch (_: Exception) { } } }
    private fun emit(event: String, data: JSONObject) = answer(JSONObject().put("ev", event).put("data", data))
    override fun state(state: JSONObject) = emit("mesh", state)
    override fun packet(packet: JSONObject) = emit("packet", packet)
    override fun near(id: String, rssi: Int) = emit("near", JSONObject().put("id", id).put("rssi", rssi))

    private fun run(command: String, data: JSONObject, done: (JSONObject) -> Unit) {
        val ok = JSONObject()
        when (command) {
            "info" -> done(ok.put("version", BuildInfo.version(page)).put("pressure", sensors.has("pressure")).put("heading", sensors.has("heading")).put("nfc", NfcShare.available(page)))
            "mesh.start" -> page.ask(meshPermissions()) { granted ->
                if (!granted) return@ask failed(done, "Fără Bluetooth și locație, telefoanele nu se pot găsi. Dă-le voie din setările aplicației.")
                ContextCompat.startForegroundService(page, Intent(page, MeshService::class.java).putExtra("name", data.optString("name")))
                done(Mesh.state(page))
            }
            "mesh.stop" -> { page.stopService(Intent(page, MeshService::class.java)); done(ok) }
            "mesh.state" -> done(Mesh.state(page))
            "mesh.power" -> { if (Mesh.service != null) page.startService(Intent(page, MeshService::class.java).setAction("power").putExtra("low", data.optBoolean("low"))); done(ok) }
            "mesh.send" -> {
                val service = Mesh.service ?: throw IllegalStateException("Pornește întâi rețeaua.")
                val id = UUID.randomUUID().toString().replace("-", "")
                if (!service.publish(id, data.optString("k"), data.optJSONObject("d") ?: JSONObject())) throw IllegalArgumentException("Mesajul e prea mare.")
                done(ok.put("id", id))
            }
            "rtt" -> if (has(Manifest.permission.ACCESS_FINE_LOCATION)) WifiDistance.measure(page) { done(JSONObject().put("list", it)) } else done(ok.put("list", JSONArray()))
            "heading.start", "pressure.start", "motion.start" -> if (sensors.start(command.substringBefore('.'))) done(ok) else throw IllegalStateException("Telefonul nu are senzorul ăsta.")
            "heading.stop", "pressure.stop", "motion.stop" -> { sensors.stop(command.substringBefore('.')); done(ok) }
            "torch" -> { torch(data.optBoolean("on")); done(ok) }
            "vibrate" -> { vibrate(data.optLong("ms", 40), data.optDouble("strength", 1.0)); done(ok) }
            "screen" -> { light(data.optDouble("level", -1.0).toFloat()); done(ok) }
            "awake" -> { awake(data.optBoolean("on")); done(ok) }
            "nfc.start" -> {
                if (!NfcShare.available(page)) throw IllegalStateException("Pornește NFC-ul din setările telefonului.")
                NfcShare.start(page, data.optString("text")); done(ok)
            }
            "nfc.stop" -> { NfcShare.stop(); done(ok) }
            "qr.read" -> work.execute { val text = try { qr(data.optString("jpg")) } catch (_: Exception) { "" }; done(JSONObject().put("text", text)) }
            "contact" -> {
                open(Intent(Intent.ACTION_INSERT, ContactsContract.Contacts.CONTENT_URI).putExtra(ContactsContract.Intents.Insert.NAME, data.optString("name")).putExtra(ContactsContract.Intents.Insert.PHONE, data.optString("phone")))
                done(ok)
            }
            "share" -> {
                val text = listOf(data.optString("text"), data.optString("url")).filter { it.isNotBlank() }.joinToString("\n")
                open(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, data.optString("title")).putExtra(Intent.EXTRA_TEXT, text), data.optString("title")))
                done(ok)
            }
            "notify" -> { notify(data.optString("title"), data.optString("body")); done(ok) }
            "file.open" -> {
                upload?.second?.close()
                val folder = File(page.cacheDir, "share").apply { deleteRecursively(); mkdirs() }
                val file = File(folder, data.optString("name").replace(Regex("[^\\w.-]"), "_").take(60).ifBlank { "vibesync.bin" })
                upload = file to FileOutputStream(file); done(ok)
            }
            "file.part" -> { (upload ?: throw IllegalStateException("Fișierul nu e deschis.")).second.write(Base64.decode(data.optString("b64"), Base64.DEFAULT)); done(ok) }
            "file.share" -> {
                val (file, stream) = upload ?: throw IllegalStateException("Fișierul nu e deschis.")
                stream.close(); upload = null
                val uri: Uri = FileProvider.getUriForFile(page, "app.vibesync.files", file)
                val send = Intent(Intent.ACTION_SEND).setType(data.optString("type", "*/*")).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                send.clipData = ClipData.newRawUri("", uri)
                open(Intent.createChooser(send, "Trimite sau salvează")); done(ok)
            }
            else -> throw IllegalArgumentException("Comandă necunoscută.")
        }
    }
    private fun failed(done: (JSONObject) -> Unit, message: String) = done(JSONObject().put("failed", message))

    private fun has(permission: String) = ContextCompat.checkSelfPermission(page, permission) == PackageManager.PERMISSION_GRANTED
    private fun meshPermissions(): List<String> = buildList {
        add(Manifest.permission.ACCESS_FINE_LOCATION); add(Manifest.permission.ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 31) { add(Manifest.permission.BLUETOOTH_SCAN); add(Manifest.permission.BLUETOOTH_ADVERTISE); add(Manifest.permission.BLUETOOTH_CONNECT) }
        if (Build.VERSION.SDK_INT >= 33) { add(Manifest.permission.NEARBY_WIFI_DEVICES); add(Manifest.permission.POST_NOTIFICATIONS) }
    }
    private fun open(intent: Intent) {
        try { page.startActivity(intent) } catch (_: ActivityNotFoundException) { throw IllegalStateException("Telefonul nu are o aplicație pentru asta.") }
    }

    private fun torch(on: Boolean) {
        if (on == torchOn) return
        val camera = page.getSystemService(CameraManager::class.java) ?: return
        try {
            val id = camera.cameraIdList.firstOrNull { camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } ?: return
            camera.setTorchMode(id, on); torchOn = on
        } catch (_: Exception) { }
    }
    private fun vibrate(ms: Long, strength: Double) {
        @Suppress("DEPRECATION") val motor = page.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
        if (!motor.hasVibrator()) return
        val power = if (motor.hasAmplitudeControl()) (strength.coerceIn(.02, 1.0) * 255).roundToInt().coerceIn(1, 255) else VibrationEffect.DEFAULT_AMPLITUDE
        motor.vibrate(VibrationEffect.createOneShot(ms.coerceIn(1, 1500), power))
    }
    private fun light(level: Float) { page.window.attributes = page.window.attributes.apply { screenBrightness = if (level < 0) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else level.coerceIn(.01f, 1f) } }
    private fun awake(on: Boolean) { if (on) page.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else page.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }

    /** Un cadru de la cameră (JPEG) → textul codului QR din el, sau nimic. */
    private fun qr(jpg: String): String {
        val bytes = Base64.decode(jpg, Base64.DEFAULT)
        val image = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return ""
        val pixels = IntArray(image.width * image.height)
        image.getPixels(pixels, 0, image.width, 0, 0, image.width, image.height)
        return reader.decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(image.width, image.height, pixels))), mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.CHARACTER_SET to "UTF-8")).text
    }

    private fun notify(title: String, body: String) {
        if (title.isBlank() || (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS))) return
        val manager = page.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("alerts", page.getString(R.string.alerts_channel), NotificationManager.IMPORTANCE_HIGH))
        manager.notify(title.hashCode(), NotificationCompat.Builder(page, "alerts").setSmallIcon(R.drawable.ic_note).setColor(0xFFB6FF3B.toInt()).setContentTitle(title).setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(page, 2, Intent(page, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)).build())
    }
}

object BuildInfo {
    fun version(context: Context): String = try { context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "" } catch (_: Exception) { "" }
}
