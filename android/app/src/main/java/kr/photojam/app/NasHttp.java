package kr.photojam.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Map;
import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * 시놀로지와 주고받는 HTTP. 무엇을 보낼지는 web/synology-core.js가 정한다.
 * 공인 인증서가 아니면 사용자가 허락한 지문(pin)과 같을 때만 연결하고, 확인 전에는 아무것도 보내지 않는다.
 * 안드로이드 기능을 쓰지 않으므로 PC의 자바에서도 시험할 수 있다.
 */
class NasHttp {

    /** code: cert, timeout, not-https, network */
    static class Failure extends Exception {

        final String code;
        final String fingerprint;

        Failure(String code, String fingerprint, Throwable cause) {
            super(code, cause);
            this.code = code;
            this.fingerprint = fingerprint;
        }
    }

    static class Reply {

        int status;
        String type = "";
        String location;
        /** 작은 응답은 bytes, 큰 응답은 file */
        byte[] bytes;
        File file;
    }

    interface Progress {
        void at(long got, long total);
    }

    private static final int SMALL = 512 * 1024;

    private final String pin;
    private final SSLSocketFactory sockets;
    private final X509TrustManager system;
    private final HostnameVerifier hostnames = HttpsURLConnection.getDefaultHostnameVerifier();
    /** 이 연결에서 거절한 인증서의 지문. 인증서 확인은 요청한 스레드에서 이뤄진다. */
    private final ThreadLocal<String> refused = new ThreadLocal<>();

    NasHttp(String pin) throws Exception {
        this.pin = pin;
        TrustManagerFactory f = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        f.init((KeyStore) null);
        X509TrustManager found = null;
        for (TrustManager t : f.getTrustManagers()) if (t instanceof X509TrustManager) found = (X509TrustManager) t;
        if (found == null) throw new IllegalStateException("trust manager");
        system = found;
        SSLContext c = SSLContext.getInstance("TLS");
        c.init(
            null,
            new TrustManager[] {
                new X509TrustManager() {
                    @Override
                    public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
                        throw new CertificateException();
                    }

                    @Override
                    public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                        try {
                            system.checkServerTrusted(chain, type);
                        } catch (CertificateException e) {
                            if (!allowed(chain[0])) throw e;
                        }
                    }

                    @Override
                    public X509Certificate[] getAcceptedIssuers() {
                        return new X509Certificate[0];
                    }
                }
            },
            null
        );
        sockets = c.getSocketFactory();
    }

    private boolean allowed(Certificate cert) {
        String fp = fingerprint(cert);
        if (fp.equals(pin)) return true;
        refused.set(fp);
        return false;
    }

    /** PC 앱과 같은 모양: AA:BB:... (SHA-256) */
    static String fingerprint(Certificate cert) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(cert.getEncoded())) s.append(s.length() > 0 ? ":" : "").append(String.format("%02X", b & 0xff));
            return s.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** body가 있으면 head, body, tail 순서로 이어서 보낸다. cut이 0보다 크면 응답을 그만큼까지만 받고 끊는다 */
    Reply send(String method, String url, Map<String, String> headers, byte[] head, File body, byte[] tail, int idle, int cut, File cache, Progress progress)
        throws Failure {
        refused.remove();
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            if (c instanceof HttpsURLConnection) {
                HttpsURLConnection s = (HttpsURLConnection) c;
                s.setSSLSocketFactory(sockets);
                s.setHostnameVerifier((host, session) -> {
                    if (hostnames.verify(host, session)) return true;
                    try {
                        return allowed(session.getPeerCertificates()[0]);
                    } catch (SSLException e) {
                        return false;
                    }
                });
            }
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(idle);
            c.setRequestMethod(method);
            // 압축하면 전체 크기를 알 수 없어 진행률이 나오지 않는다
            c.setRequestProperty("Accept-Encoding", "identity");
            for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
            if (head != null) {
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(head.length + (body == null ? 0 : body.length()) + (tail == null ? 0 : tail.length));
                try (OutputStream out = c.getOutputStream()) {
                    out.write(head);
                    if (body != null) try (InputStream in = new FileInputStream(body)) {
                        byte[] b = new byte[65536];
                        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                    }
                    if (tail != null) out.write(tail);
                }
            }
            Reply r = new Reply();
            r.status = c.getResponseCode();
            r.type = c.getContentType() == null ? "" : c.getContentType();
            r.location = c.getHeaderField("Location");
            InputStream in = r.status >= 400 ? c.getErrorStream() : c.getInputStream();
            if (read(r, in, c.getContentLengthLong(), cut, cache, progress)) c.disconnect();
            return r;
        } catch (SocketTimeoutException e) {
            throw new Failure("timeout", null, e);
        } catch (IOException e) {
            String fp = refused.get();
            if (fp != null) throw new Failure("cert", fp, e);
            throw new Failure(e instanceof SSLException ? "not-https" : "network", null, e);
        }
    }

    /** 다 받지 않고 끊었으면 true */
    private static boolean read(Reply r, InputStream in, long total, int cut, File cache, Progress progress) throws IOException {
        ByteArrayOutputStream small = new ByteArrayOutputStream();
        OutputStream out = small;
        long got = 0, last = 0;
        boolean done = false, stopped = false;
        try {
            if (in != null) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) >= 0; ) {
                    got += n;
                    if (r.file == null && got > SMALL) {
                        r.file = File.createTempFile("get", null, cache);
                        out = new FileOutputStream(r.file);
                        small.writeTo(out);
                        small = null;
                    }
                    out.write(b, 0, n);
                    long now = System.currentTimeMillis();
                    if (progress != null && now - last > 150) {
                        last = now;
                        progress.at(got, Math.max(0, total));
                    }
                    if (cut > 0 && got >= cut && got != total) {
                        stopped = true;
                        break;
                    }
                }
                if (!stopped) in.close();
            }
            if (!stopped && total >= 0 && got < total) throw new IOException("short");
            done = true;
        } finally {
            out.close();
            if (!done && r.file != null) r.file.delete();
        }
        if (r.file == null) r.bytes = small.toByteArray();
        return stopped;
    }
}
