package com.luminatv.app.data.server

import fi.iki.elonen.NanoHTTPD
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.Inet4Address
import java.net.NetworkInterface

sealed interface OnboardingSubmission {
    data class M3u(
        val name: String,
        val m3uUrl: String,
        val epgUrl: String
    ) : OnboardingSubmission

    data class Xtream(
        val name: String,
        val serverUrl: String,
        val username: String,
        val password: String
    ) : OnboardingSubmission
}

@Serializable
private data class PlaylistPayloadDto(
    val mode: String = "m3u",
    val name: String = "",
    val m3uUrl: String = "",
    val epgUrl: String = "",
    val serverUrl: String = "",
    val username: String = "",
    val password: String = ""
)

class LocalOnboardingServer(
    port: Int = DEFAULT_PORT
) : NanoHTTPD(port) {

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val _submissions = MutableSharedFlow<OnboardingSubmission>(extraBufferCapacity = 8)
    val submissions: SharedFlow<OnboardingSubmission> = _submissions.asSharedFlow()

    fun onboardingUrl(): String {
        val ip = resolveLocalIpAddress()
        return "http://$ip:$listeningPort"
    }

    override fun serve(session: IHTTPSession): Response {
        val uri = session.uri ?: "/"
        return when {
            session.method == Method.GET && uri == "/" -> {
                newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", MOBILE_HTML_PAGE)
            }

            session.method == Method.POST && uri == "/api/playlist" -> {
                handlePlaylistPost(session)
            }

            else -> {
                newFixedLengthResponse(Response.Status.NOT_FOUND, "application/json", """{"ok":false,"message":"Not found"}""")
            }
        }
    }

    private fun handlePlaylistPost(session: IHTTPSession): Response {
        val bodyMap = HashMap<String, String>()
        runCatching { session.parseBody(bodyMap) }
            .onFailure { err ->
                return jsonError(Response.Status.BAD_REQUEST, "Invalid request body: ${err.localizedMessage ?: "parse error"}")
            }

        val rawPost = bodyMap["postData"].orEmpty().trim()
        val payload = if (rawPost.startsWith("{")) {
            runCatching { json.decodeFromString<PlaylistPayloadDto>(rawPost) }
                .getOrElse { return jsonError(Response.Status.BAD_REQUEST, "Malformed JSON payload.") }
        } else {
            val params = session.parameters
            PlaylistPayloadDto(
                mode = params["mode"]?.firstOrNull().orEmpty().ifBlank { "m3u" },
                name = params["name"]?.firstOrNull().orEmpty(),
                m3uUrl = params["m3uUrl"]?.firstOrNull().orEmpty(),
                epgUrl = params["epgUrl"]?.firstOrNull().orEmpty(),
                serverUrl = params["serverUrl"]?.firstOrNull().orEmpty(),
                username = params["username"]?.firstOrNull().orEmpty(),
                password = params["password"]?.firstOrNull().orEmpty()
            )
        }

        val submission = when (payload.mode.lowercase()) {
            "xtream" -> {
                if (payload.serverUrl.isBlank() || payload.username.isBlank() || payload.password.isBlank()) {
                    return jsonError(Response.Status.BAD_REQUEST, "Server URL, username, and password are required.")
                }
                OnboardingSubmission.Xtream(
                    name = payload.name.trim().ifEmpty { "Xtream IPTV" },
                    serverUrl = payload.serverUrl.trim(),
                    username = payload.username.trim(),
                    password = payload.password
                )
            }

            else -> {
                if (payload.m3uUrl.isBlank()) {
                    return jsonError(Response.Status.BAD_REQUEST, "M3U playlist URL is required.")
                }
                OnboardingSubmission.M3u(
                    name = payload.name.trim().ifEmpty { "My IPTV Playlist" },
                    m3uUrl = payload.m3uUrl.trim(),
                    epgUrl = payload.epgUrl.trim()
                )
            }
        }

        _submissions.tryEmit(submission)
        return newFixedLengthResponse(
            Response.Status.OK,
            "application/json",
            """{"ok":true,"message":"Sent to LuminaTV! Importing channels now."}"""
        )
    }

    private fun jsonError(status: Response.Status, message: String): Response {
        val safeMsg = message.replace("\"", "'")
        return newFixedLengthResponse(status, "application/json", """{"ok":false,"message":"$safeMsg"}""")
    }

    companion object {
        const val DEFAULT_PORT = 8787

        fun startAvailable(preferredPort: Int = DEFAULT_PORT): LocalOnboardingServer {
            if (preferredPort == 0) {
                return LocalOnboardingServer(0).apply { start(SOCKET_READ_TIMEOUT, false) }
            }
            var lastError: Throwable? = null
            for (port in preferredPort..(preferredPort + 8)) {
                try {
                    return LocalOnboardingServer(port).apply { start(SOCKET_READ_TIMEOUT, false) }
                } catch (t: Throwable) {
                    lastError = t
                }
            }
            throw IllegalStateException("Unable to bind onboarding server port", lastError)
        }

        fun resolveLocalIpAddress(): String {
            return runCatching {
                val interfaces = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
                val candidates = interfaces
                    .filter { it.isUp && !it.isLoopback && !it.isVirtual }
                    .flatMap { it.inetAddresses.toList() }
                    .filterIsInstance<Inet4Address>()
                    .filter { !it.isLoopbackAddress }

                candidates.firstOrNull { it.isSiteLocalAddress }?.hostAddress
                    ?: candidates.firstOrNull()?.hostAddress
                    ?: "127.0.0.1"
            }.getOrDefault("127.0.0.1")
        }

        private val MOBILE_HTML_PAGE = """
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1">
              <title>LuminaTV Setup</title>
              <style>
                :root { color-scheme: dark; }
                body {
                  margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                  background: radial-gradient(circle at top, #172038, #0B0D12 70%);
                  color: #F8FAFC; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px;
                }
                .card {
                  width: 100%; max-width: 440px; background: rgba(20, 24, 34, 0.88);
                  border: 1px solid rgba(255,255,255,0.14); border-radius: 18px; padding: 24px;
                  box-shadow: 0 24px 60px rgba(0,0,0,0.55);
                }
                h1 { margin: 0 0 6px; font-size: 24px; }
                p { margin: 0 0 18px; color: #94A3B8; font-size: 14px; }
                .tabs { display: flex; gap: 10px; margin-bottom: 18px; }
                .tab {
                  flex: 1; padding: 11px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14);
                  background: #141822; color: #CBD5E1; font-weight: 600; cursor: pointer;
                }
                .tab.active { background: #3B82F6; color: #FFF; border-color: #3B82F6; }
                label { display: block; font-size: 12px; color: #94A3B8; margin: 12px 0 6px; font-weight: 600; }
                input {
                  width: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: 12px;
                  border: 1px solid rgba(255,255,255,0.16); background: #0B0D12; color: #F8FAFC; font-size: 15px;
                }
                button.submit {
                  width: 100%; margin-top: 20px; padding: 14px; border-radius: 12px; border: none;
                  background: #3B82F6; color: #FFF; font-size: 16px; font-weight: 700; cursor: pointer;
                }
                .status { margin-top: 14px; font-size: 14px; font-weight: 600; min-height: 20px; }
                .ok { color: #22C55E; }
                .err { color: #EF4444; }
              </style>
            </head>
            <body>
              <div class="card">
                <h1>LuminaTV</h1>
                <p>Send your IPTV playlist straight to your TV.</p>
                <div class="tabs">
                  <button class="tab active" id="tabM3u" onclick="setMode('m3u')">M3U URL</button>
                  <button class="tab" id="tabXtream" onclick="setMode('xtream')">Xtream Codes</button>
                </div>
                <label>Playlist Name</label>
                <input id="name" placeholder="Living Room TV" value="Living Room TV">
                <div id="m3uFields">
                  <label>M3U / M3U8 URL</label>
                  <input id="m3uUrl" type="url" placeholder="https://provider.example/playlist.m3u8">
                  <label>XMLTV EPG URL (Optional)</label>
                  <input id="epgUrl" type="url" placeholder="https://provider.example/epg.xml.gz">
                </div>
                <div id="xtreamFields" style="display:none">
                  <label>Server URL</label>
                  <input id="serverUrl" type="url" placeholder="http://server.example:8080">
                  <label>Username</label>
                  <input id="username" placeholder="username">
                  <label>Password</label>
                  <input id="password" type="password" placeholder="password">
                </div>
                <button class="submit" onclick="send()">Send to TV</button>
                <div id="status" class="status"></div>
              </div>
              <script>
                let mode = 'm3u';
                function setMode(m) {
                  mode = m;
                  document.getElementById('tabM3u').classList.toggle('active', m === 'm3u');
                  document.getElementById('tabXtream').classList.toggle('active', m === 'xtream');
                  document.getElementById('m3uFields').style.display = m === 'm3u' ? 'block' : 'none';
                  document.getElementById('xtreamFields').style.display = m === 'xtream' ? 'block' : 'none';
                }
                async function send() {
                  const status = document.getElementById('status');
                  status.textContent = 'Sending to TV...';
                  status.className = 'status';
                  const body = {
                    mode,
                    name: document.getElementById('name').value,
                    m3uUrl: document.getElementById('m3uUrl').value,
                    epgUrl: document.getElementById('epgUrl').value,
                    serverUrl: document.getElementById('serverUrl').value,
                    username: document.getElementById('username').value,
                    password: document.getElementById('password').value
                  };
                  try {
                    const res = await fetch('/api/playlist', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body)
                    });
                    const data = await res.json();
                    status.textContent = data.message;
                    status.className = 'status ' + (data.ok ? 'ok' : 'err');
                  } catch (e) {
                    status.textContent = 'Connection error: ' + e;
                    status.className = 'status err';
                  }
                }
              </script>
            </body>
            </html>
        """.trimIndent()
    }
}
