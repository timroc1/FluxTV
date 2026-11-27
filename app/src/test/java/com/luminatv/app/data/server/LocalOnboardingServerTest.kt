package com.luminatv.app.data.server

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.HttpURLConnection
import java.net.URL

@OptIn(ExperimentalCoroutinesApi::class)
class LocalOnboardingServerTest {

    @Test
    fun servesMobileFormAndAcceptsM3uAndXtreamJsonSubmissions() = runTest {
        val server = LocalOnboardingServer.startAvailable(preferredPort = 0)
        val received = mutableListOf<OnboardingSubmission>()
        val collectJob = launch(UnconfinedTestDispatcher(testScheduler)) {
            server.submissions.collect { received.add(it) }
        }

        try {
            val baseUrl = "http://127.0.0.1:${server.listeningPort}"

            // 1. GET / serves mobile HTML form
            val getConn = (URL("$baseUrl/").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
            }
            assertEquals(200, getConn.responseCode)
            val html = getConn.inputStream.bufferedReader().readText()
            assertTrue(html.contains("LuminaTV"))
            assertTrue(html.contains("/api/playlist"))
            getConn.disconnect()

            // 2. POST M3U payload
            val m3uBody = """{"mode":"m3u","name":"Bedroom TV","m3uUrl":"https://iptv.example.com/list.m3u8","epgUrl":"https://iptv.example.com/epg.xml"}"""
            val (m3uStatus, m3uResp) = postJson("$baseUrl/api/playlist", m3uBody)
            assertEquals(200, m3uStatus)
            assertTrue(m3uResp.contains(""""ok":true"""))

            // 3. POST Xtream payload
            val xtreamBody = """{"mode":"xtream","name":"Sports Box","serverUrl":"http://panel.example:8080","username":"tim","password":"pw"}"""
            val (xtStatus, xtResp) = postJson("$baseUrl/api/playlist", xtreamBody)
            assertEquals(200, xtStatus)
            assertTrue(xtResp.contains(""""ok":true"""))

            // 4. Invalid empty M3U payload returns 400
            val (badStatus, _) = postJson("$baseUrl/api/playlist", """{"mode":"m3u","name":"Bad","m3uUrl":""}""")
            assertEquals(400, badStatus)

            assertEquals(2, received.size)
            assertEquals(
                OnboardingSubmission.M3u("Bedroom TV", "https://iptv.example.com/list.m3u8", "https://iptv.example.com/epg.xml"),
                received[0]
            )
            assertEquals(
                OnboardingSubmission.Xtream("Sports Box", "http://panel.example:8080", "tim", "pw"),
                received[1]
            )
        } finally {
            collectJob.cancel()
            server.stop()
        }
    }

    private fun postJson(url: String, jsonBody: String): Pair<Int, String> {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
        }
        conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
        val status = conn.responseCode
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.readText().orEmpty()
        conn.disconnect()
        return status to text
    }
}
