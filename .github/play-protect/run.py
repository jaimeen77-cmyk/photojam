"""파일 앱에서 APK를 눌러 설치하고 Play 프로텍트가 보여 주는 화면을 기록한다."""
import re, subprocess, sys, time
from pathlib import Path

shots, apks = Path(sys.argv[1]), sys.argv[2:]
APP = 'kr.photojam.app'


def adb(*a, binary=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120)
    return r.stdout if binary else r.stdout.decode(errors='replace')


def screen():
    nodes = re.findall(r'<node [^>]*>', adb('exec-out', 'uiautomator', 'dump', '/dev/tty'))
    out = []
    for n in nodes:
        t, b = re.search(r' text="([^"]*)"', n), re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if t and b and t[1]:
            x1, y1, x2, y2 = map(int, b.groups())
            out.append((t[1], (x1 + x2) // 2, (y1 + y2) // 2))
    return out


def tap(node):
    print('  누름:', node[0], flush=True)
    adb('shell', 'input', 'tap', str(node[1]), str(node[2]))


adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')
print('package verifier:', adb('shell', 'settings', 'get', 'global', 'package_verifier_user_consent').strip())
for p in ('com.google.android.documentsui', 'com.android.documentsui'):
    adb('shell', 'appops', 'set', p, 'REQUEST_INSTALL_PACKAGES', 'allow')
for i, apk in enumerate(apks):
    name = f'{i}-{Path(apk).stem}'
    print('=====', name, flush=True)
    adb('uninstall', APP)
    adb('shell', 'rm -f /sdcard/Download/*.apk')
    adb('push', apk, f'/sdcard/Download/{name}.apk')
    adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', f'file:///sdcard/Download/{name}.apk')
    adb('logcat', '-c')
    for p in ('com.google.android.documentsui', 'com.google.android.packageinstaller'):
        adb('shell', 'am', 'force-stop', p)
    adb('shell', 'input', 'keyevent', 'HOME')
    adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-t', 'vnd.android.document/root', '-d',
        'content://com.android.externalstorage.documents/root/primary')
    last, pressed, end, result = None, False, time.time() + 210, '시간 안에 끝나지 않음'
    while time.time() < end:
        time.sleep(2)
        now = screen()
        texts = [n[0] for n in now]
        if texts != last:
            print('  화면:', ' | '.join(texts)[:600], flush=True)
            (shots / f'{name}-{int(time.time())}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
            last = texts
        joined = ' '.join(texts)
        if re.search(r'blocked|harmful|unsafe|scan recommended|install anyway|more details', joined, re.I):
            result = '경고: ' + ' | '.join(texts)
            break
        if pressed and APP in adb('shell', 'pm', 'list', 'packages', APP):
            result = '경고 없이 설치됨'
            break
        find = lambda pat: next((n for n in now if re.fullmatch(pat, n[0], re.I)), None)
        hit = find(r'install') or find(re.escape(name) + r'(\.apk)?') or find(r'downloads?')
        if hit and not (pressed and hit[0].lower() == 'install'):
            pressed = pressed or hit[0].lower() == 'install'
            tap(hit)
    print('결과', name, '->', result, flush=True)
    log = adb('logcat', '-d')
    (shots / f'{name}.log').write_text(log)
    lines = [l for l in log.splitlines() if 'VerifyApps' in l]
    print('  검사 기록', len(lines), '줄' if lines else '줄: Play 프로텍트가 검사하지 않음')
    for line in lines[-25:]:
        print('   ', line[:300])
    for _ in range(3):
        adb('shell', 'input', 'keyevent', 'BACK')
