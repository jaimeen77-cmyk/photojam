# ONNX 모델의 용량을 줄인다: 큰 가중치를 채널별 int8로 저장하고, 앱이 읽을 때 Cast와 Mul로 float에 되돌린다.
# 계산은 그대로 float라서 WebGPU와 WASM 모두에서 같은 연산만 쓴다.
#   pip install onnx numpy onnxruntime
#   python scripts/shrink-model.py 원본.onnx models/이름.onnx [끝에서 float16으로 둘 합성곱의 수]
import os
import sys
import tempfile
import numpy as np
import onnx
import onnxruntime as ort
from onnx import helper, numpy_helper, TensorProto

src, dst = sys.argv[1:3]
tail = int(sys.argv[3]) if len(sys.argv) > 3 else 0

# 상수 계산을 미리 끝내 노드를 줄인다
opt = ort.SessionOptions()
opt.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
opt.optimized_model_filepath = os.path.join(tempfile.mkdtemp(), "basic.onnx")
ort.InferenceSession(src, opt, providers=["CPUExecutionProvider"])
m = onnx.load(opt.optimized_model_filepath)
g = m.graph
uses = {}
for n in g.node:
    for i, name in enumerate(n.input):
        uses.setdefault(name, []).append((n, i))

big = lambda n: n.op_type.startswith("Conv") or n.op_type == "Gemm" and any(a.name == "transB" and a.i for a in n.attribute)
convs = [n.input[1] for n in g.node if n.op_type.startswith("Conv")]
first = {*convs[:6], *convs[len(convs) - tail:]}
keep, head, seen, same = [], [], {}, {}
for t in g.initializer:
    a = numpy_helper.to_array(t)
    # 합성곱과 Gemm(transB=1)의 가중치만 줄인다. FFT 행렬 같은 나머지는 정확해야 하므로 그대로 두고, 똑같은 것은 하나만 남긴다
    if a.dtype != np.float32 or a.size < 1024 or not all(big(n) and i == 1 for n, i in uses.get(t.name, [])):
        key = (a.dtype.str, a.shape, a.tobytes())
        if key in seen:
            same[t.name] = seen[key]
        else:
            seen[key] = t.name
            keep.append(t)
        continue
    # 앞쪽 합성곱은 오차가 끝까지 번지므로 float16으로 둔다. 끝쪽은 그림에 바로 드러나서, 고른 하늘에 격자무늬가 보이는 모델에서만 둔다
    if t.name in first:
        keep.append(numpy_helper.from_array(a.astype(np.float16), t.name + "_h"))
        head.append(helper.make_node("Cast", [t.name + "_h"], [t.name], to=TensorProto.FLOAT))
        continue
    # ConvTranspose의 출력 채널은 둘째 축, 나머지는 첫째 축
    axis = 1 if any(n.op_type == "ConvTranspose" for n, _ in uses.get(t.name, [])) and a.shape[1] > 1 else 0
    other = tuple(i for i in range(a.ndim) if i != axis)
    scale = np.maximum(np.abs(a).max(axis=other, keepdims=True), 1e-12) / 127
    q = np.clip(np.round(a / scale), -127, 127).astype(np.int8)
    keep += [numpy_helper.from_array(q, t.name + "_q"), numpy_helper.from_array(scale.astype(np.float32), t.name + "_s")]
    head += [helper.make_node("Cast", [t.name + "_q"], [t.name + "_f"], to=TensorProto.FLOAT),
             helper.make_node("Mul", [t.name + "_f", t.name + "_s"], [t.name])]
for n in g.node:
    for i, name in enumerate(n.input):
        n.input[i] = same.get(name, name)
nodes = head + list(g.node)
del g.initializer[:], g.node[:], g.value_info[:]
g.initializer.extend(keep)
g.node.extend(nodes)
onnx.checker.check_model(m)
onnx.save(m, dst)
