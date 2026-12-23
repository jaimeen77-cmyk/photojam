package kr.photojam.app;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * 공개 저장소의 최신 릴리스에서 새 APK를 찾아 받고, 안드로이드 설치 화면을 연다.
 * 받은 파일은 android.json의 SHA-256과 같을 때만 넘기고, 서명이 다른 APK는 안드로이드가 설치를 막는다.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final int MAX_INFO = 64 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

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
                else deleteExcept(null);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("update-check", e);
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        worker.execute(() -> {
            try {
                File apk = download(latest());
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
            } catch (Exception e) {
                call.reject("update-install", e);
            }
        });
    }

    private File dir() {
        return new File(getContext().getCacheDir(), "update");
    }

    private void deleteExcept(File keep) {
        File[] files = dir().listFiles();
        if (files != null) for (File f : files) if (!f.equals(keep)) f.delete();
    }

    private JSONObject latest() throws Exception {
        HttpURLConnection c = open(BuildConfig.UPDATE_URL + "/latest/download/android.json");
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (out.size() > MAX_INFO) throw new IOException("info size");
            }
            return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            c.disconnect();
        }
    }

    private File download(JSONObject info) throws Exception {
        String version = info.getString("version"), sha256 = info.getString("sha256");
        long size = info.getLong("size");
        if (!version.matches("\\d+\\.\\d+\\.\\d+") || info.getInt("versionCode") <= BuildConfig.VERSION_CODE) throw new IOException("version");
        String name = "photojam-" + version + ".apk";
        File apk = new File(dir(), name), part = new File(dir(), name + ".part");
        dir().mkdirs();
        deleteExcept(apk);
        if (apk.length() == size && sha256.equalsIgnoreCase(hash(apk))) return apk;

        HttpURLConnection c = open(BuildConfig.UPDATE_URL + "/download/v" + version + "/" + name);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
            byte[] buf = new byte[65536];
            long got = 0, shown = -1;
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                got += n;
                if (got > size) throw new IOException("size");
                long percent = got * 100 / size;
                if (percent != shown) {
                    shown = percent;
                    JSObject p = new JSObject();
                    p.put("percent", percent);
                    notifyListeners("progress", p);
                }
            }
        } finally {
            c.disconnect();
        }
        if (part.length() != size || !sha256.equalsIgnoreCase(hash(part))) {
            part.delete();
            throw new IOException("hash");
        }
        apk.delete();
        if (!part.renameTo(apk)) throw new IOException("rename");
        return apk;
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        int status = c.getResponseCode();
        if (status != 200) {
            c.disconnect();
            throw new IOException("http " + status);
        }
        return c;
    }

    private static String hash(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) d.update(buf, 0, n);
        }
        StringBuilder s = new StringBuilder();
        for (byte b : d.digest()) s.append(String.format("%02x", b));
        return s.toString();
    }
}
