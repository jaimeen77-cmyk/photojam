package kr.photojam.app;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * 공개 저장소의 최신 릴리스에서 새 버전을 찾고, 받는 일은 브라우저에 맡긴다.
 * 앱이 직접 설치하려면 REQUEST_INSTALL_PACKAGES 권한이 필요한데, Play 프로텍트가 그런 앱을 유해한 앱으로 막을 수 있다.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final int MAX_INFO = 64 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        // 0.3.0이 앱 안에 받아 둔 설치 파일을 지운다
        worker.execute(() -> {
            File dir = new File(getContext().getCacheDir(), "update");
            File[] files = dir.listFiles();
            if (files != null) for (File f : files) f.delete();
            dir.delete();
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdownNow();
    }

    /** 새 버전이 있으면 {version}, 없으면 {} */
    @PluginMethod
    public void check(PluginCall call) {
        worker.execute(() -> {
            try {
                JSONObject info = latest();
                JSObject result = new JSObject();
                if (info.getInt("versionCode") > BuildConfig.VERSION_CODE) result.put("version", info.getString("version"));
                call.resolve(result);
            } catch (Exception e) {
                call.reject("update-check", e);
            }
        });
    }

    /** 브라우저로 새 버전의 APK를 받는다 */
    @PluginMethod
    public void download(PluginCall call) {
        String version = call.getString("version", "");
        if (!version.matches("\\d+\\.\\d+\\.\\d+")) {
            call.reject("update-version");
            return;
        }
        Uri uri = Uri.parse(BuildConfig.UPDATE_URL + "/download/v" + version + "/photojam-" + version + ".apk");
        try {
            getContext().startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (Exception e) {
            call.reject("update-download", e);
        }
    }

    private JSONObject latest() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BuildConfig.UPDATE_URL + "/latest/download/android.json").openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX_INFO) throw new IOException("info size");
                }
                return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            c.disconnect();
        }
    }
}
