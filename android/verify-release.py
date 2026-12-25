"""켜져 있는 가상 휴대폰에서 배포용 APK를 사람처럼 눌러 보며 확인한다(.github/workflows/compare.yml).
사용법: verify-release.py 파일.apk 버전 [앞버전.apk 앞버전]
배포용 앱은 디버그가 꺼져 있어 desktop/test/android.js로는 속을 볼 수 없다. 그래서 화면의 글자를 읽고 누른다.
환경 변수 REF가 있으면 배포 전의 앱이라 서명이 달라, 덮어 깔지 않고 새로 깐다. LATEST=true면 앞 버전이 새 버전을 알아보는지도 본다.
"""
import html, io, os, re, statistics, subprocess, sys, tempfile, time

from PIL import Image, ImageChops, ImageStat

APP, SHOTS, ALBUM = 'kr.photojam.app', os.environ.get('SHOTS', '.'), '/sdcard/Pictures/포토잼'

SAMPLE = os.path.join(os.path.dirname(__file__), '../web/sample.jpg')


def adb(*a, check=True):
    p = subprocess.run(['adb', *a], capture_output=True, timeout=300)
    if check and p.returncode:
        raise RuntimeError(f'adb {" ".join(a)}: {(p.stderr + p.stdout).decode("utf8", "replace")[-500:]}')
    return p.stdout


def shot(name):
    with open(os.path.join(SHOTS, name + '.png'), 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p'))


def nodes():
    """화면에 보이는 앱의 (글자, 가운데 x, y)."""
    ui = adb('exec-out', 'uiautomator', 'dump', '/dev/tty', check=False).decode('utf8', 'replace')
    out = []
    for n in re.findall(r'<node [^>]*>', ui):
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not b or f'package="{APP}"' not in n:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        for k in ('text', 'content-desc'):
            t = re.search(rf' {k}="([^"]*)"', n)
            if t and t[1] and x2 > x1 and y2 > y1:
                out.append((html.unescape(t[1]), (x1 + x2) // 2, (y1 + y2) // 2))
    return out


def find(pattern, wait=120):
    end, seen = time.time() + wait, []
    while time.time() < end:
        seen = nodes()
        hit = [n for n in seen if re.search(pattern, n[0])]
        if hit:
            return hit[-1]
        time.sleep(2)
    raise AssertionError(f'화면에서 찾지 못함: {pattern}\n보이는 글자: {[n[0] for n in seen]}')


def ready():
    """예시 사진이 다 열릴 때까지 기다린다."""
    find('^내보내기$')
    for _ in range(60):
        time.sleep(2)
        if not [n for n in nodes() if re.search('준비하고 있어요|여는 중', n[0])]:
            time.sleep(3)
            return
    raise AssertionError('사진 여는 중에서 멈춤')


def tap(pattern, wait=120):
    t, x, y = find(pattern, wait)
    print('누름:', t, flush=True)
    adb('shell', 'input', 'tap', str(x), str(y))


def installed():
    m = re.search(r'versionName=(\S+)', adb('shell', 'dumpsys', 'package', APP).decode())
    return m and m[1]


def start():
    adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity')


def launch_ms():
    """꺼진 앱을 켜는 시간(안드로이드가 잰 TotalTime). 여섯 번 재서 첫 번은 뺀 가운데 값."""
    got = []
    for _ in range(6):
        adb('shell', 'am', 'force-stop', APP)
        time.sleep(2)
        o = adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity').decode()
        got.append(int(re.search(r'TotalTime: (\d+)', o)[1]))
        time.sleep(4)
    return statistics.median(got[1:])


def alive():
    assert adb('shell', 'pidof', APP, check=False).strip(), '앱이 꺼져 있음'
    crash = adb('logcat', '-d', '-b', 'crash').decode('utf8', 'replace')
    assert APP not in crash, '앱이 죽은 기록이 있음\n' + crash[-3000:]


def main(apk, version, old=None, prev=None):
    adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')
    adb('logcat', '-c', check=False)
    was = None
    if old:
        adb('install', old)
        assert installed() == prev, installed()
        start()
        ready()
        if os.environ.get('LATEST') == 'true':
            find('새 버전.*' + re.escape(version))
            print(f'업데이트 알림 확인 완료: {prev}이 공개된 {version}을 알아봄')
        was = launch_ms()
        ready()
        shot('1-앞버전')  # 새 버전의 2-실행과 견주어 본다
        adb('shell', 'am', 'force-stop', APP)
        if os.environ.get('REF'):
            adb('uninstall', APP)
    adb('install', '-r', apk)
    assert installed() == version, installed()
    print('설치 확인 완료:', version, f'({prev} 위에 덮어 설치)' if old and not os.environ.get('REF') else '(새로 설치)', flush=True)

    start()
    ready()
    shot('2-실행')
    alive()
    print('켜기 확인 완료', flush=True)

    # 예시 사진을 갤러리에 내보낸다
    tap('^내보내기$')
    find('이미지 유형|파일 이름|품질')
    time.sleep(2)
    shot('3-내보내기')
    tap('^내보내기$')
    find('내보냈어요')
    shot('4-저장')
    names = [n.strip() for n in adb('shell', 'ls', ALBUM).decode().split('\n') if n.strip().endswith('.jpg')]
    assert names, '갤러리에 파일이 없음'
    with tempfile.TemporaryDirectory() as d:  # 이름에 빈칸이 있어 cat 대신 pull로 받는다
        adb('pull', f'{ALBUM}/{names[0]}', d + '/a.jpg')
        data = open(d + '/a.jpg', 'rb').read()
    assert len(data) > 50000 and data[:2] == b'\xff\xd8' and data[-2:] == b'\xff\xd9', f'{names[0]}: {len(data)}바이트'
    print(f'갤러리 저장 확인 완료: {names[0]} {len(data)}바이트', flush=True)
    # 보정하지 않고 내보냈으니 원본과 색이 같아야 한다
    a, b = (Image.open(f).convert('RGB') for f in (SAMPLE, io.BytesIO(data)))
    assert a.size == b.size, (a.size, b.size)
    off = statistics.mean(ImageStat.Stat(ImageChops.difference(a, b)).mean)
    print(f'내보낸 사진의 색 차이: {off:.2f} (0~255)', flush=True)
    b.save(os.path.join(SHOTS, '5-내보낸 사진.png'))
    alive()

    now = launch_ms()
    assert off < 4, '내보낸 사진의 색이 원본과 다름'
    if was:
        bad = now > was * 1.5 and now - was > 500
        print(f'성능 안드로이드 앱 켜기: 앞 {was / 1000:.2f}초, 새 {now / 1000:.2f}초 ({(now / was - 1) * 100:+.0f}%){" 느려짐" if bad else ""}')
        assert not bad, '앱이 켜지는 시간이 50% 넘게 늘었어요'


try:
    main(*sys.argv[1:])
except BaseException:
    shot('fail')
    print(adb('logcat', '-d', '-t', '200', '*:E', check=False).decode('utf8', 'replace'))
    raise
