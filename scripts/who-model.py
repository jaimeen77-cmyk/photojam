"""사람별로 사진 찾기에 쓰는 얼굴 비교 모델 models/who.onnx를 만든다. AuraFace v1(fal, ResNet100, 가중치까지 Apache-2.0).

  python3 -m venv venv && venv/bin/pip install onnx onnxruntime numpy
  venv/bin/python scripts/who-model.py 임시폴더

  who  x: 1×112×112×3(-1~1, RGB, 눈, 코, 입의 자리를 맞춘 얼굴) → y: 1×512. 두 얼굴의 y가 이루는 각이 작을수록 닮았다
모델 카드: https://huggingface.co/fal/AuraFace-v1
"""
import hashlib, os, subprocess, sys, urllib.request
import onnx
from onnx import helper

TMP = os.path.abspath(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'https://huggingface.co/fal/AuraFace-v1/resolve/af6d057c9b0ec4071d4c49c80e3539258798b609/glintr100.onnx'
SHA = 'a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60'

os.makedirs(TMP, exist_ok=True); src = os.path.join(TMP, 'glintr100.onnx')
if not os.path.exists(src): urllib.request.urlretrieve(URL, src)
if hashlib.sha256(open(src, 'rb').read()).hexdigest() != SHA: sys.exit('받은 파일이 다르다: ' + src)
m = onnx.load(src); g = m.graph; old_in, old_out = g.input[0].name, g.output[0].name
for n in g.node:
    for l in (n.input, n.output):
        for i, v in enumerate(l):
            if v == old_in: l[i] = 'nchw'
            elif v == old_out: l[i] = 'y'
g.node.insert(0, helper.make_node('Transpose', ['x'], ['nchw'], perm=[0, 3, 1, 2]))
del g.input[:], g.output[:], g.value_info[:]
g.input.append(helper.make_tensor_value_info('x', 1, [1, 112, 112, 3])); g.output.append(helper.make_tensor_value_info('y', 1, [1, 512]))
big = os.path.join(TMP, 'who.onnx'); onnx.save(m, big)
subprocess.run([sys.executable, os.path.join(HERE, 'shrink-model.py'), big, os.path.join(HERE, '..', 'models', 'who.onnx')], check=True)
