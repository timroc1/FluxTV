package com.luminatv.app

import android.app.Application
import com.luminatv.app.data.local.LuminaDatabase
import com.luminatv.app.data.repository.LuminaDataRepository
import com.luminatv.app.data.repository.RoomLuminaRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

class LuminaApplication : Application() {
    val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    val database: LuminaDatabase by lazy { LuminaDatabase.getInstance(this) }
    val repository: LuminaDataRepository by lazy { RoomLuminaRepository(database) }
}
