package com.dusmint.customer.update

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

class InAppUpdateModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "InAppUpdate"
        private const val REQUEST_CODE_UPDATE = 1842
    }

    private val appUpdateManager: AppUpdateManager by lazy {
        AppUpdateManagerFactory.create(reactApplicationContext)
    }

    private var pendingPromise: Promise? = null
    private var pendingPromiseAtMs: Long = 0L
    private var activeUpdateType: Int = AppUpdateType.FLEXIBLE
    private var installListenerRegistered = false

    private val installStateListener = InstallStateUpdatedListener { state ->
        if (state.installStatus() == InstallStatus.DOWNLOADED) {
            sendEvent("onInAppUpdateDownloaded")
            if (activeUpdateType == AppUpdateType.IMMEDIATE) {
                appUpdateManager.completeUpdate()
            }
        }
    }

    private val activityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode == REQUEST_CODE_UPDATE) {
                val promise = pendingPromise
                pendingPromise = null
                val map = Arguments.createMap().apply {
                    putBoolean("started", true)
                    putBoolean("accepted", resultCode == Activity.RESULT_OK)
                    putInt("resultCode", resultCode)
                    putString("mode", if (activeUpdateType == AppUpdateType.IMMEDIATE) "immediate" else "flexible")
                }
                promise?.resolve(map)
            }
        }
    }

    init {
        reactContext.addActivityEventListener(activityEventListener)
    }

    override fun invalidate() {
        super.invalidate()
        reactApplicationContext.removeActivityEventListener(activityEventListener)
        if (installListenerRegistered) {
            try {
                appUpdateManager.unregisterListener(installStateListener)
            } catch (_: Exception) {}
            installListenerRegistered = false
        }
        pendingPromise = null
    }

    override fun getName(): String = NAME

    override fun getConstants(): MutableMap<String, Any> {
        val map = mutableMapOf<String, Any>()
        try {
            val pInfo = reactApplicationContext.packageManager.getPackageInfo(reactApplicationContext.packageName, 0)
            val vCode = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
                pInfo.longVersionCode.toInt()
            } else {
                @Suppress("DEPRECATION")
                pInfo.versionCode
            }
            map["versionCode"] = vCode
            map["versionName"] = pInfo.versionName ?: ""
        } catch (_: Exception) {}
        return map
    }

    private fun ensureInstallListener() {
        if (!installListenerRegistered) {
            appUpdateManager.registerListener(installStateListener)
            installListenerRegistered = true
        }
    }

    private fun sendEvent(eventName: String) {
        if (reactApplicationContext.hasActiveReactInstance()) {
            reactApplicationContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, null)
        }
    }

    @ReactMethod
    fun checkAndStartUpdate(isImmediate: Boolean, promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.resolve(Arguments.createMap().apply {
                putBoolean("started", false)
                putString("reason", "no_activity")
            })
            return
        }

        if (pendingPromise != null && System.currentTimeMillis() - pendingPromiseAtMs < 60000L) {
            promise.resolve(Arguments.createMap().apply {
                putBoolean("started", false)
                putString("reason", "already_in_progress")
            })
            return
        }
        pendingPromise = null

        appUpdateManager.appUpdateInfo
            .addOnSuccessListener { info ->
                val availability = info.updateAvailability()
                val isResumingImmediate =
                    availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS

                if (!isResumingImmediate && availability != UpdateAvailability.UPDATE_AVAILABLE) {
                    promise.resolve(Arguments.createMap().apply {
                        putBoolean("started", false)
                        putBoolean("available", false)
                        putString("reason", "not_available")
                    })
                    return@addOnSuccessListener
                }

                val targetType = when {
                    isResumingImmediate -> AppUpdateType.IMMEDIATE
                    isImmediate && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) -> AppUpdateType.IMMEDIATE
                    !isImmediate && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> AppUpdateType.FLEXIBLE
                    info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) -> AppUpdateType.IMMEDIATE
                    info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> AppUpdateType.FLEXIBLE
                    else -> null
                }

                if (targetType == null) {
                    promise.resolve(Arguments.createMap().apply {
                        putBoolean("started", false)
                        putBoolean("available", true)
                        putString("reason", "type_not_allowed")
                    })
                    return@addOnSuccessListener
                }

                try {
                    activeUpdateType = targetType
                    if (targetType == AppUpdateType.FLEXIBLE) {
                        ensureInstallListener()
                    }
                    pendingPromise = promise
                    pendingPromiseAtMs = System.currentTimeMillis()
                    val options = AppUpdateOptions.newBuilder(targetType).build()
                    val started = appUpdateManager.startUpdateFlowForResult(
                        info,
                        activity,
                        options,
                        REQUEST_CODE_UPDATE
                    )
                    if (!started) {
                        pendingPromise = null
                        promise.resolve(Arguments.createMap().apply {
                            putBoolean("started", false)
                            putString("reason", "flow_not_started")
                        })
                    }
                } catch (e: Exception) {
                    pendingPromise = null
                    promise.resolve(Arguments.createMap().apply {
                        putBoolean("started", false)
                        putString("reason", e.message ?: "start_failed")
                    })
                }
            }
            .addOnFailureListener { e ->
                promise.resolve(Arguments.createMap().apply {
                    putBoolean("started", false)
                    putBoolean("available", false)
                    putString("reason", e.message ?: "play_unavailable")
                })
            }
    }

    @ReactMethod
    fun completeFlexibleUpdate(promise: Promise) {
        try {
            appUpdateManager.completeUpdate()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}
}
