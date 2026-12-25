package com.nifty50ops.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Mono
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import android.content.Context

/**
 * "From the Mac" screen: shows reports (premarket, eod, journal) fetched from the sync hub.
 * Reports are markdown and JSON, displayed as readable text.
 */
@Composable
fun FromTheMacScreen(ctx: Context) {
    val premktReport = remember { mutableStateOf<JsonObject?>(null) }
    val eodReport = remember { mutableStateOf<JsonObject?>(null) }
    val journalReport = remember { mutableStateOf<JsonObject?>(null) }
    val loading = remember { mutableStateOf(true) }
    val error = remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        loading.value = true
        error.value = null
        try {
            withContext(Dispatchers.IO) {
                premktReport.value = Sync.getReport(ctx, "premarket")
                eodReport.value = Sync.getReport(ctx, "eod")
                journalReport.value = Sync.getReport(ctx, "journal")
            }
        } catch (e: Exception) {
            error.value = e.message ?: "Unknown error"
        } finally {
            loading.value = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
    ) {
        if (loading.value) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = Ink.done)
            }
        } else if (error.value != null) {
            Text(
                "⚠ ${error.value}",
                style = MaterialTheme.typography.bodySmall,
                color = Ink.stop,
                modifier = Modifier.padding(16.dp)
            )
        } else {
            if (premktReport.value != null) {
                ReportCard("Pre-market", premktReport.value!!, "premarket", ctx)
            }
            if (eodReport.value != null) {
                ReportCard("End of Day", eodReport.value!!, "eod", ctx)
            }
            if (journalReport.value != null) {
                ReportCard("Journal", journalReport.value!!, "journal", ctx)
            }
            if (premktReport.value == null && eodReport.value == null && journalReport.value == null) {
                Text(
                    "No reports yet. The Mac will share them once available.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Ink.muted
                )
            }
        }
    }
}

@Composable
private fun ReportCard(title: String, report: JsonObject, name: String?, ctx: Context?) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .background(Ink.surface2, RoundedCornerShape(12.dp))
            .padding(16.dp)
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = Ink.text,
            modifier = Modifier.padding(bottom = 4.dp)
        )
        val day = report["day"]?.jsonPrimitive?.content
        val at = report["at"]?.jsonPrimitive?.content
        if (day != null || at != null) {
            Text(
                text = listOfNotNull(day, at).joinToString(" "),
                style = MaterialTheme.typography.labelSmall,
                color = Ink.muted,
                modifier = Modifier.padding(bottom = 8.dp)
            )
        }
        val contentType = report["contentType"]?.jsonPrimitive?.content
        val body = report["body"]?.jsonPrimitive?.content ?: ""
        when {
            contentType?.contains("markdown") == true -> {
                // render markdown as plain text with simple formatting
                ReportMarkdownContent(body)
            }
            contentType?.contains("json") == true -> {
                // render JSON as key-value list
                ReportJsonContent(body)
            }
            else -> {
                Text(
                    text = body,
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.text,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }
}

@Composable
private fun ReportMarkdownContent(markdown: String) {
    val lines = markdown.lines()
    Column {
        for (line in lines) {
            if (line.isBlank()) {
                // empty line = small gap
                Text(text = "", modifier = Modifier.padding(top = 4.dp))
            } else if (line.startsWith("# ")) {
                Text(
                    text = line.drop(2),
                    style = MaterialTheme.typography.titleSmall,
                    color = Ink.go,
                    modifier = Modifier.padding(top = 8.dp, bottom = 4.dp)
                )
            } else if (line.startsWith("## ")) {
                Text(
                    text = line.drop(3),
                    style = MaterialTheme.typography.labelMedium,
                    color = Ink.done,
                    modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)
                )
            } else if (line.startsWith("|") || line.startsWith("-")) {
                // table line = monospace
                Text(
                    text = line,
                    style = Mono.copy(fontSize = 10.sp),
                    color = Ink.muted
                )
            } else {
                Text(
                    text = line,
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.text,
                    modifier = Modifier.padding(vertical = 2.dp)
                )
            }
        }
    }
}

@Composable
private fun ReportJsonContent(json: String) {
    // parse JSON and display as key-value pairs
    val lines = json.lines()
    Column {
        for (line in lines) {
            if (line.trim().isEmpty()) continue
            Text(
                text = line,
                style = Mono.copy(fontSize = 10.sp),
                color = Ink.muted
            )
        }
    }
}
