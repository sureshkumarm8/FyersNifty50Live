package com.nifty50ops.watch.engine

actual fun readGolden(rel: String): String =
    java.io.File(GOLDEN_DIR, rel).takeIf { it.isFile }?.readText() ?: error("missing golden file $rel in $GOLDEN_DIR — run scripts/exportAndroidGolden.ts / exportManualGolden.ts")
