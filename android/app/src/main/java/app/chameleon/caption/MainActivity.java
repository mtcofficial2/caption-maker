package app.chameleon.caption;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ChameleonExportPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
