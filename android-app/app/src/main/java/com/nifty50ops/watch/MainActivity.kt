package com.nifty50ops.watch

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.nifty50ops.watch.agent.AgentReportFetcher
import com.nifty50ops.watch.agent.DayRunner
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.ui.AppShell
import com.nifty50ops.watch.ui.theme.WatchTheme
import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {
    private val deepLinkDest = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // dark app: light status/navigation icons
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT), navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        Prefs.load(this)
        Paytm.load(this)
        WatchRepository.attach(this)
        Sync.init(this)
        Notifier.channels(this)
        AgentReportFetcher.ensureLoaded(this)
        DayRunner.syncSchedule(this)
        // replays ring the real alarm too (labelled [REPLAY]) so the 3-minute drill can be practised;
        // while live, WatchService routes alerts itself
        if (!WatchService.running) {
            val app = applicationContext
            WatchRepository.alertSink = { a, d, replay -> Notifier.alert(app, a, d, replay) }
            WatchRepository.tradeAlertSink = { ev, replay -> Notifier.tradeGuardAlert(app, ev, replay) }
        }
        // debug/automation hooks:
        //   adb shell am start -n com.nifty50ops.watch/.MainActivity --es replay 2026-12-24 --ez jumpToGo true --ei speed 1
        //   ... --es dest options      (open a drawer screen)     ... --es webBase http://localhost:5173
        intent?.getStringExtra("webBase")?.let { b -> Prefs.update(this) { it.copy(webBase = b) } }
        if (savedInstanceState == null) intent?.getStringExtra("replay")?.let { day ->
            WatchRepository.startReplay(this, day, intent.getIntExtra("speed", 30), intent.getBooleanExtra("jumpToGo", false))
        }
        val start = intent?.getStringExtra("dest")
        setContent {
            val nav by deepLinkDest.collectAsState()
            WatchTheme { AppShell(start, deepLink = nav, onDeepLinkConsumed = { deepLinkDest.value = null }) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.getStringExtra("dest")?.let { deepLinkDest.value = it }
    }
}
