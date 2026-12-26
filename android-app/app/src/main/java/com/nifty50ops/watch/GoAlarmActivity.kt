package com.nifty50ops.watch

import android.app.KeyguardManager
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.data.WatchUi
import com.nifty50ops.watch.engine.DayState
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.draw.alpha
import com.nifty50ops.watch.ui.DecisionHero
import com.nifty50ops.watch.ui.LevelsGrid
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.WatchTheme
import kotlinx.coroutines.delay

/**
 * The GO alarm's full-screen page: shows over the lock screen and turns the screen on.
 * "I entered" logs the trade with the GO levels (edit them later in the app) and silences
 * the alarm; "Skip" silences it — skipping is following the plan.
 */
class GoAlarmActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT), navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        setContent {
            WatchTheme {
                val ui by WatchRepository.ui.collectAsState()
                var now by remember { mutableLongStateOf(ui.now) }
                // replay runs on its own clock; live on the exchange clock
                LaunchedEffect(ui.mode) { while (true) { now = if (ui.mode is WatchUi.Mode.Replay) WatchRepository.ui.value.now else Clock.now(); delay(250) } }
                Surface(color = Ink.bg, modifier = Modifier.fillMaxSize()) {
                    Column(Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        val d = ui.decision
                        if (d != null) {
                            DecisionHero(d, now)
                            // after the window the levels are history: dimmed, so they don't invite a late entry
                            if (d.go != null || d.ticket != null) Box(Modifier.alpha(if (d.state == DayState.GO || d.state == DayState.IN_TRADE) 1f else 0.35f)) { LevelsGrid(d, now) }
                            val alreadySkipped = d.go?.let { ui.goSkippedBarAt == it.barAt } == true && d.ticket == null
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                val go = d.go
                                if (d.state == DayState.GO && go != null && !alreadySkipped) {
                                    Button(onClick = {
                                        WatchRepository.logTrade(go.side, go.entry, go.stop, go.target)
                                        Notifier.stopAlarm(this@GoAlarmActivity); finish()
                                    }, colors = ButtonDefaults.buttonColors(containerColor = Ink.go), shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f).height(58.dp)) {
                                        Text("I entered", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                                    }
                                    OutlinedButton(onClick = {
                                        WatchRepository.skipGo()
                                        Notifier.stopAlarm(this@GoAlarmActivity); finish()
                                    }, shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f).height(58.dp)) {
                                        Text("Skip", color = Ink.text, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                                    }
                                } else {
                                    OutlinedButton(onClick = { Notifier.stopAlarm(this@GoAlarmActivity); finish() }, shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f).height(58.dp)) {
                                        Text(if (alreadySkipped) "Skipped · OK" else "OK", color = Ink.text, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                                    }
                                }
                            }
                            Text("Real orders are placed by you in Paytm Money. This app only reads prices.", color = Ink.faint, fontSize = 12.sp, modifier = Modifier.fillMaxWidth())
                        }
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        // leaving the page without a choice keeps the notification (and its sound) until the window ends
        super.onDestroy()
    }

    @Suppress("unused") private fun unlocked() = !(getSystemService(KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked
}
