package kr.photojam.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhotoSaverPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(NasPlugin.class);
        registerPlugin(FoldersPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
