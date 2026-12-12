package dev.glimmark.app

import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import com.getcapacitor.BridgeActivity
import dev.glimmark.app.saf.GlimmarkSafPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Plugins that live in the app module are registered before the bridge is created.
        registerPlugin(GlimmarkSafPlugin::class.java)
        super.onCreate(savedInstanceState)
        // The page draws behind the system bars and reads the insets from env(safe-area-inset-*).
        enableEdgeToEdge()
    }
}
