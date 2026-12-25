package com.nifty50ops.watch.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** App settings (SharedPreferences), observable. */
object Prefs {
    const val DEFAULT_WEB = "https://fyers-nifty50-live.vercel.app"
    private const val FILE = "settings"

    data class Settings(
        val focusMode: Boolean = true,
        val webBase: String = DEFAULT_WEB,
        val autoStartNineAm: Boolean = true
    )

    private val _s = MutableStateFlow(Settings())
    val settings: StateFlow<Settings> = _s.asStateFlow()
    private var loaded = false

    fun load(ctx: Context) {
        if (loaded) return
        val p = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        _s.value = Settings(
            focusMode = p.getBoolean("focusMode", true),
            webBase = p.getString("webBase", DEFAULT_WEB) ?: DEFAULT_WEB,
            autoStartNineAm = p.getBoolean("autoStartNineAm", true)
        )
        loaded = true
    }

    fun update(ctx: Context, f: (Settings) -> Settings) {
        val n = f(_s.value)
        _s.value = n
        ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putBoolean("focusMode", n.focusMode)
            .putString("webBase", n.webBase)
            .putBoolean("autoStartNineAm", n.autoStartNineAm)
            .apply()
    }
}
