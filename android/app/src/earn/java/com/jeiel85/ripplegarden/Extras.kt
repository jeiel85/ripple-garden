package com.jeiel85.ripplegarden

import com.getcapacitor.BridgeActivity

/** The build that earns: rewarded adverts and Google Play purchases. */
object Extras { fun add(a: BridgeActivity) { a.registerPlugin(ShopPlugin::class.java); a.registerPlugin(AdsPlugin::class.java) } }
