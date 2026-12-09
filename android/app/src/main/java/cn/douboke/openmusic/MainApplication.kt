package cn.douboke.openmusic

import android.app.Application
import android.content.res.Configuration
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import cn.douboke.openmusic.appWidget.NativeAppWidgetPackage
import cn.douboke.openmusic.appWidget.PlaybackWidgets
import cn.douboke.openmusic.audio.NativeAudioPackage
import cn.douboke.openmusic.download.NativeDownloadPackage
import cn.douboke.openmusic.floatingLyric.NativeFloatingLyricPackage
import cn.douboke.openmusic.mediaScanner.NativeMediaScannerPackage
import cn.douboke.openmusic.sharedStorage.NativeSharedStoragePackage
import cn.douboke.openmusic.system.NativeSystemPackage
import cn.douboke.openmusic.tags.NativeAudioTagsPackage
import cn.douboke.openmusic.timer.NativeTimerPackage
import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ExpoReactHostFactory

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    ExpoReactHostFactory.getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(NativeAudioPackage())
          add(NativeDownloadPackage())
          add(NativeSystemPackage())
          add(NativeTimerPackage())
          add(NativeAudioTagsPackage())
          add(NativeFloatingLyricPackage())
          add(NativeMediaScannerPackage())
          add(NativeSharedStoragePackage())
          add(NativeAppWidgetPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
    // 进程新起时 JS 尚未接上引擎：小部件先画成快照态（按钮打开 App），接上后自会重画
    PlaybackWidgets.refresh(this)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
    // 深浅色 / 语言 / 字号变化：低版本的颜色与文案是渲染时解析的，S+ 的尺寸取舍也依赖字号
    PlaybackWidgets.refresh(this)
  }
}
