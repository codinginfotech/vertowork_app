package com.hirehubmobile

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.hirehubmobile.BuildConfig

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
        },
      useDevSupport = BuildConfig.DEBUG
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Brand font: res/font/gilroy.xml maps fontWeight 300-800 to the Gilroy files.
    ReactFontManager.getInstance().addCustomFont(this, "Gilroy", R.font.gilroy)
    loadReactNative(this)
  }
}
