package com.nifty50ops.watch.engine

import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.ExperimentalForeignApi
import platform.Foundation.NSString
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.stringWithContentsOfFile

/** The simulator shares the Mac's file system, so the test binary reads the gunzipped golden files in place. */
@OptIn(ExperimentalForeignApi::class, BetaInteropApi::class)
actual fun readGolden(rel: String): String =
    NSString.stringWithContentsOfFile("$GOLDEN_DIR/$rel", NSUTF8StringEncoding, null) ?: error("missing golden file $rel in $GOLDEN_DIR")
