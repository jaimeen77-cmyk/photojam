"""인물수정과 사진 고르기에 쓰는 모델 다섯 개를 models/에 만든다. 모두 구글 MediaPipe의 모델이고, 모델 카드에 Apache-2.0이라고 적혀 있다.

  python3 -m venv venv && venv/bin/pip install tensorflow-cpu tf2onnx onnx onnxruntime numpy
  venv/bin/python scripts/face-models.py 임시폴더

  face       BlazeFace 가까운 거리용. 얼굴 자리 찾기   x: 1×128×128×3(-1~1) → box: 1×896×16, score: 1×896×1(시그모이드 전)
  landmarks  Face Mesh V2. 얼굴의 점 478개            x: 1×256×256×3(0~1) → points: 1×1×1×1434(256 기준 x, y, z), score: 1×1×1×1(0~1)
  skin       Selfie Multiclass. 칸마다 배경, 머리카락, 몸 피부, 얼굴 피부, 옷, 그 밖  x: 1×256×256×3(0~1) → y: 1×256×256×6(합이 1)
  pose       BlazePose GHUM Lite. 몸의 점 33개와 보조 점   x: 1×256×256×3(0~1) → points: 1×195(39개의 x, y, z, 보이는 정도, 있는 정도), score: 1×1(0~1)
  blink      Blendshape V2. 표정 52가지의 세기. 9와 10이 왼쪽, 오른쪽 눈을 감은 정도   x: 1×146×2(얼굴의 점 146개의 픽셀 자리) → y: 52(0~1)
모델 카드: https://storage.googleapis.com/mediapipe-assets/ 아래의
  Model Card BlazePose GHUM 3D.pdf, MediaPipe BlazeFace Model Card (Short Range).pdf, Model Card MediaPipe Face Mesh V2.pdf, Model Card Multiclass Segmentation.pdf, Model Card Blendshape V2.pdf
"""
import os, subprocess, sys, urllib.request, zipfile
import onnx

TMP = os.path.abspath(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'models')
URL = 'https://storage.googleapis.com/mediapipe-models/'

def fetch(path):
    f = os.path.join(TMP, path.rsplit('/', 1)[1])
    if not os.path.exists(f): urllib.request.urlretrieve(URL + path, f)
    return f

def rename(m, names):
    """모델의 입력과 출력 이름을 바꾸고, 안 쓰는 출력은 뺀다."""
    for old, new in names.items():
        for n in m.graph.node:
            for l in (n.input, n.output):
                for i, v in enumerate(l):
                    if v == old: l[i] = new
        for v in [*m.graph.input, *m.graph.output]:
            if v.name == old: v.name = new
    out = [o for o in m.graph.output if o.name in names.values()]; del m.graph.output[:]; m.graph.output.extend(out)
    need, keep = {o.name for o in out}, []  # 빼낸 출력에만 쓰이던 계산을 지운다
    for n in reversed(m.graph.node):
        if any(o in need for o in n.output): keep.append(n); need |= set(n.input)
    nodes, init = keep[::-1], [t for t in m.graph.initializer if t.name in need]
    del m.graph.node[:], m.graph.initializer[:], m.graph.value_info[:]; m.graph.node.extend(nodes); m.graph.initializer.extend(init)

os.makedirs(TMP, exist_ok=True)
with zipfile.ZipFile(fetch('face_landmarker/face_landmarker/float16/1/face_landmarker.task')) as z: z.extractall(TMP)
with zipfile.ZipFile(fetch('pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task')) as z: z.extract('pose_landmarks_detector.tflite', TMP)
skin = fetch('image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite')
for name, src, names in [
    ('face', os.path.join(TMP, 'face_detector.tflite'), {'input': 'x', 'regressors': 'box', 'classificators': 'score'}),
    ('landmarks', os.path.join(TMP, 'face_landmarks_detector.tflite'), {'input_12': 'x', 'Identity': 'points', 'Identity_1': 'score'}),
    ('pose', os.path.join(TMP, 'pose_landmarks_detector.tflite'), {'input_1': 'x', 'Identity': 'points', 'Identity_1': 'score'}),
    ('blink', os.path.join(TMP, 'face_blendshapes.tflite'), {'serving_default_input_points:0': 'x', 'StatefulPartitionedCall:0': 'y'}),
    ('skin', skin, {'input_29': 'x', 'Identity': 'y'})]:
    big = os.path.join(TMP, name + '.onnx')
    subprocess.run([sys.executable, '-m', 'tf2onnx.convert', '--tflite', src, '--output', big, '--opset', '17'], check=True)
    m = onnx.load(big); rename(m, names); onnx.save(m, big)
    subprocess.run([sys.executable, os.path.join(HERE, 'shrink-model.py'), big, os.path.join(OUT, name + '.onnx')], check=True)
