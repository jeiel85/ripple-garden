package com.jeiel85.ripplegarden

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.ads.mobile.sdk.MobileAds
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig
import com.google.android.libraries.ads.mobile.sdk.rewarded.OnUserEarnedRewardListener
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAd
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdEventCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import kotlin.concurrent.thread

/** Google's sample ids: test adverts only, no income. The real ids go here, and in ads_app_id in strings.xml, when the app has its own. */
private const val ADS_APP = "ca-app-pub-3940256099942544~3347511713"
private const val ADS_REWARD = "ca-app-pub-3940256099942544/5224354917"
private val SAMPLE = ADS_APP.startsWith("ca-app-pub-3940256099942544")
private const val AGAIN_MS = 30_000L

/**
 * Rewarded adverts only: nothing is shown unless the player asks for it.
 *
 * start()       -> asks for consent where the law wants it, then gets the first advert ready. Not called at all once adverts are bought out.
 * rewarded()    -> { earned }: true only when Google says the reward was earned
 * privacy()     -> { needed }: whether the "advert choices" entry has to be offered; openPrivacy() opens it
 * event 'state' { ready }: whether an advert can be shown now
 */
@CapacitorPlugin(name = "Ads")
class AdsPlugin : Plugin() {
    private var started = false; private var up = false; private var asking = false; private var gift: RewardedAd? = null
    private val consent: ConsentInformation by lazy { UserMessagingPlatform.getConsentInformation(context) }
    private fun ui(f: () -> Unit) = bridge.activity.runOnUiThread(f)
    private fun state() = notifyListeners("state", JSObject().put("ready", gift != null), true)

    @PluginMethod
    fun start(call: PluginCall) = ui {
        call.resolve(); if (started) return@ui; started = true
        // The sample app has no consent form of its own, and its test adverts collect nothing for anyone.
        if (SAMPLE) { begin(); return@ui }
        consent.requestConsentInfoUpdate(activity, ConsentRequestParameters.Builder().build(), { UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { if (consent.canRequestAds()) begin() } }, { if (consent.canRequestAds()) begin() else started = false })
    }
    private fun begin() { thread(name = "ads") { MobileAds.initialize(context.applicationContext, InitializationConfig.Builder(ADS_APP).build()); ui { up = true; fetch() } } }
    private fun fetch() {
        if (!up || asking || gift != null) return; asking = true
        RewardedAd.load(AdRequest.Builder(ADS_REWARD).build(), object : AdLoadCallback<RewardedAd> {
            override fun onAdLoaded(ad: RewardedAd) = ui { asking = false; gift = ad; state() }
            override fun onAdFailedToLoad(adError: LoadAdError) = ui { android.util.Log.w("MikkiAds", "not loaded: ${adError.message}"); asking = false; state(); bridge.webView.postDelayed({ fetch() }, AGAIN_MS) }
        })
    }

    @PluginMethod
    fun rewarded(call: PluginCall) = ui {
        val ad = gift; if (ad == null) { call.resolve(JSObject().put("earned", false)); fetch(); return@ui }
        gift = null; state(); var earned = false; var closed = false
        fun close() = ui { if (!closed) { closed = true; call.resolve(JSObject().put("earned", earned)); fetch() } }
        ad.adEventCallback = object : RewardedAdEventCallback { override fun onAdDismissedFullScreenContent() = close(); override fun onAdFailedToShowFullScreenContent(fullScreenContentError: FullScreenContentError) { android.util.Log.w("MikkiAds", "not shown: ${fullScreenContentError.message}"); close() } }
        ad.show(activity, OnUserEarnedRewardListener { ui { earned = true } })
    }

    @PluginMethod
    fun privacy(call: PluginCall) { call.resolve(JSObject().put("needed", !SAMPLE && consent.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED)) }

    @PluginMethod
    fun openPrivacy(call: PluginCall) = ui { UserMessagingPlatform.showPrivacyOptionsForm(activity) { e -> if (e == null) call.resolve() else call.reject(e.message) } }
}
