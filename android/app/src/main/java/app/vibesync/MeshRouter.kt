package app.vibesync

import org.json.JSONArray
import org.json.JSONObject

/**
 * Regulile rețelei, fără Android, ca să se poată testa (MeshRouterTest): un mesaj sare din telefon în telefon de cel mult
 * [MAX_HOPS] ori (gossip), fiecare telefon îl dă mai departe o singură dată, iar cine se leagă mai târziu primește ce a pierdut.
 * SOS-ul și confirmările lui trec mereu înaintea celorlalte.
 *
 * Pachetul: {"id": 32 hex, "k": felul, "t": salturi rămase, "at": ora, "d": {…}}.
 */
class MeshRouter(private val now: () -> Long = System::currentTimeMillis) {
    interface Link {
        fun send(peer: String, text: String)
        fun deliver(packet: JSONObject)
    }

    companion object {
        const val MAX_HOPS = 6
        const val MAX_BYTES = 30_000
        const val KEEP_MS = 15 * 60_000L
        private const val KEEP_COUNT = 150
        private const val RATE = 80            /* pachete de la un vecin în 10 secunde */
        /** Cât de repede trebuie să ajungă: 0 = primul. „where” și „here” nu se păstrează, sunt valabile doar acum. */
        val PRIORITY = mapOf("sos" to 0, "ack" to 0, "where" to 1, "here" to 1, "pos" to 2, "chat" to 2, "bill" to 3)
        private val ID = Regex("^[a-f0-9]{32}$")
    }

    private val peers = linkedSetOf<String>()
    private val seen = object : LinkedHashMap<String, Long>() {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?) = size > 4000
    }
    private val kept = LinkedHashMap<String, JSONObject>()
    private val rate = HashMap<String, ArrayDeque<Long>>()

    @Synchronized fun peerCount() = peers.size

    /** Un mesaj nou, de pe telefonul ăsta. Întoarce numărul lui sau null dacă nu e voie. */
    @Synchronized fun publish(id: String, kind: String, data: JSONObject, link: Link): Boolean {
        if (kind !in PRIORITY || !ID.matches(id)) return false
        val packet = JSONObject().put("id", id).put("k", kind).put("t", MAX_HOPS).put("at", now()).put("d", data)
        if (packet.toString().toByteArray().size > MAX_BYTES) return false
        seen[id] = now()
        keep(packet)
        peers.forEach { link.send(it, packet.toString()) }
        return true
    }

    /** Un vecin nou: îi spun ce am, iar el îmi trimite ce îmi lipsește. */
    @Synchronized fun connected(peer: String, link: Link) {
        peers += peer
        link.send(peer, JSONObject().put("k", "have").put("ids", JSONArray(fresh().map { it.getString("id") })).toString())
    }

    @Synchronized fun disconnected(peer: String) {
        peers -= peer
        rate -= peer
    }

    @Synchronized fun received(peer: String, text: String, link: Link) {
        if (text.length > MAX_BYTES) return
        val packet = try { JSONObject(text) } catch (_: Exception) { return }
        val kind = packet.optString("k")
        if (!allowed(peer, kind)) return
        if (kind == "have") {
            val ids = packet.optJSONArray("ids") ?: return
            val has = (0 until minOf(ids.length(), 400)).map { ids.optString(it) }.toSet()
            fresh().filter { it.getString("id") !in has }.sortedBy { PRIORITY[it.getString("k")] ?: 9 }.forEach { link.send(peer, it.toString()) }
            return
        }
        val id = packet.optString("id")
        val data = packet.optJSONObject("d")
        if (kind !in PRIORITY || !ID.matches(id) || data == null || id in seen) return
        seen[id] = now()
        val hops = packet.optInt("t").coerceIn(0, MAX_HOPS) - 1
        /* Ora e a celui care a trimis: una din viitor nu ține mesajul în viață mai mult decât trebuie. */
        val at = packet.optLong("at").coerceAtMost(now())
        if (now() - at > KEEP_MS) return
        val next = JSONObject().put("id", id).put("k", kind).put("t", hops).put("at", at).put("d", data)
        link.deliver(next)
        if (hops <= 0) return
        keep(next)
        peers.filter { it != peer }.forEach { link.send(it, next.toString()) }
    }

    private fun keep(packet: JSONObject) {
        if ((PRIORITY[packet.getString("k")] ?: 9) == 1) return
        kept[packet.getString("id")] = packet
        /* Când se umple, iese întâi cel mai vechi mesaj care nu e SOS. */
        while (kept.size > KEEP_COUNT) kept.remove(kept.entries.firstOrNull { PRIORITY[it.value.getString("k")] != 0 }?.key ?: kept.keys.first())
    }

    private fun fresh(): List<JSONObject> {
        kept.entries.removeAll { now() - it.value.getLong("at") > KEEP_MS }
        return kept.values.toList()
    }

    /** Un vecin care trimite prea mult e ignorat puțin; SOS-ul trece oricum. */
    private fun allowed(peer: String, kind: String): Boolean {
        if (PRIORITY[kind] == 0) return true
        val times = rate.getOrPut(peer) { ArrayDeque() }
        while (times.isNotEmpty() && now() - times.first() > 10_000) times.removeFirst()
        if (times.size >= RATE) return false
        times.addLast(now())
        return true
    }
}
