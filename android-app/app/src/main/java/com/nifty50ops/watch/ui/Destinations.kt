package com.nifty50ops.watch.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CandlestickChart
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.EditNote
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Login
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.Timeline
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.ui.graphics.vector.ImageVector

/**
 * Every screen in the drawer. Native screens are the ones that must be exact and work in the
 * background; the rest are the web app's screens (WebView, ?embed=1&view=<webView>).
 *
 * gated = covered by Focus mode until today's GO is taken or missed.
 * needsMac = calls endpoints that only the Mac's local server has (/api/ops, /api/journal,
 * /api/kill, /api/vision...): limited from the phone unless the Mac is reachable.
 */
enum class Group(val title: String) { TRADE("TRADE"), MARKET("MARKET"), RESEARCH("RESEARCH"), SYSTEM("SYSTEM") }

sealed class Dest(val id: String, val label: String, val icon: ImageVector, val group: Group, val gated: Boolean = false, val needsMac: Boolean = false) {
    // native
    data object Decision : Dest("decision", "Decision", Icons.Filled.Bolt, Group.TRADE)
    data object Today : Dest("today", "Today", Icons.Filled.Timeline, Group.TRADE)
    data object Replay : Dest("replay", "Replay a day", Icons.Filled.Replay, Group.RESEARCH, gated = true)
    data object AppSettings : Dest("appsettings", "App settings", Icons.Filled.Tune, Group.SYSTEM)
    data object Ready : Dest("ready", "Watch setup", Icons.Filled.NotificationsActive, Group.TRADE)
    data object Login : Dest("login", "Paytm login", Icons.Filled.Login, Group.SYSTEM)
    /** Native Manual (2026-12-25): the web Manual tab from the phone's own feed. */
    data object ManualNative : Dest("manual-native", "Manual", Icons.Filled.EditNote, Group.TRADE)
    /** v1.2 autonomous agent screen: self-check + brief / go / review / health reports. */
    data object Agent : Dest("agent", "Agent", Icons.Filled.SmartToy, Group.TRADE)
    /** Trades screen: every trade from Entered to exit, live and in history. */
    data object Trades : Dest("trades", "Trades", Icons.AutoMirrored.Filled.ReceiptLong, Group.TRADE)
    /** v1.2 paper twin screen: today's system vs you + 10-session scoreboard. */
    data object PaperTwin : Dest("paper-twin", "Paper twin", Icons.Filled.Science, Group.TRADE)
    /** Journal form, reachable from the drawer, Manual, and Trades history. */
    data object Journal : Dest("journal", "Journal", Icons.AutoMirrored.Filled.MenuBook, Group.TRADE)
    data object FromTheMac : Dest("from-mac", "From the Mac", Icons.Filled.Computer, Group.RESEARCH)

    // web
    class Web(id: String, label: String, icon: ImageVector, group: Group, val view: String, gated: Boolean = false, needsMac: Boolean = false) :
        Dest(id, label, icon, group, gated, needsMac)

    companion object {
        val Manual = Web("manual", "Manual (web)", Icons.Filled.Language, Group.SYSTEM, "manual", needsMac = true)
        val Cockpit = Web("summary", "Cockpit", Icons.Filled.Dashboard, Group.MARKET, "summary", gated = true)
        val Stocks = Web("stocks", "Stocks", Icons.Filled.List, Group.MARKET, "stocks", gated = true)
        val Options = Web("options", "Options", Icons.Filled.CandlestickChart, Group.MARKET, "options", gated = true)
        val History = Web("history", "History", Icons.Filled.History, Group.MARKET, "history", gated = true)
        val PreMarket = Web("premarket", "Pre-market", Icons.Filled.WbSunny, Group.RESEARCH, "premarket", gated = true, needsMac = true)
        val Ai = Web("ai", "AI Lab", Icons.Filled.AutoAwesome, Group.RESEARCH, "ai", gated = true)
        val Vision = Web("vision", "Vision", Icons.Filled.Visibility, Group.RESEARCH, "vision", gated = true, needsMac = true)
        val Paper = Web("paper", "Paper", Icons.Filled.Assessment, Group.RESEARCH, "paper", gated = true)
        val AutoTrade = Web("autotrade", "AutoTrade", Icons.Filled.Layers, Group.SYSTEM, "autotrade", gated = true, needsMac = true)
        val Ops = Web("ops", "Nifty50Ops", Icons.Filled.Hub, Group.SYSTEM, "ops", needsMac = true)
        val WebSettings = Web("settings", "Web settings", Icons.Filled.Settings, Group.SYSTEM, "settings")

        // lazy: Dest's companion is initialised while the Decision/Today objects are still being
        // created, so an eager list held null for them (crash on start, 2026-12-25)
        val all: List<Dest> by lazy { listOf(
            Decision, Agent, Trades, PaperTwin, Today, Ready, ManualNative, Journal, FromTheMac,
            Cockpit, Stocks, Options, History,
            PreMarket, Ai, Vision, Paper, Replay,
            AutoTrade, Ops, Manual, WebSettings, AppSettings
        ) }
        fun byId(id: String) = all.firstOrNull { it.id == id } ?: listOf(Login).firstOrNull { it.id == id } ?: Decision
    }
}
