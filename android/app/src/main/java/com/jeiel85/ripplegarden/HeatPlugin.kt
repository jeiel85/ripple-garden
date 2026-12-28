package com.jeiel85.ripplegarden

import android.content.Context
import android.os.Build
import android.os.PowerManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** How warm the phone is, so the game can hold back before the system does it for us. */
@CapacitorPlugin(name = "Heat")
class HeatPlugin : Plugin() {
    @PluginMethod
    fun read(call: PluginCall) {
        val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val out = JSObject()
        out.put("status", if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) power.currentThermalStatus else 0)
        // Phones that cannot say answer zero or not-a-number, and also when asked more than once in ten seconds: then it is left out.
        val room = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) power.getThermalHeadroom(0) else Float.NaN
        if (room > 0f) out.put("room", room.toDouble())
        call.resolve(out)
    }
}
