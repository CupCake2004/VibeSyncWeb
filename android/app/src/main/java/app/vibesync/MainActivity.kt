package app.vibesync

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.provider.MediaStore
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File

/**
 * Aplicația VibeSync: varianta de telefon a site-ului, din fișierele puse în aplicație (pornește și fără internet), plus ce nu
 * poate un browser, prin [Bridge]. Imaginile mari, filmele și Firebase vin de pe internet.
 */
class MainActivity : ComponentActivity() {
    companion object {
        const val HOST = "hackstage2026.web.app"
        const val ORIGIN = "https://$HOST"
        private const val START = "$ORIGIN/frontend/mobile.html"
    }

    private lateinit var web: WebView
    private lateinit var bridge: Bridge
    private var afterAsk: ((Boolean) -> Unit)? = null
    private var chosen: ValueCallback<Array<Uri>>? = null
    private var photo: Uri? = null

    private val permissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        val next = afterAsk; afterAsk = null
        /* Notificările pot lipsi: rețeaua merge și fără ele. */
        next?.invoke(result.filterKeys { it != Manifest.permission.POST_NOTIFICATIONS && it != Manifest.permission.ACCESS_COARSE_LOCATION }.values.all { it })
    }
    private val files = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        val many = data?.clipData
        val list = when {
            result.resultCode != RESULT_OK -> null
            many != null -> Array(many.itemCount) { many.getItemAt(it).uri }
            data?.data != null -> arrayOf(data.data!!)
            else -> photo?.let { arrayOf(it) }
        }
        chosen?.onReceiveValue(list); chosen = null; photo = null
    }

    /** Cere permisiunile care lipsesc; `then` primește true dacă le are pe toate. */
    fun ask(list: List<String>, then: (Boolean) -> Unit) {
        val missing = list.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) return then(true)
        if (afterAsk != null) return then(false)
        afterAsk = then
        permissions.launch(missing.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        web = WebView(this)
        val frame = FrameLayout(this).apply { setBackgroundColor(getColor(R.color.night)); addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT) }
        setContentView(frame)
        ViewCompat.setOnApplyWindowInsetsListener(frame) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        web.setBackgroundColor(getColor(R.color.night))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setGeolocationEnabled(true)
            setSupportMultipleWindows(true)
            allowFileAccess = false
            allowContentAccess = false
            userAgentString = "$userAgentString VibeSyncAndroid/${BuildInfo.version(this@MainActivity)}"
        }
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        web.webViewClient = Pages()
        web.webChromeClient = Chrome()
        bridge = Bridge(this, web)
        bridge.attach()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                /* Pagina închide întâi ce e deschis (o unealtă, un panou); pe prima pagină, aplicația trece în fundal. */
                if (web.url?.startsWith(ORIGIN) != true && web.canGoBack()) return web.goBack()
                web.evaluateJavascript("Boolean(window.vsAndroidBack && window.vsAndroidBack())") { if (it != "true") moveTaskToBack(true) }
            }
        })
        web.loadUrl(link(intent) ?: START)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        link(intent)?.let { web.loadUrl(it) }
    }
    private fun link(intent: Intent?) = intent?.data?.takeIf { it.scheme == "https" && it.host == HOST }?.toString()

    override fun onStop() { super.onStop(); NfcShare.stop() }
    override fun onDestroy() {
        bridge.destroy()
        (web.parent as ViewGroup).removeView(web)
        web.destroy()
        super.onDestroy()
    }

    private inner class Pages : WebViewClient() {
        private val types = mapOf("html" to "text/html", "js" to "text/javascript", "css" to "text/css", "svg" to "image/svg+xml", "webp" to "image/webp", "png" to "image/png", "webmanifest" to "application/manifest+json", "json" to "application/json")
        private fun part(folder: String) = WebViewAssetLoader.PathHandler { path ->
            val name = "site/$folder/$path"
            val type = types[name.substringAfterLast('.')]
            if (type == null || ".." in path) null
            else try { WebResourceResponse(type, if (type.startsWith("text") || "json" in type || "svg" in type) "utf-8" else null, assets.open(name)) } catch (_: Exception) { null }   /* lipsește din aplicație: vine de pe site */
        }
        private val loader = WebViewAssetLoader.Builder().setDomain(HOST).addPathHandler("/frontend/", part("frontend")).addPathHandler("/backend/", part("backend")).build()

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
            if (request.method == "GET") loader.shouldInterceptRequest(request.url) else null

        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) = bridge.reset()

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            /* În aplicație rămân doar site-ul și plata Stripe; orice altceva se deschide în browser, telefon sau mesaje. */
            if (url.scheme == "https" && (url.host == HOST || url.host == "checkout.stripe.com")) return false
            outside(url)
            return true
        }
        override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean { recreate(); return true }
    }
    private fun outside(url: Uri) {
        if (url.scheme !in setOf("https", "http", "tel", "sms", "smsto", "mailto", "geo")) return
        try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: ActivityNotFoundException) { }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            if (request.origin.toString().trimEnd('/') != ORIGIN) return request.deny()
            val need = request.resources.mapNotNull { when (it) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                else -> null
            } }
            if (need.isEmpty()) return request.deny()
            ask(need) { if (it) request.grant(request.resources) else request.deny() }
        }
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            if (origin.trimEnd('/') != ORIGIN) return callback.invoke(origin, false, false)
            ask(listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) { callback.invoke(origin, it, false) }
        }
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            chosen?.onReceiveValue(null); chosen = callback
            val pick = params.createIntent().apply { if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }
            val chooser = Intent.createChooser(pick, "Alege")
            /* Camera apare lângă galerie doar dacă aplicația are deja voie la ea (altfel Android refuză intenția). */
            if (params.acceptTypes.any { it.startsWith("image") } && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                val file = File(File(cacheDir, "camera").apply { mkdirs() }, "poza-${System.currentTimeMillis()}.jpg")
                photo = FileProvider.getUriForFile(this@MainActivity, "app.vibesync.files", file)
                val camera = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                if (params.isCaptureEnabled) return launch(camera)
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
            }
            return launch(chooser)
        }
        private fun launch(intent: Intent): Boolean = try { files.launch(intent); true } catch (_: ActivityNotFoundException) { chosen?.onReceiveValue(null); chosen = null; false }

        /* Linkurile cu target=_blank: adresa se află dintr-o pagină temporară, apoi se deschide în browser. */
        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, message: Message): Boolean {
            if (!isUserGesture) return false
            val probe = WebView(this@MainActivity)
            probe.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean { outside(request.url); v.destroy(); return true }
            }
            (message.obj as WebView.WebViewTransport).webView = probe
            message.sendToTarget()
            return true
        }
    }
}
