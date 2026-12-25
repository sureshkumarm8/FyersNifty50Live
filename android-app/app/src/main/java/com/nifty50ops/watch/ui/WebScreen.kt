package com.nifty50ops.watch.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.nifty50ops.watch.ui.theme.Ink

/**
 * One WebView for every web screen, kept alive for the whole app session so the web app's
 * login (localStorage), live data and scroll state survive drawer switches. Switching screens
 * calls window.__nifty50SetView(view) (no reload); the first load (or a different base URL)
 * loads <base>/?embed=1&view=<view>.
 */
class WebHost(context: Context) {
    var progress by mutableIntStateOf(0)
    var error by mutableStateOf<String?>(null)
    private var loadedBase: String? = null
    private var pageReady = false

    @SuppressLint("SetJavaScriptEnabled")
    val view: WebView = WebView(context.applicationContext).apply {
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(0xFF020617.toInt())
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.userAgentString = settings.userAgentString + " Nifty50Watch/1"
        webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) { this@WebHost.progress = newProgress }
        }
        webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) { this@WebHost.pageReady = false; this@WebHost.error = null }
            override fun onPageFinished(view: WebView?, url: String?) { this@WebHost.pageReady = true }
            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, err: WebResourceError?) {
                if (request?.isForMainFrame == true) this@WebHost.error = "${err?.description ?: "Could not load"} (${request.url.host})"
            }
            // keep the app's own pages inside; anything else (OAuth, docs) also stays, so the
            // Paytm login flow can complete and come back
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?) = false
        }
    }

    fun show(base: String, webView: String) {
        val b = base.trimEnd('/')
        if (loadedBase == b && pageReady && error == null) {
            view.evaluateJavascript("(window.__nifty50SetView ? window.__nifty50SetView('$webView') : false)") { r ->
                if (r != "true") load(b, webView)
            }
        } else load(b, webView)
    }

    private fun load(base: String, webView: String) {
        loadedBase = base
        error = null
        view.loadUrl(Uri.parse(base).buildUpon().appendQueryParameter("embed", "1").appendQueryParameter("view", webView).build().toString())
    }

    fun reload() { error = null; view.reload() }
}

@Composable
fun WebScreen(host: WebHost, base: String, dest: Dest.Web, modifier: Modifier = Modifier) {
    LaunchedEffect(dest.view, base) { host.show(base, dest.view) }
    Box(modifier.fillMaxSize().background(Ink.bg)) {
        AndroidView(factory = { host.view.also { (it.parent as? ViewGroup)?.removeView(it) } }, modifier = Modifier.fillMaxSize())
        if (host.progress in 1..99) {
            LinearProgressIndicator(progress = { host.progress / 100f }, modifier = Modifier.fillMaxWidth().height(2.dp), color = Ink.done, trackColor = Ink.bg)
        }
        host.error?.let { msg ->
            Column(Modifier.fillMaxSize().background(Ink.bg).padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Can't open ${dest.label}", style = MaterialTheme.typography.headlineSmall, color = Ink.text)
                Text(msg, style = MaterialTheme.typography.bodyMedium, color = Ink.muted, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp, bottom = 20.dp))
                Button(onClick = { host.reload() }, colors = ButtonDefaults.buttonColors(containerColor = Ink.done), shape = RoundedCornerShape(12.dp)) { Text("Try again", color = Ink.bg) }
            }
        }
    }
}
