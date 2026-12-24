package kr.photojam.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.Point;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * 휴대폰 안의 작업 폴더. 저장소 권한 없이, 사용자가 안드로이드 폴더 선택 화면에서 허락한 폴더만 읽고 쓴다.
 * 화면(web/folders-android.js)에는 "primary:DCIM/Camera"를 "primary/DCIM/Camera"로 바꿔 넘긴다.
 */
@CapacitorPlugin(name = "Folders")
public class FoldersPlugin extends Plugin {

    private static final String STORAGE = "com.android.externalstorage.documents";
    private static final int ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private interface Work {
        void run() throws Exception;
    }

    private final ExecutorService workers = Executors.newFixedThreadPool(4);

    private ActivityResultLauncher<IntentSenderRequest> asker;
    private PluginCall asking; // 안드로이드가 사용자에게 묻는 동안 기다리는 요청

    @Override
    public void load() {
        asker = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), r -> {
            PluginCall call = asking;
            asking = null;
            if (call == null) return;
            JSObject o = new JSObject();
            o.put("ok", r.getResultCode() == Activity.RESULT_OK);
            call.resolve(o);
        });
    }

    @Override
    protected void handleOnDestroy() {
        workers.shutdownNow();
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private void work(PluginCall call, Work w) {
        workers.execute(() -> {
            try {
                w.run();
            } catch (Exception | OutOfMemoryError e) {
                call.reject("folder", "folder", e instanceof Exception ? (Exception) e : null);
            }
        });
    }

    private static String path(String id) {
        return id.replaceFirst(":", "/").replaceFirst("/$", "");
    }

    /** 화면이 넘긴 경로를 허락받은 폴더 안의 문서로 바꾼다. 폴더 밖이면 안드로이드가 거절한다. */
    private static Uri document(PluginCall call, String key) {
        String p = call.getString(key, "");
        return DocumentsContract.buildDocumentUriUsingTree(Uri.parse(call.getString("tree", "")), p.contains("/") ? p.replaceFirst("/", ":") : p + ":");
    }

    @PluginMethod
    public void pick(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        i.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        String at = call.getString("at", "primary/DCIM");
        i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri(STORAGE, at.contains("/") ? at.replaceFirst("/", ":") : at + ":"));
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri tree = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (tree == null) {
            call.resolve();
            return;
        }
        if (!STORAGE.equals(tree.getAuthority())) {
            call.reject("folder-kind", "folder-kind");
            return;
        }
        try {
            resolver().takePersistableUriPermission(tree, ACCESS);
            JSObject o = new JSObject();
            o.put("tree", tree.toString());
            o.put("dir", path(DocumentsContract.getTreeDocumentId(tree)));
            call.resolve(o);
        } catch (Exception e) {
            call.reject("folder", "folder", e);
        }
    }

    /** 작업 폴더 목록에서 뺀 폴더의 접근 허락을 돌려준다. */
    @PluginMethod
    public void drop(PluginCall call) {
        Uri tree = Uri.parse(call.getString("tree", ""));
        for (UriPermission p : resolver().getPersistedUriPermissions()) {
            if (p.getUri().equals(tree)) resolver().releasePersistableUriPermission(tree, ACCESS);
        }
        call.resolve();
    }

    @PluginMethod
    public void scan(PluginCall call) {
        work(call, () -> {
            Uri dir = document(call, "path");
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(dir, DocumentsContract.getDocumentId(dir));
            String[] columns = { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED };
            JSArray list = new JSArray();
            try (Cursor c = resolver().query(children, columns, null, null, null)) {
                if (c == null) throw new FileNotFoundException();
                while (c.moveToNext()) {
                    JSObject o = new JSObject();
                    o.put("path", path(c.getString(0)));
                    o.put("name", c.getString(1));
                    o.put("dir", Document.MIME_TYPE_DIR.equals(c.getString(2)));
                    o.put("size", c.getLong(3));
                    o.put("time", c.getLong(4) / 1000.0);
                    list.put(o);
                }
            }
            JSObject o = new JSObject();
            o.put("list", list);
            call.resolve(o);
        });
    }

    /** ImageDecoder는 사진의 방향을 맞추고, RAW에서는 카메라가 넣어 둔 그림을 꺼낸다. */
    @PluginMethod
    public void thumb(PluginCall call) {
        work(call, () -> {
            Uri file = document(call, "path");
            int size = Math.max(64, Math.min(2048, call.getInt("size", 360)));
            Bitmap b;
            try {
                b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver(), file), (d, info, s) -> {
                    d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    d.setTargetSampleSize(Math.max(1, Math.max(info.getSize().getWidth(), info.getSize().getHeight()) / size));
                });
            } catch (IOException e) {
                b = DocumentsContract.getDocumentThumbnail(resolver(), file, new Point(size, size), null);
            }
            if (b == null) throw new IOException("thumb");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.JPEG, 85, out);
            b.recycle();
            JSObject o = new JSObject();
            o.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            call.resolve(o);
        });
    }

    /** 파일의 at부터 n바이트. 촬영 정보를 읽을 때 큰 RAW를 통째로 읽지 않게 한다. */
    @PluginMethod
    public void part(PluginCall call) {
        work(call, () -> {
            ByteBuffer b = ByteBuffer.allocate(Math.max(1, Math.min(4 << 20, call.getInt("n", 0))));
            try (ParcelFileDescriptor f = resolver().openFileDescriptor(document(call, "path"), "r")) {
                if (f == null) throw new FileNotFoundException();
                try (FileInputStream in = new FileInputStream(f.getFileDescriptor())) {
                    long at = Math.max(0, call.getInt("at", 0));
                    while (b.hasRemaining()) {
                        int n = in.getChannel().read(b, at + b.position());
                        if (n < 0) break;
                    }
                }
            }
            JSObject o = new JSObject();
            o.put("data", Base64.encodeToString(b.array(), 0, b.position(), Base64.NO_WRAP));
            call.resolve(o);
        });
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[1 << 16];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
    }

    /** 사진을 임시 폴더(NasPlugin과 같은 곳)에 복사해 화면이 읽게 한다. 다 읽으면 화면이 Nas.discard로 지운다. */
    @PluginMethod
    public void open(PluginCall call) {
        work(call, () -> {
            File f = File.createTempFile("open", null, temp());
            try (InputStream in = resolver().openInputStream(document(call, "path")); OutputStream out = new FileOutputStream(f)) {
                if (in == null) throw new FileNotFoundException();
                copy(in, out);
            } catch (Exception e) {
                f.delete();
                throw e;
            }
            JSObject o = new JSObject();
            o.put("file", f.getAbsolutePath());
            call.resolve(o);
        });
    }

    private File temp() throws IOException {
        File d = new File(getContext().getCacheDir(), "nas");
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("cache");
        return d;
    }

    /** Nas.stage로 모아 둔 파일을 고른 폴더에 새로 만든다. 같은 이름이 있으면 안드로이드가 번호를 붙여 덮어쓰지 않는다. */
    @PluginMethod
    public void save(PluginCall call) {
        work(call, () -> {
            File from = new File(temp(), new File(call.getString("file", "")).getName());
            Uri made = null;
            try (InputStream in = new FileInputStream(from)) {
                made = DocumentsContract.createDocument(resolver(), document(call, "path"), call.getString("mime", "image/jpeg"), call.getString("name", "포토잼.jpg"));
                if (made == null) throw new IOException("create");
                try (OutputStream out = resolver().openOutputStream(made)) {
                    if (out == null) throw new IOException("write");
                    copy(in, out);
                }
            } catch (Exception e) {
                if (made != null) DocumentsContract.deleteDocument(resolver(), made);
                throw e;
            }
            JSObject o = new JSObject();
            o.put("path", path(DocumentsContract.getDocumentId(made)));
            call.resolve(o);
        });
    }

    /** 안드로이드의 사진 목록(MediaStore)에서 이 파일을 가리키는 주소. 사진으로 등록되지 않은 파일이면 null. */
    private Uri photo(Uri doc) {
        Uri u = media(doc);
        if (u == null) { // 방금 생긴 파일은 아직 목록에 없을 수 있다
            String[] id = DocumentsContract.getDocumentId(doc).split(":", 2);
            File root = "primary".equals(id[0]) ? Environment.getExternalStorageDirectory() : new File("/storage", id[0]);
            CountDownLatch done = new CountDownLatch(1);
            MediaScannerConnection.scanFile(getContext(), new String[] { new File(root, id[1]).getPath() }, null, (p, found) -> done.countDown());
            try {
                if (!done.await(10, TimeUnit.SECONDS)) return null;
            } catch (InterruptedException e) {
                return null;
            }
            u = media(doc);
        }
        return u;
    }

    private Uri media(Uri doc) {
        try {
            Uri u = MediaStore.getMediaUri(getContext(), doc);
            if (u == null) return null;
            boolean video;
            try (Cursor c = resolver().query(u, new String[] { MediaStore.Files.FileColumns.MEDIA_TYPE }, null, null, null)) {
                if (c == null || !c.moveToFirst()) return null;
                video = c.getInt(0) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO; // 만들기로 만든 영상
                if (!video && c.getInt(0) != MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE) return null;
            }
            String volume = u.getPathSegments().get(0);
            return ContentUris.withAppendedId(video ? MediaStore.Video.Media.getContentUri(volume) : MediaStore.Images.Media.getContentUri(volume), ContentUris.parseId(u));
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** 휴지통에서 이 사진을 찾을 주소. 휴지통이 없거나(안드로이드 10) 사진으로 등록되지 않은 파일이면 비워서 돌려준다. */
    @PluginMethod
    public void media(PluginCall call) {
        work(call, () -> {
            Uri u = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? photo(document(call, "path")) : null;
            JSObject o = new JSObject();
            o.put("uri", u == null ? "" : u.toString());
            call.resolve(o);
        });
    }

    /** 사진들을 휴대폰의 휴지통으로 보내거나(on) 되돌린다. 안드로이드가 사용자에게 한 번 묻고, 허락하면 ok가 참이다. */
    @PluginMethod
    public void trash(PluginCall call) {
        work(call, () -> {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) throw new UnsupportedOperationException();
            List<Uri> uris = new ArrayList<>();
            for (Object u : call.getArray("uris", new JSArray()).toList()) uris.add(Uri.parse((String) u));
            PendingIntent ask = MediaStore.createTrashRequest(resolver(), uris, Boolean.TRUE.equals(call.getBoolean("on", true)));
            getActivity().runOnUiThread(() -> {
                if (asking != null) {
                    call.reject("busy", "busy");
                    return;
                }
                asking = call;
                try {
                    asker.launch(new IntentSenderRequest.Builder(ask.getIntentSender()).build());
                } catch (RuntimeException e) {
                    asking = null;
                    call.reject("folder", "folder", e);
                }
            });
        });
    }

    private boolean exists(Uri doc) {
        try (Cursor c = resolver().query(doc, new String[] { Document.COLUMN_DOCUMENT_ID }, null, null, null)) {
            return c != null && c.moveToFirst();
        } catch (RuntimeException e) {
            return false;
        }
    }

    @PluginMethod
    public void exists(PluginCall call) {
        work(call, () -> {
            JSObject o = new JSObject();
            o.put("yes", exists(document(call, "path")));
            call.resolve(o);
        });
    }

    /** 파일 하나를 아주 지운다. 휴지통으로 보낼 수 없는 사진에만, 화면에서 두 번 물은 뒤에 쓴다. */
    @PluginMethod
    public void erase(PluginCall call) {
        work(call, () -> {
            Uri doc = document(call, "path");
            if (!DocumentsContract.deleteDocument(resolver(), doc) || exists(doc)) throw new IOException("delete");
            call.resolve();
        });
    }
}
