package kr.photojam.app;

import android.content.Intent;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** web/nas-android.js가 쓰는 기능: 시놀로지와 통신, 올릴 사진을 잠시 모아 두기, 로그인 정보 암호화 */
@CapacitorPlugin(name = "Nas")
public class NasPlugin extends Plugin {

    private static final String KEY = "photojam-nas";

    private final ExecutorService workers = Executors.newFixedThreadPool(6);
    private final Map<String, NasHttp> clients = new HashMap<>();

    private File dir() throws IOException {
        File d = new File(getContext().getCacheDir(), "nas");
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("cache");
        return d;
    }

    /** 화면이 넘긴 이름이 임시 폴더 밖을 가리키지 못하게 한다 */
    private File temp(String name) throws IOException {
        File f = new File(dir(), new File(name).getName());
        if (!f.isFile()) throw new IOException("temp");
        return f;
    }

    /** 앱이 중간에 꺼져 남은 임시 파일을 치운다 */
    @Override
    public void load() {
        try {
            File[] old = dir().listFiles();
            if (old != null) for (File f : old) f.delete();
        } catch (IOException ignored) {}
    }

    @Override
    protected void handleOnDestroy() {
        workers.shutdownNow();
    }

    private synchronized NasHttp client(String pin) throws Exception {
        NasHttp c = clients.get(pin);
        if (c == null) clients.put(pin, c = new NasHttp(pin));
        return c;
    }

    @PluginMethod
    public void send(PluginCall call) {
        workers.execute(() -> {
            try {
                Map<String, String> headers = new HashMap<>();
                JSObject h = call.getObject("headers", new JSObject());
                for (Iterator<String> i = h.keys(); i.hasNext(); ) {
                    String k = i.next();
                    headers.put(k, h.getString(k));
                }
                String id = call.getString("progress"), file = call.getString("file");
                NasHttp.Progress progress = id == null
                    ? null
                    : (got, total) -> {
                        JSObject e = new JSObject();
                        e.put("id", id);
                        e.put("got", got);
                        e.put("total", total);
                        notifyListeners("progress", e);
                    };
                NasHttp.Reply r = client(call.getString("pin", "")).send(
                    call.getString("method", "GET"),
                    call.getString("url", ""),
                    headers,
                    bytes(call.getString("head")),
                    file == null ? null : temp(file),
                    bytes(call.getString("tail")),
                    call.getInt("idle", 60000),
                    call.getInt("cut", 0),
                    dir(),
                    progress
                );
                JSObject o = new JSObject();
                o.put("status", r.status);
                o.put("type", r.type);
                o.put("location", r.location);
                if (r.file != null) o.put("file", r.file.getAbsolutePath());
                else o.put("data", Base64.encodeToString(r.bytes, Base64.NO_WRAP));
                call.resolve(o);
            } catch (NasHttp.Failure e) {
                JSObject o = new JSObject();
                o.put("fingerprint", e.fingerprint);
                call.reject(e.code, e.code, e, o);
            } catch (Exception e) {
                call.reject("unknown", "unknown", e);
            }
        });
    }

    private static byte[] bytes(String base64) {
        return base64 == null ? null : Base64.decode(base64, Base64.DEFAULT);
    }

    /** 올릴 사진을 조각으로 받아 임시 파일에 모은다. file이 없으면 새로 만든다. */
    @PluginMethod
    public void stage(PluginCall call) {
        workers.execute(() -> {
            try {
                String name = call.getString("file");
                File f = name == null ? File.createTempFile("put", null, dir()) : temp(name);
                try (FileOutputStream out = new FileOutputStream(f, true)) {
                    out.write(bytes(call.getString("data", "")));
                }
                JSObject o = new JSObject();
                o.put("file", f.getName());
                call.resolve(o);
            } catch (Exception e) {
                call.reject("stage", "stage", e);
            }
        });
    }

    @PluginMethod
    public void discard(PluginCall call) {
        try {
            temp(call.getString("file", "")).delete();
        } catch (IOException ignored) {}
        call.resolve();
    }

    /* 로그인 정보는 기기 밖으로 꺼낼 수 없는 키(Android Keystore)로 암호화한다 */

    private static synchronized SecretKey key() throws Exception {
        KeyStore s = KeyStore.getInstance("AndroidKeyStore");
        s.load(null);
        if (s.getKey(KEY, null) instanceof SecretKey) return (SecretKey) s.getKey(KEY, null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(
            new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return g.generateKey();
    }

    /** 공유 링크를 카카오톡이나 메시지 같은 다른 앱으로 보낸다. */
    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }

    @PluginMethod
    public void seal(PluginCall call) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] data = c.doFinal(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            JSObject o = new JSObject();
            o.put("sealed", Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + "." + Base64.encodeToString(data, Base64.NO_WRAP));
            call.resolve(o);
        } catch (Exception e) {
            call.reject("seal", "seal", e);
        }
    }

    @PluginMethod
    public void unseal(PluginCall call) {
        try {
            String[] p = call.getString("sealed", "").split("\\.");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.DEFAULT)));
            JSObject o = new JSObject();
            o.put("text", new String(c.doFinal(Base64.decode(p[1], Base64.DEFAULT)), StandardCharsets.UTF_8));
            call.resolve(o);
        } catch (Exception e) {
            call.reject("unseal", "unseal", e);
        }
    }
}
