package com.luminatv.app.data.parser

import com.luminatv.app.model.EpgProgram
import org.xml.sax.Attributes
import org.xml.sax.helpers.DefaultHandler
import java.io.BufferedInputStream
import java.io.InputStream
import java.io.PushbackInputStream
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.zip.GZIPInputStream
import javax.xml.parsers.SAXParserFactory

object XmltvParser {

    private val basicFormatter = DateTimeFormatter.ofPattern("yyyyMMddHHmmss")

    fun parse(
        inputStream: InputStream,
        batchSize: Int = 1_000,
        onBatch: (List<EpgProgram>) -> Unit
    ): Int {
        val unwrapped = unwrapPossibleGzip(inputStream)
        val buffer = ArrayList<EpgProgram>(batchSize)
        var totalInserted = 0

        val saxFactory = SAXParserFactory.newInstance().apply {
            isNamespaceAware = false
        }
        val parser = saxFactory.newSAXParser()

        val handler = object : DefaultHandler() {
            private var inProgramme = false
            private var currentChannel = ""
            private var currentStartMs = 0L
            private var currentEndMs = 0L
            private var currentTag = ""
            private val textBuf = StringBuilder()
            private var title = ""
            private var desc = ""
            private var category = ""
            private var counter = 0

            override fun startElement(uri: String?, localName: String?, qName: String?, attributes: Attributes?) {
                val tag = (qName ?: localName ?: "").lowercase()
                currentTag = tag
                textBuf.setLength(0)

                if (tag == "programme" && attributes != null) {
                    inProgramme = true
                    currentChannel = attributes.getValue("channel")?.trim().orEmpty()
                    currentStartMs = parseXmltvTimestamp(attributes.getValue("start"))
                    currentEndMs = parseXmltvTimestamp(attributes.getValue("stop"))
                    title = ""
                    desc = ""
                    category = ""
                }
            }

            override fun characters(ch: CharArray?, start: Int, length: Int) {
                if (inProgramme && ch != null && length > 0) {
                    textBuf.append(ch, start, length)
                }
            }

            override fun endElement(uri: String?, localName: String?, qName: String?) {
                if (!inProgramme) return
                val tag = (qName ?: localName ?: "").lowercase()
                val text = textBuf.toString().trim()

                when (tag) {
                    "title" -> if (title.isEmpty() && text.isNotEmpty()) title = text
                    "desc" -> if (desc.isEmpty() && text.isNotEmpty()) desc = text
                    "category" -> if (category.isEmpty() && text.isNotEmpty()) category = text
                    "programme" -> {
                        inProgramme = false
                        if (currentChannel.isNotEmpty() && currentStartMs > 0L && currentEndMs > currentStartMs) {
                            counter++
                            buffer.add(
                                EpgProgram(
                                    id = "${currentChannel}_${currentStartMs}_$counter",
                                    epgChannelId = currentChannel,
                                    title = title.ifEmpty { "Scheduled Program" },
                                    description = desc,
                                    startTimeEpochMs = currentStartMs,
                                    endTimeEpochMs = currentEndMs,
                                    category = category
                                )
                            )
                            if (buffer.size >= batchSize) {
                                onBatch(buffer.toList())
                                totalInserted += buffer.size
                                buffer.clear()
                            }
                        }
                    }
                }
                currentTag = ""
            }
        }

        unwrapped.use { stream ->
            parser.parse(BufferedInputStream(stream, 32 * 1024), handler)
        }

        if (buffer.isNotEmpty()) {
            onBatch(buffer.toList())
            totalInserted += buffer.size
            buffer.clear()
        }

        return totalInserted
    }

    private fun unwrapPossibleGzip(input: InputStream): InputStream {
        val pb = PushbackInputStream(input, 2)
        val header = ByteArray(2)
        val len = pb.read(header)
        if (len > 0) {
            pb.unread(header, 0, len)
        }
        return if (len == 2 && header[0] == 0x1F.toByte() && header[1] == 0x8B.toByte()) {
            GZIPInputStream(pb)
        } else {
            pb
        }
    }

    /**
     * Parses XMLTV timestamps like:
     * - "20261126183000 +0000"
     * - "20261126183000 -0500"
     * - "20261126183000 +02:00"
     * - "20261126183000"
     */
    fun parseXmltvTimestamp(raw: String?): Long {
        if (raw.isNullOrBlank()) return 0L
        val trimmed = raw.trim()
        val parts = trimmed.split(Regex("""\s+"""), limit = 2)
        val dateDigits = parts[0].take(14)
        if (dateDigits.length < 14) return 0L

        return runCatching {
            val ldt = LocalDateTime.parse(dateDigits, basicFormatter)
            val offset = if (parts.size > 1) {
                parseZoneOffset(parts[1].trim())
            } else {
                ZoneOffset.UTC
            }
            OffsetDateTime.of(ldt, offset).toInstant().toEpochMilli()
        }.getOrDefault(0L)
    }

    private fun parseZoneOffset(rawOffset: String): ZoneOffset {
        val normalized = when {
            rawOffset.equals("Z", ignoreCase = true) || rawOffset.equals("UTC", ignoreCase = true) -> "Z"
            rawOffset.matches(Regex("""[+-]\d{4}""")) -> rawOffset.substring(0, 3) + ":" + rawOffset.substring(3, 5)
            rawOffset.matches(Regex("""[+-]\d{2}:\d{2}""")) -> rawOffset
            else -> "Z"
        }
        return runCatching { ZoneOffset.of(normalized) }.getOrDefault(ZoneOffset.UTC)
    }
}
