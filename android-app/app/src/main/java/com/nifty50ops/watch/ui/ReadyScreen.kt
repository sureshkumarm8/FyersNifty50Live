package com.nifty50ops.watch.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.nifty50ops.watch.Notifier
import com.nifty50ops.watch.WatchService
import com.nifty50ops.watch.agent.DayRunner
import com.nifty50ops.watch.agent.SelfCheckCollector
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.LiveFeed
import com.nifty50ops.watch.data.Options
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.ui.theme.Ink
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * READY CHECK — everything the watcher needs, in order, each with a one-tap fix:
 * Paytm login → notifications → full-screen alarm → battery unrestricted → HyperOS autostart →
 * test alarm → start watching.
 */
@Composable
fun ReadyScreen(onLogin: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tick by remember { mutableIntStateOf(0) } // re-read permission states when we come back
    LaunchedEffect(Unit) { while (true) { delay(1_500); tick++ } }
    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { tick++ }
    var feedTest by remember { mutableStateOf<String?>(null) }
    val prefs = ctx.getSharedPreferences("ready", Context.MODE_PRIVATE)
    var autostartDone by remember { mutableStateOf(prefs.getBoolean("autostart", false)) }

    @Suppress("UNUSED_VARIABLE") val t = tick
    val settings by Prefs.settings.collectAsState()
    val loggedIn = Paytm.loggedInToday()
    val notif = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    val fullScreen = Notifier.canFullScreen(ctx)
    val battery = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(ctx.packageName)
    val exactAlarms = SelfCheckCollector.canScheduleExactAlarms(ctx)
    val running = WatchService.running
    val alarmsOn = notif && Notifier.alarmsAllowed(ctx)
    val dnd = Notifier.ringsThroughDnd(ctx)
    val xiaomi = Build.MANUFACTURER.lowercase().let { m -> listOf("xiaomi", "redmi", "poco").any { it in m } }
    var testMsg by remember { mutableStateOf<String?>(null) }
    var n = 1

    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Do these once; then each morning only the Paytm login.", style = MaterialTheme.typography.bodyMedium, color = Ink.muted)

        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Ink.surface).border(1.dp, Ink.line, RoundedCornerShape(16.dp)).padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text("Start watching automatically at 09:00", style = MaterialTheme.typography.titleMedium, color = Ink.text)
                Text(
                    if (exactAlarms) "Starts WatchService on NSE trading days if logged in; otherwise notifies you to log in."
                    else "Exact alarm permission off — falls back to approximate timing until allowed below.",
                    style = MaterialTheme.typography.bodySmall, color = Ink.muted
                )
            }
            Spacer(Modifier.width(12.dp))
            Switch(
                checked = settings.autoStartNineAm,
                onCheckedChange = { on ->
                    Prefs.update(ctx) { it.copy(autoStartNineAm = on) }
                    DayRunner.syncSchedule(ctx)
                },
                colors = SwitchDefaults.colors(checkedTrackColor = Ink.go)
            )
        }

        Step(n++, "Paytm login (today)", if (loggedIn) "Logged in at ${istClock(Paytm.session!!.savedAt)} · read-only token" else if (Paytm.expired) "Expired — log in again" else "You type the OTP on Paytm's own page", loggedIn, if (loggedIn) "Again" else "Log in", onClick = onLogin)
        Step(n++, "Notifications", if (alarmsOn) "Allowed" else if (notif) "Turned off in the phone's settings: the GO alarm can't ring" else "Needed for the GO alarm", alarmsOn, "Allow") {
            if (Build.VERSION.SDK_INT >= 33 && !notif) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            else ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName))
        }
        Step(n++, "Alarm over the lock screen", if (fullScreen) "Allowed" else "Lets the GO page open on a locked phone", fullScreen, "Allow") {
            if (Build.VERSION.SDK_INT >= 34) ctx.startActivity(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${ctx.packageName}")))
        }
        Step(n++, "Rings through Do Not Disturb", if (Notifier.dndAccess(ctx)) "Allowed: the GO alarm rings even in Do Not Disturb" else if (dnd) "OK now (Do Not Disturb lets alarms through). Allow to be sure." else "Do Not Disturb would silence the GO alarm", if (Notifier.dndAccess(ctx)) true else if (dnd) null else false, "Allow") {
            ctx.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        }
        Step(n++, "Exact alarms (09:00 runner)", if (exactAlarms) "Allowed" else "Needed to start watching right at 09:00 IST", exactAlarms, "Allow") {
            SelfCheckCollector.openExactAlarmSettings(ctx)
        }
        Step(n++, "Battery: no restrictions", if (battery) "Unrestricted" else "Otherwise the phone pauses the watcher", battery, "Fix") {
            @SuppressLint("BatteryLife")
            val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
            ctx.startActivity(i)
        }
        if (xiaomi) Step(n++, "HyperOS: Autostart on", if (autostartDone) "Marked done" else "Xiaomi stops apps without it. Turn Autostart on for Nifty50 Watch, then come back.", autostartDone, "Open") {
            openAutostart(ctx); prefs.edit().putBoolean("autostart", true).apply(); autostartDone = true
        }
        Step(n++, "Test the GO alarm", testMsg ?: if (alarmsOn) "Rings in 5 s. Lock the phone now to see it over the lock screen." else "Allow notifications first: without them the alarm can't ring.", null, "Test") {
            if (!alarmsOn) {
                testMsg = "Can't ring: notifications are off. Allow them above, then test again."
                if (Build.VERSION.SDK_INT >= 33 && !notif) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                return@Step
            }
            testMsg = "Ringing in 5 s…"
            scope.launch {
                delay(5_000)
                Notifier.testAlarm(ctx)
                testMsg = "Rang at ${istClock(Clock.now())}. Didn't hear it? Check the alarm volume."
            }
        }
        Step(n++, "Test the live feed", feedTest ?: if (loggedIn) "One reading from Paytm now" else "Log in first", null, "Read", enabled = loggedIn) {
            feedTest = "Reading…"
            scope.launch {
                val r = withContext(Dispatchers.IO) { LiveFeed.read(ctx) }
                feedTest = r.tick?.let { tk ->
                    "Nifty ${fmtIn(tk.spot)} · ${tk.adv?.toInt()} up / ${tk.dec?.toInt()} down · ladder ${tk.oiLadder?.split(';')?.size ?: 0} strikes · expiry ${Options.expiry} · ${r.ms} ms · clock ${if (Clock.synced) "${Clock.offsetMs} ms" else "not synced"}"
                } ?: "Failed: ${r.error}"
            }
        }

        Spacer(Modifier.height(6.dp))
        Button(
            onClick = { if (running) WatchService.stop(ctx) else WatchService.start(ctx) },
            colors = ButtonDefaults.buttonColors(containerColor = if (running) Ink.stop else Ink.go),
            shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(56.dp)
        ) { Text(if (running) "Stop watching" else "Start watching", fontWeight = FontWeight.Bold) }
        Text(
            if (running) "Watching. ${WatchRepository.liveStatus}" else "Runs 09:00–15:35 on trading days and stops itself after the close. Start it after the morning login.",
            style = MaterialTheme.typography.bodySmall, color = Ink.faint
        )
    }
}

