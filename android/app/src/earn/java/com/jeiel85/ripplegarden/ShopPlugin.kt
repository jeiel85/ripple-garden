package com.jeiel85.ripplegarden

import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Google Play purchases. What is on sale, what it costs and what is owned always comes from Play; nothing is granted here.
 *
 * offers({ once, packs }) -> { offers: [{ id, price }], owned: [id] }   (once: bought for good, packs: can be bought again)
 * buy({ id })             -> { state: 'done' | 'pending' | 'cancelled', id, token }
 * consume({ token })      -> after the pack has been put in the save, so it can be bought again
 * event 'purchased' { id, token }: a purchase that finished outside the buying window (a pending payment, or the app was closed in between)
 */
@CapacitorPlugin(name = "Shop")
class ShopPlugin : Plugin(), PurchasesUpdatedListener {
    private lateinit var client: BillingClient
    private val details = HashMap<String, ProductDetails>()
    private var packs: Set<String> = emptySet()
    private var buying: PluginCall? = null
    private val waiting = ArrayList<(BillingResult) -> Unit>()
    private var connecting = false

    override fun load() {
        client = BillingClient.newBuilder(context).setListener(this).enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()).enableAutoServiceReconnection().build()
    }

    private fun connected(call: PluginCall, then: () -> Unit) {
        val go = { r: BillingResult -> if (r.responseCode == BillingResponseCode.OK) then() else fail(call, r) }
        synchronized(waiting) {
            if (client.isReady) { then(); return }
            waiting.add(go); if (connecting) return; connecting = true
        }
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(r: BillingResult) { val w = synchronized(waiting) { connecting = false; waiting.toList().also { waiting.clear() } }; w.forEach { it(r) } }
            override fun onBillingServiceDisconnected() { synchronized(waiting) { connecting = false } }
        })
    }
    private fun fail(call: PluginCall, r: BillingResult) { if (call === buying) buying = null; call.reject("play ${r.responseCode} ${r.debugMessage}", r.responseCode.toString()) }

    @PluginMethod
    fun offers(call: PluginCall) = connected(call) {
        val once = call.getArray("once", JSArray())!!.toList<String>(); packs = call.getArray("packs", JSArray())!!.toList<String>().toSet()
        val ask = QueryProductDetailsParams.newBuilder().setProductList((once + packs).map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.INAPP).build() }).build()
        client.queryProductDetailsAsync(ask) { r, found ->
            if (r.responseCode != BillingResponseCode.OK) { fail(call, r); return@queryProductDetailsAsync }
            val offers = JSArray()
            for (d in found.productDetailsList) { val price = d.oneTimePurchaseOfferDetails?.formattedPrice ?: continue; details[d.productId] = d; offers.put(JSObject().put("id", d.productId).put("price", price)) }
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r2, list ->
                if (r2.responseCode != BillingResponseCode.OK) { fail(call, r2); return@queryPurchasesAsync }
                val owned = JSArray()
                for (p in list) if (p.purchaseState == Purchase.PurchaseState.PURCHASED) for (id in p.products) if (id in packs) tell(id, p.purchaseToken) else { acknowledge(p); owned.put(id) }
                call.resolve(JSObject().put("offers", offers).put("owned", owned))
            }
        }
    }

    @PluginMethod
    fun buy(call: PluginCall) {
        val d = details[call.getString("id")]
        if (d == null) { call.reject("not on sale"); return }
        if (buying != null) { call.reject("already buying"); return }
        buying = call
        connected(call) {
            val flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build())).build()
            activity.runOnUiThread { val r = client.launchBillingFlow(activity, flow); if (r.responseCode != BillingResponseCode.OK) fail(call, r) }
        }
    }

    @PluginMethod
    fun consume(call: PluginCall) {
        val token = call.getString("token"); if (token.isNullOrEmpty()) { call.reject("no token"); return }
        connected(call) { client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build()) { r, _ -> if (r.responseCode == BillingResponseCode.OK || r.responseCode == BillingResponseCode.ITEM_NOT_OWNED) call.resolve() else fail(call, r) } }
    }

    /** Play gives the money back for anything not acknowledged within three days. */
    private fun acknowledge(p: Purchase) { if (!p.isAcknowledged) client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) { } }
    private fun tell(id: String, token: String) = notifyListeners("purchased", JSObject().put("id", id).put("token", token), true)

    override fun onPurchasesUpdated(r: BillingResult, list: MutableList<Purchase>?) {
        val call = buying; buying = null
        if (r.responseCode == BillingResponseCode.USER_CANCELED) { call?.resolve(JSObject().put("state", "cancelled").put("id", call.getString("id")).put("token", "")); return }
        if (r.responseCode != BillingResponseCode.OK) { if (call != null) fail(call, r); return }
        for (p in list.orEmpty()) for (id in p.products) {
            val done = p.purchaseState == Purchase.PurchaseState.PURCHASED; if (done && id !in packs) acknowledge(p)
            if (call != null && id == call.getString("id")) call.resolve(JSObject().put("state", if (done) "done" else "pending").put("id", id).put("token", p.purchaseToken)) else if (done) tell(id, p.purchaseToken)
        }
    }
    override fun handleOnDestroy() { client.endConnection() }
}
