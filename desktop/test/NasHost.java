package kr.photojam.app;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** 휴대폰 앱의 통신 코드(NasHttp.java)를 PC의 자바에서 돌린다. 한 줄에 요청 하나: 탭으로 나눈 base64 칸들. */
public class NasHost {

    public static void main(String[] a) throws Exception {
        Map<String, NasHttp> clients = new HashMap<>();
        File dir = new File(a[0]);
        PrintStream out = System.out;
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        for (String line; (line = in.readLine()) != null; ) {
            String[] f = line.split("\t", -1);
            for (int i = 1; i < f.length; i++) f[i] = f[i].equals("-") ? null : new String(Base64.getDecoder().decode(f[i]), StandardCharsets.ISO_8859_1);
            NasHttp http = clients.computeIfAbsent(f[1], p -> { try { return new NasHttp(p); } catch (Exception e) { throw new RuntimeException(e); } });
            new Thread(() -> {
                String r;
                try {
                    Map<String, String> h = new HashMap<>();
                    for (String s : f[4].split("\n")) if (!s.isEmpty()) h.put(s.substring(0, s.indexOf(':')), s.substring(s.indexOf(':') + 1));
                    NasHttp.Reply x = http.send(f[2], f[3], h, bytes(f[5]), f[6] == null ? null : new File(dir, f[6]), bytes(f[7]), 60000, f[8] == null ? 0 : Integer.parseInt(f[8]), dir, null);
                    r = "ok\t" + x.status + "\t" + x.type + "\t" + (x.location == null ? "" : x.location) + "\t" + (x.file == null ? "" : x.file.getName()) + "\t" + (x.bytes == null ? "" : Base64.getEncoder().encodeToString(x.bytes));
                } catch (NasHttp.Failure e) {
                    r = "fail\t" + e.code + "\t" + (e.fingerprint == null ? "" : e.fingerprint);
                } catch (Throwable e) {
                    e.printStackTrace();
                    r = "fail\tunknown\t";
                }
                synchronized (out) { out.println(f[0] + "\t" + r); out.flush(); }
            }).start();
        }
    }

    static byte[] bytes(String s) {
        return s == null ? null : s.getBytes(StandardCharsets.ISO_8859_1);
    }
}
