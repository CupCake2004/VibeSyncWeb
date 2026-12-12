package app.vibesync

import android.app.Activity
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.cardemulation.HostApduService
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.nio.ByteBuffer

/**
 * Schimb prin atingere, fără internet. Un telefon se preface că e un card (HCE), celălalt citește; după ce citește, îi scrie și
 * el textul lui, deci o singură atingere face schimbul în ambele sensuri. Pentru că telefoanele nu știu dinainte cine ce e,
 * fiecare trece la întâmplare între „card” și „cititor”.
 *
 * Comenzile: SELECT aplicația → lungimea textului; 80 B0 poziție → o bucată; 80 D0 poziție date → o bucată scrisă;
 * 80 D1 lungime → gata, textul e complet.
 */
object NfcShare {
    const val MAX = 16_000
    const val PART = 230
    val AID = byteArrayOf(0xF0.toByte(), 0x56, 0x49, 0x42, 0x45, 0x53, 0x59, 0x4E, 0x43)
    val OK = byteArrayOf(0x90.toByte(), 0x00)
    val NO = byteArrayOf(0x6A.toByte(), 0x82.toByte())

    @Volatile var mine = ByteArray(0)
        private set
    var heard: ((String) -> Unit)? = null
    private val main = Handler(Looper.getMainLooper())
    private var activity: Activity? = null

    fun available(activity: Activity) = NfcAdapter.getDefaultAdapter(activity)?.isEnabled == true

    fun start(activity: Activity, text: String) {
        val bytes = text.toByteArray()
        require(bytes.size in 1..MAX) { "E prea mult de trimis prin atingere. Folosește codul sau linkul." }
        mine = bytes
        this.activity = activity
        main.removeCallbacksAndMessages(null)
        swap(true)
    }
    fun stop() {
        main.removeCallbacksAndMessages(null)
        mine = ByteArray(0)
        activity?.let { try { NfcAdapter.getDefaultAdapter(it)?.disableReaderMode(it) } catch (_: Exception) { } }
        activity = null
    }
    fun got(bytes: ByteArray) { val text = String(bytes); main.post { heard?.invoke(text) } }

    private fun swap(reader: Boolean) {
        val page = activity ?: return
        val adapter = NfcAdapter.getDefaultAdapter(page) ?: return
        try {
            if (reader) adapter.enableReaderMode(page, { read(it) }, NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK, Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 1000) })
            else adapter.disableReaderMode(page)
        } catch (_: Exception) { }
        main.postDelayed({ swap(!reader) }, (900..1900L).random())
    }

    private fun read(tag: Tag) {
        val card = IsoDep.get(tag) ?: return
        try {
            card.connect(); card.timeout = 2500
            val hello = card.transceive(byteArrayOf(0, 0xA4.toByte(), 4, 0, AID.size.toByte()) + AID + 0)
            if (!good(hello) || hello.size != 6) return
            val total = ByteBuffer.wrap(hello, 0, 4).int
            if (total !in 1..MAX) return
            val text = ByteArray(total)
            var at = 0
            while (at < total) {
                val part = card.transceive(byteArrayOf(0x80.toByte(), 0xB0.toByte(), (at shr 8).toByte(), at.toByte(), PART.toByte()))
                if (!good(part) || part.size <= 2) return
                val size = minOf(part.size - 2, total - at)
                part.copyInto(text, at, 0, size); at += size
            }
            val own = mine
            for (start in own.indices step PART) {
                val part = own.copyOfRange(start, minOf(own.size, start + PART))
                if (!good(card.transceive(byteArrayOf(0x80.toByte(), 0xD0.toByte(), (start shr 8).toByte(), start.toByte(), part.size.toByte()) + part))) break
            }
            card.transceive(byteArrayOf(0x80.toByte(), 0xD1.toByte(), (own.size shr 8).toByte(), own.size.toByte(), 0))
            got(text)
        } catch (error: Exception) { Log.w("VibeSyncNfc", "citire: ${error.message}") } finally { try { card.close() } catch (_: Exception) { } }
    }
    private fun good(reply: ByteArray) = reply.size >= 2 && reply[reply.size - 2] == OK[0] && reply[reply.size - 1] == OK[1]
}

/** Partea de „card”: răspunde doar cât pagina a pornit schimbul (NfcShare.start). */
class NfcCardService : HostApduService() {
    private val incoming = ByteArray(NfcShare.MAX)
    private var filled = 0

    override fun processCommandApdu(command: ByteArray, extras: Bundle?): ByteArray {
        val mine = NfcShare.mine
        if (mine.isEmpty() || command.size < 4) return NfcShare.NO
        val at = ((command[2].toInt() and 0xFF) shl 8) or (command[3].toInt() and 0xFF)
        return when (command[1]) {
            0xA4.toByte() -> { filled = 0; ByteBuffer.allocate(4).putInt(mine.size).array() + NfcShare.OK }
            0xB0.toByte() -> if (at >= mine.size) NfcShare.NO else mine.copyOfRange(at, minOf(mine.size, at + NfcShare.PART)) + NfcShare.OK
            0xD0.toByte() -> {
                val part = if (command.size > 5) command.copyOfRange(5, command.size) else ByteArray(0)
                if (at != filled || at + part.size > incoming.size) return NfcShare.NO
                part.copyInto(incoming, at); filled += part.size
                NfcShare.OK
            }
            0xD1.toByte() -> { if (at == filled && filled > 0) NfcShare.got(incoming.copyOf(filled)); filled = 0; NfcShare.OK }
            else -> NfcShare.NO
        }
    }
    override fun onDeactivated(reason: Int) { filled = 0 }
}
