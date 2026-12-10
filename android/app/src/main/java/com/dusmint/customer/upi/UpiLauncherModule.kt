package com.dusmint.customer.upi

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class UpiLauncherModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "UpiLauncher"

    @ReactMethod
    fun isAppInstalled(packageName: String, promise: Promise) {
        try {
            val pm = reactContext.packageManager
            @Suppress("DEPRECATION")
            pm.getPackageInfo(packageName, 0)
            promise.resolve(true)
        } catch (e: PackageManager.NameNotFoundException) {
            promise.resolve(false)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun launchUpiIntent(upiUrl: String, packageName: String?, promise: Promise) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(upiUrl))
            if (!packageName.isNullOrBlank()) {
                intent.setPackage(packageName)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("UPI_LAUNCH_FAILED", e.message ?: "Failed to launch UPI app", e)
        }
    }

    @ReactMethod
    fun dismissCheckout() {
        com.dusmint.customer.MainApplication.dismissCheckoutActivity()
    }
}
