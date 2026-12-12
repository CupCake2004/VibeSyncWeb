package app.vibesync

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** O rețea de telefoane virtuale: fiecare vede doar vecinii lui. */
class MeshRouterTest {
    private var time = 1_000_000L
    private inner class Phone(val name: String) {
        val router = MeshRouter { time }
        val inbox = mutableListOf<JSONObject>()
        val near = mutableMapOf<String, Phone>()
        val queue = ArrayDeque<Pair<Phone, String>>()
        val link = object : MeshRouter.Link {
            override fun send(peer: String, text: String) { near[peer]?.let { wire.addLast(Triple(this@Phone, it, text)) } }
            override fun deliver(packet: JSONObject) { inbox += packet }
        }
        fun publish(id: String, kind: String, text: String = "") = router.publish(id.padEnd(32, '0'), kind, JSONObject().put("x", text), link)
    }
    private val wire = ArrayDeque<Triple<Phone, Phone, String>>()
    private var sent = 0
    private fun flush() { while (wire.isNotEmpty()) { val (from, to, text) = wire.removeFirst(); sent++; to.router.received(from.name, text, to.link) } }
    private fun join(a: Phone, b: Phone) { a.near[b.name] = b; b.near[a.name] = a; a.router.connected(b.name, a.link); b.router.connected(a.name, b.link); flush() }
    private fun part(a: Phone, b: Phone) { a.near -= b.name; b.near -= a.name; a.router.disconnected(b.name); b.router.disconnected(a.name) }
    private fun chain(count: Int) = List(count) { Phone("p$it") }.also { for (i in 1 until count) join(it[i - 1], it[i]) }

    @Test fun messageHopsAtMostSixPhones() {
        val phones = chain(9)
        phones[0].publish("a1", "chat"); flush()
        assertEquals(listOf(0, 1, 1, 1, 1, 1, 1, 0, 0), phones.map { it.inbox.size })
    }
    @Test fun everyPhoneGetsItOnceEvenWithLoops() {
        val phones = chain(6)
        join(phones[0], phones[5]); join(phones[1], phones[4]); join(phones[0], phones[3])
        phones[2].publish("b2", "chat"); flush()
        assertEquals(listOf(1, 1, 0, 1, 1, 1), phones.map { it.inbox.size })
    }
    @Test fun latecomerGetsSosFirst() {
        val (a, b) = List(2) { Phone("q$it") }
        a.publish("c1", "chat"); a.publish("c2", "bill"); a.publish("c3", "sos"); a.publish("c4", "where")
        join(a, b)
        assertEquals(listOf("sos", "chat", "bill"), b.inbox.map { it.getString("k") })
    }
    @Test fun messageIsCarriedBetweenGroupsThatNeverMeet() {
        val (a, courier, c) = List(3) { Phone("r$it") }
        join(a, courier); a.publish("d1", "sos"); flush(); part(a, courier)
        time += 5 * 60_000
        join(courier, c)
        assertEquals(1, c.inbox.size)
    }
    @Test fun oldMessagesAreForgotten() {
        val (a, b) = List(2) { Phone("s$it") }
        a.publish("e1", "sos"); time += MeshRouter.KEEP_MS + 1; join(a, b)
        assertEquals(0, b.inbox.size)
    }
    @Test fun badPacketsAreDropped() {
        val a = Phone("t")
        a.router.connected("x", a.link)
        for (text in listOf("nu e json", "{}", "{\"id\":\"scurt\",\"k\":\"chat\",\"t\":3,\"d\":{}}", "{\"id\":\"${"a".repeat(32)}\",\"k\":\"altceva\",\"t\":3,\"d\":{}}")) a.router.received("x", text, a.link)
        assertEquals(0, a.inbox.size)
        assertFalse(a.publish("f1", "chat", "x".repeat(40_000)))
    }
    @Test fun floodIsLimitedButSosPasses() {
        val a = Phone("u")
        a.router.connected("x", a.link)
        fun packet(i: Int, kind: String) = JSONObject().put("id", "%032x".format(i)).put("k", kind).put("t", 3).put("at", time).put("d", JSONObject()).toString()
        repeat(300) { a.router.received("x", packet(it, "chat"), a.link) }
        assertTrue(a.inbox.size <= 80)
        a.router.received("x", packet(999, "sos"), a.link)
        assertEquals("sos", a.inbox.last().getString("k"))
    }
}
