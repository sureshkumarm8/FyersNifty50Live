package com.nifty50ops.watch.engine

/** A golden file (already gunzipped by :shared:prepareGolden), path relative to the golden root, e.g. "golden/index.json". */
expect fun readGolden(rel: String): String