@Composable
private fun Step(n: Int, title: String, sub: String, ok: Boolean?, action: String, enabled: Boolean = true, onClick: () -> Unit) {
    val c = when (ok) { true -> Ink.go; false -> Ink.warn; null -> Ink.done }
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Ink.surface).border(1.dp, if (ok == false) Ink.warn.copy(alpha = 0.4f) else Ink.line, RoundedCornerShape(16.dp)).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(28.dp).clip(CircleShape).background(c.copy(alpha = 0.18f)), contentAlignment = Alignment.Center) {
            Text(if (ok == true) "✓" else "$n", color = c, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = Ink.text)
            Text(sub, style = MaterialTheme.typography.bodySmall, color = Ink.muted)
        }
        Spacer(Modifier.width(8.dp))
        // a granted permission reads as done; the button still opens the setting
        val done = ok == true && action == "Allow"
        Text(if (done) "Change" else action, color = if (done) Ink.muted else if (enabled) Ink.bg else Ink.faint, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (done || !enabled) Ink.surface2 else c).clickableNoRipple { if (enabled) onClick() }.padding(horizontal = 14.dp, vertical = 8.dp))
    }
}

/** HyperOS / MIUI autostart page, falling back to the app's settings. */
private fun openAutostart(ctx: Context) {
    val tries = listOf(
        Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
    )
    for (i in tries) { if (runCatching { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return }
}

/**
 * PAYTM LOGIN inside the app: Paytm's own page (you type the OTP). When Paytm redirects with
 * requestToken=..., the app exchanges it through the Vercel endpoint and keeps only the read token.
 */
/** Desktop Chrome (macOS) user agent for the Paytm login only. */
private const val DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

/** Paytm's interactive login pages: never intercept these (see LoginScreen.handle). */
private val PAYTM_LOGIN_HOSTS = setOf("login.paytmmoney.com", "passcode.paytmmoney.com", "accounts.paytmmoney.com")

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun LoginScreen(onDone: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var state by remember { mutableStateOf("Opening Paytm…") }
    var loginUrl by remember { mutableStateOf<String?>(null) }
    var sessionId by remember { mutableStateOf("") }
    var finished by remember { mutableStateOf(false) }
    // The exchange needs the API secret, which only the server holds: Vercel by default, or the Mac's
    // local server when the app's web address points at it (phone on USB, adb reverse) — the Mac's
    // .env.local is the secret the daily web login already uses.
    // The Mac is reachable only while the USB tunnel (adb reverse) is up; it drops on every reconnect.
    // When it is down, log in through Vercel instead of failing (2026-12-26). The session lives on the
    // server that started it, so the exchange must use the same base as init-session.
    val configured = Prefs.settings.value.webBase.trimEnd('/')
    var base by remember { mutableStateOf(configured) }
    val viaMac = base.contains("localhost") || base.contains("127.0.0.1")

    LaunchedEffect(Unit) {
        val first = runCatching { withContext(Dispatchers.IO) { Paytm.initLogin(configured) } }
        val macDown = first.isFailure && (configured.contains("localhost") || configured.contains("127.0.0.1"))
        val r = if (macDown) {
            android.util.Log.w("N50Login", "Mac unreachable at $configured (${first.exceptionOrNull()?.message}); using Vercel")
            base = Prefs.DEFAULT_WEB
            runCatching { withContext(Dispatchers.IO) { Paytm.initLogin(Prefs.DEFAULT_WEB) } }
        } else first
        r.onSuccess { (sid, url) -> sessionId = sid; loginUrl = url
                state = if (macDown) "Log in with your OTP · the Mac isn't reachable over USB, so this goes via Vercel"
                        else "Log in with your OTP · exchange via ${if (viaMac) "the Mac (USB)" else "Vercel"}" }
            .onFailure { state = "Could not start the login: ${it.message}" + if (macDown) " (the Mac isn't reachable over USB either)" else "" }
    }

    fun handle(url: String): Boolean {
        val host = runCatching { Uri.parse(url).host }.getOrNull() ?: ""
        android.util.Log.i("N50Login", "page host=$host path=${runCatching { Uri.parse(url).path }.getOrNull()}")
        // Paytm's own steps (login, OTP, PASSCODE) also carry a requestToken in the URL, but it is not
        // the merchant token: capturing on passcode.paytmmoney.com cut the flow short and the exchange
        // was rejected (2026-12-25). Only the final redirect away from these pages has the real one.
        if (host in PAYTM_LOGIN_HOSTS) return false
        val m = Regex("[?&#]requestToken=([^&#]+)", RegexOption.IGNORE_CASE).find(url) ?: return false
        // diagnostics without secrets: host, path, parameter NAMES, token length — never the token or form data
        runCatching {
            val u = Uri.parse(url)
            android.util.Log.i("N50Login", "redirect host=${u.host} path=${u.path} params=${u.queryParameterNames} tokenLen=${m.groupValues[1].length} alreadyHandled=$finished")
        }
        if (finished) return true
        finished = true
        state = "Signing in…"
        scope.launch {
            runCatching { withContext(Dispatchers.IO) { Paytm.completeLogin(ctx, base, sessionId, Uri.decode(m.groupValues[1])) } }
                .onSuccess { android.util.Log.i("N50Login", "exchange OK via $base"); state = "Logged in"; delay(400); onDone() }
                .onFailure {
                    android.util.Log.w("N50Login", "exchange FAILED via $base: ${it.message}")
                    val secretHint = if (!viaMac && (it.message ?: "").contains("Secret", true))
                        " — Paytm accepted the OTP but rejected the server's key/secret. Check PAYTM_API_SECRET on Vercel (it must match the Mac's .env.local), or log in with the phone on USB via the Mac." else ""
                    state = "Login failed: ${it.message}$secretHint"; finished = false
                }
        }
        return true
    }

    var pasted by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        Text(state, color = if (state.startsWith("Login failed") || state.startsWith("Could not")) Ink.stop else Ink.muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
        val url = loginUrl
        if (url != null) {
            // fallback: finish in real Chrome, then paste the final address (the one with requestToken=)
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Stuck? In Chrome use ⋮ → Desktop site", color = Ink.faint, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                Text("Log in with Chrome", color = Ink.done, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.clickableNoRipple { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.padding(6.dp))
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                androidx.compose.material3.OutlinedTextField(pasted, { pasted = it }, singleLine = true, placeholder = { Text("…then paste the final address here") }, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Text("Use", color = Ink.bg, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Ink.done)
                    .clickableNoRipple { if (!handle(pasted.trim())) state = "That address has no requestToken= from the final step. Copy the address after the passcode step." }.padding(horizontal = 14.dp, vertical = 10.dp))
            }
            AndroidView(factory = { c ->
                WebView(c).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.databaseEnabled = true
                    settings.javaScriptCanOpenWindowsAutomatically = true
                    // DESKTOP site: on a phone Paytm's passcode step stayed blank (its script fails), in the
                    // WebView and in mobile Chrome alike; the desktop flow is the one that works on the Mac.
                    settings.userAgentString = DESKTOP_UA
                    settings.useWideViewPort = true
                    settings.loadWithOverviewMode = true
                    settings.builtInZoomControls = true
                    settings.displayZoomControls = false
                    val web = this
                    android.webkit.CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(web, true) }
                    // white: a page that does not paint its own background was dark text on our dark ink (blank passcode page, 2026-12-25)
                    setBackgroundColor(android.graphics.Color.WHITE)
                    webChromeClient = android.webkit.WebChromeClient() // JS dialogs/promises need a chrome client
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?) = handle(request?.url?.toString() ?: "")
                        override fun onPageStarted(view: WebView?, u: String?, favicon: android.graphics.Bitmap?) { if (u != null && handle(u)) view?.stopLoading() }
                    }
                    loadUrl(url)
                }
            }, modifier = Modifier.fillMaxSize().padding(top = 6.dp))
        }
    }
}
