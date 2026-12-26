package com.nifty50ops.watch.agent

import android.content.Context
import java.io.File

/**
 * Local persistence for Paper Twin sessions at `files/paper/<day>.json`.
 * Replay days are practice and must NEVER be written here.
 */
object PaperTwinStore {
    private fun dir(ctx: Context) = File(ctx.filesDir, "paper").apply { mkdirs() }
    private fun file(ctx: Context, day: String) = File(dir(ctx), "$day.json")

    @Synchronized
    fun save(ctx: Context, session: PaperSession) {
        runCatching {
            file(ctx, session.day).writeText(PaperTwin.toJson(session).toString())
        }
    }

    fun load(ctx: Context, day: String): PaperSession? {
        val f = file(ctx, day)
        if (!f.exists()) return null
        return runCatching { PaperTwin.parseJsonString(f.readText(), source = "phone") }.getOrNull()
    }

    fun loadAll(ctx: Context): List<PaperSession> {
        val files = dir(ctx).listFiles()?.filter { it.isFile && it.name.endsWith(".json") } ?: return emptyList()
        return files.mapNotNull { f ->
            runCatching { PaperTwin.parseJsonString(f.readText(), source = "phone") }.getOrNull()
        }.sortedByDescending { it.day }
    }
}
