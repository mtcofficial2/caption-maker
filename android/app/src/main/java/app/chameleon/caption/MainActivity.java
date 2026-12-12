package app.chameleon.caption;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ChameleonExportPlugin.class);
        super.onCreate(savedInstanceState);
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
        deliverAuth(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        deliverAuth(intent);
    }

    private void deliverAuth(Intent intent) {
        if (bridge == null || intent == null) return;
        PluginHandle handle = bridge.getPlugin("ChameleonExport");
        if (handle == null) return;
        Plugin instance = handle.getInstance();
        if (instance instanceof ChameleonExportPlugin) {
            ((ChameleonExportPlugin) instance).captureIntent(intent);
        }
    }
}
