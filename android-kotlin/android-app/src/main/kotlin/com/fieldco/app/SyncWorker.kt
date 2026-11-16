package com.fieldco.app

// AUTHORED, NOT RUN, NOT PART OF THE GRADLE BUILD IN THIS STARTER. It shows how the engine's effects map to Android.
// The harness drives the engine module directly; this file is where "wake the app" meets WorkManager.
//   persist  -> DataStore / Room transaction (a Room write is atomic; two SharedPreferences writes are not)
//   http     -> OkHttp with a call timeout; map IOException to status 0
//   schedule -> OneTimeWorkRequest with setInitialDelay and Constraints(requiredNetworkType = CONNECTED or UNMETERED)
//   cancel   -> WorkManager.cancelUniqueWork("sync")
// Doze, App Standby buckets and OEM battery savers can defer WorkManager well beyond delayMs: the harness cannot see that.
import android.content.Context
import androidx.work.*
import com.fieldco.sync.Engine
import java.util.concurrent.TimeUnit

class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        // Build the engine, deliver {ev: "wake"}, carry out the effects.
        return Result.success()
    }

    companion object {
        fun schedule(context: Context, delayMs: Long, unmetered: Boolean) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(if (unmetered) NetworkType.UNMETERED else NetworkType.CONNECTED).build()
            val req = OneTimeWorkRequestBuilder<SyncWorker>().setInitialDelay(delayMs, TimeUnit.MILLISECONDS).setConstraints(constraints).build()
            WorkManager.getInstance(context).enqueueUniqueWork("sync", ExistingWorkPolicy.REPLACE, req)
        }
    }
}
