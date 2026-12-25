"""시험용 사진을 만든다: python3 verify/photos.py 폴더
scikit-image에 든 저작권이 풀린 사진(NASA의 우주비행사와 로켓, 고양이, 커피, 오토바이)을 PyPI에서 받아 키우고, 그중 하나로 RAW(DNG)를 만든다.
DNG는 진짜 카메라의 RAW가 아니다. Pillow와 numpy가 필요하다."""
import io, os, struct, subprocess, sys, tempfile, zipfile
import numpy as np
from PIL import Image, ImageEnhance

out = sys.argv[1]
os.makedirs(os.path.join(out, '여행'), exist_ok=True)
tmp = tempfile.mkdtemp()
subprocess.run([sys.executable, '-m', 'pip', 'download', '-q', '--no-deps', '--only-binary', ':all:', '--python-version', '3.12', 'scikit-image==0.26.0', '-d', tmp], check=True)
wheel = zipfile.ZipFile(os.path.join(tmp, os.listdir(tmp)[0]))
get = lambda n: Image.open(io.BytesIO(wheel.read('skimage/data/' + n))).convert('RGB')


def grow(im, side):
    k = side / max(im.size)
    im = im.resize((round(im.width * k) // 2 * 2, round(im.height * k) // 2 * 2), Image.LANCZOS)
    a = np.asarray(im).astype(np.int16) + np.random.default_rng(1).integers(-4, 5, (im.height, im.width, 1), dtype=np.int16)
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def dng(im, path):
    a = np.asarray(im)
    lin = (np.linspace(0, 1, 256) ** 2.2 * 60000).astype('<u2')
    px = np.empty(a.shape[:2], '<u2')
    for y, x, c in ((0, 0, 0), (0, 1, 1), (1, 0, 1), (1, 1, 2)):
        px[y::2, x::2] = lin[a[y::2, x::2, c]]
    h, w = px.shape
    rat = lambda v: b''.join(struct.pack('<ii', int(n * 10000), 10000) for n in v)
    s, l = lambda *v: (3, struct.pack('<%dH' % len(v), *v), len(v)), lambda *v: (4, struct.pack('<%dI' % len(v), *v), len(v))
    t = lambda v: (2, v.encode() + b'\0', len(v) + 1)
    # sRGB에 가까운 카메라로 친다 (XYZ에서 카메라 색으로 가는 행렬)
    m = [3.1339, -1.6169, -.4906, -.9788, 1.9161, .0335, .0719, -.2290, 1.4052]
    tags = {254: l(0), 256: l(w), 257: l(h), 258: s(16), 259: s(1), 262: s(32803), 271: t('Photojam'), 272: t('Verify'), 273: l(0), 274: s(1), 277: s(1), 278: l(h), 279: l(w * h * 2),
            33421: s(2, 2), 33422: (1, bytes([0, 1, 1, 2]), 4), 50706: (1, bytes([1, 4, 0, 0]), 4), 50708: t('Photojam Verify'), 50717: l(60000), 50721: (10, rat(m), 9), 50728: (5, rat([1, 1, 1]), 3), 50778: s(23)}
    at = 8 + 2 + len(tags) * 12 + 4
    tail = b''
    size = at + sum(len(d) + len(d) % 2 for _, d, _ in tags.values() if len(d) > 4)
    tags[273] = l(size)
    ifd = struct.pack('<H', len(tags))
    for k in sorted(tags):
        kind, d, n = tags[k]
        if len(d) > 4:
            ifd += struct.pack('<HHII', k, kind, n, at + len(tail)); tail += d + b'\0' * (len(d) % 2)
        else:
            ifd += struct.pack('<HHI', k, kind, n) + d.ljust(4, b'\0')
    with open(path, 'wb') as f:
        f.write(b'II*\0\x08\0\0\0' + ifd + b'\0\0\0\0' + tail); f.write(px.tobytes())


save = lambda im, n: im.save(os.path.join(out, n), quality=92)
save(grow(get('astronaut.png'), 1800), '인물.jpg')
save(grow(get('chelsea.png'), 2000), '고양이.jpg')
save(ImageEnhance.Brightness(grow(get('coffee.png'), 2400)).enhance(.45), '어두운 커피.jpg')
save(grow(get('rocket.jpg'), 2000), '여행/로켓.jpg')
save(grow(get('motorcycle_left.png'), 2000), '여행/오토바이.jpg')
dng(grow(get('coffee.png'), 3000), os.path.join(out, '여행/커피 RAW.dng'))
# 속도를 재는 2400만 화소. 첫 화면의 목록을 어지럽히지 않게 다른 폴더에 둔다
os.makedirs(os.path.join(out, '큰 사진'), exist_ok=True)
save(grow(get('coffee.png'), 6000), '큰 사진/2400만.jpg')
save(grow(get('astronaut.png').crop((0, 60, 512, 401)), 6000), '큰 사진/2400만 둘째.jpg')
dng(grow(get('coffee.png'), 6000), os.path.join(out, '큰 사진/2400만 RAW.dng'))
