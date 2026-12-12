package com.dusmint.customer

import android.app.Activity
import android.app.Application
import android.content.res.Configuration
import android.os.Bundle
import android.os.Handler
import android.os.Looper

import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.ReactHost
import com.facebook.react.common.ReleaseLevel
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint
import com.facebook.react.defaults.DefaultReactNativeHost

import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ReactNativeHostWrapper

class MainApplication : Application(), ReactApplication {

  companion object {
    private var checkoutActivityRef: java.lang.ref.WeakReference<Activity>? = null

    fun dismissCheckoutActivity() {
      try {
        Handler(Looper.getMainLooper()).post {
          checkoutActivityRef?.get()?.let { act ->
            if (!act.isFinishing && !act.isDestroyed) {
              act.finish()
            }
          }
          checkoutActivityRef = null
        }
      } catch (_: Exception) {}
    }
  }

  override val reactNativeHost: ReactNativeHost = ReactNativeHostWrapper(
      this,
      object : DefaultReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
              add(com.dusmint.customer.sms.GoogleSmsConsentPackage())
              add(com.dusmint.customer.upi.UpiLauncherPackage())
              add(com.dusmint.customer.update.InAppUpdatePackage())
            }

          override fun getJSMainModuleName(): String = ".expo/.virtual-metro-entry"

          override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG

          override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
      }
  )

  override val reactHost: ReactHost
    get() = ReactNativeHostWrapper.createReactHost(applicationContext, reactNativeHost)

  override fun onCreate() {
    super.onCreate()
    DefaultNewArchitectureEntryPoint.releaseLevel = try {
      ReleaseLevel.valueOf(BuildConfig.REACT_NATIVE_RELEASE_LEVEL.uppercase())
    } catch (e: IllegalArgumentException) {
      ReleaseLevel.STABLE
    }
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)

    registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
      private var resumeCount = 0

      override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        if (activity.javaClass.name.contains("CheckoutActivity")) {
          checkoutActivityRef = java.lang.ref.WeakReference(activity)
          resumeCount = 0
        }
      }

      override fun onActivityResumed(activity: Activity) {
        if (activity.javaClass.name.contains("CheckoutActivity")) {
          resumeCount++
          if (resumeCount > 1) {
            Handler(Looper.getMainLooper()).postDelayed({
              dismissCheckoutActivity()
            }, 400)
          }
        } else if (activity.javaClass.name.contains("MainActivity")) {
          dismissCheckoutActivity()
        }
      }

      override fun onActivityPaused(activity: Activity) {}
      override fun onActivityStarted(activity: Activity) {}
      override fun onActivityStopped(activity: Activity) {}
      override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
      override fun onActivityDestroyed(activity: Activity) {
        if (activity.javaClass.name.contains("CheckoutActivity")) {
          checkoutActivityRef = null
        }
      }
    })
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
  }
}
