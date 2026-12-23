# LaMa(지우개 모델)를 ONNX로 바꾼다. FFT를 행렬 곱으로 바꿔 WebGPU에서도 통째로 돌게 한다.
# 행렬은 입력으로 받으므로(web/erase.js의 fourier) 사진 크기를 256이나 512처럼 바꿔 쓸 수 있다.
#   원본: https://github.com/advimman/lama 의 big-lama (Apache-2.0),
#         TorchScript 판 https://github.com/Sanster/models/releases/download/add_big_lama/big-lama.pt
#   pip install "torch<2.9" onnx numpy   (torch.jit.load가 있는 버전)
#   python scripts/export-lama.py big-lama.pt lama.onnx && python scripts/shrink-model.py lama.onnx models/erase.onnx
import sys
import numpy as np
import onnx
import torch
from onnx import helper, numpy_helper, TensorProto
from torch.onnx import register_custom_op_symbolic

SIZE = 512
src, dst = sys.argv[1:3]


def const(g, a):
    return g.op("Constant", value_t=torch.tensor(np.ascontiguousarray(a), dtype=torch.float32))


def angles(n, k):
    return 2 * np.pi * np.outer(np.arange(n), np.arange(k)) / n


N = SIZE // 8  # FFT가 도는 특징 맵의 한 변


# 복소수는 마지막 축에 (실수, 허수)를 둔 텐서로 나타낸다
def pair(g, re, im):
    ax = lambda t: g.op("Unsqueeze", t, g.op("Constant", value_t=torch.tensor([-1])))
    return g.op("Concat", ax(re), ax(im), axis_i=-1)


def part(g, x, i):
    return g.op("Gather", x, g.op("Constant", value_t=torch.tensor(i)), axis_i=-1)


def rfftn(g, x, s, dims, norm):
    h = w = N
    a, b = angles(w, w // 2 + 1), angles(h, h)
    k = 1 / np.sqrt(h * w)
    mm = lambda p, q: g.op("MatMul", p, q)
    re, im = mm(x, const(g, np.cos(a) * k)), mm(x, const(g, -np.sin(a) * k))
    c, d = const(g, np.cos(b)), const(g, np.sin(b))
    return pair(g, g.op("Add", mm(c, re), mm(d, im)), g.op("Sub", mm(c, im), mm(d, re)))


def irfftn(g, x, s, dims, norm):
    h = w = N
    k = 1 / np.sqrt(h * w)
    twice = np.full((w // 2 + 1, 1), 2.0)
    twice[0] = twice[-1] = 1
    a, b = angles(w, w // 2 + 1).T, angles(h, h)
    mm = lambda p, q: g.op("MatMul", p, q)
    re, im = part(g, x, 0), part(g, x, 1)
    c, d = const(g, np.cos(b)), const(g, np.sin(b))
    r2, i2 = g.op("Sub", mm(c, re), mm(d, im)), g.op("Add", mm(c, im), mm(d, re))
    return g.op("Sub", mm(r2, const(g, np.cos(a) * twice * k)), mm(i2, const(g, np.sin(a) * twice * k)))


for name, fn in {"fft_rfftn": rfftn, "fft_irfftn": irfftn, "real": lambda g, x: part(g, x, 0),
                 "imag": lambda g, x: part(g, x, 1), "complex": pair}.items():
    register_custom_op_symbolic("aten::" + name, fn, 17)

m = torch.jit.load(src, map_location="cpu").eval()
size = (1, 3, SIZE, SIZE)
image, mask = torch.rand(size), (torch.rand(1, 1, SIZE, SIZE) > 0.9).float()
ax = {k: {2: "h", 3: "w"} for k in ("image", "mask", "out")}
torch.onnx.export(m, (image, mask), dst, opset_version=17, input_names=["image", "mask"], output_names=["out"], dynamic_axes=ax, dynamo=False)

# 상수로 들어간 FFT 행렬을 입력으로 바꾼다
K, k = N // 2 + 1, 1 / N
twice = np.full((K, 1), 2.0)
twice[0] = twice[-1] = 1
a, b = angles(N, K), angles(N, N)
MATS = {"cw": np.cos(a) * k, "sw": -np.sin(a) * k, "ch": np.cos(b), "sh": np.sin(b), "iw": np.cos(a.T) * twice * k, "jw": np.sin(a.T) * twice * k}
model = onnx.load(dst)
g = model.graph
rename, used = {}, set()
def match(v):
    return next((n for n, x in MATS.items() if v.shape == x.shape and np.allclose(v, x, atol=1e-6)), None)
for node in list(g.node):
    if node.op_type == "Constant" and node.attribute[0].name == "value":
        name = match(numpy_helper.to_array(node.attribute[0].t))
        if name:
            rename[node.output[0]] = name
            g.node.remove(node)
for t in list(g.initializer):
    name = match(numpy_helper.to_array(t))
    if name:
        rename[t.name] = name
        g.initializer.remove(t)
assert set(rename.values()) == set(MATS), rename.values()
for node in g.node:
    for i, x in enumerate(node.input):
        node.input[i] = rename.get(x, x)
dims = {"cw": ("n", "k"), "sw": ("n", "k"), "ch": ("n", "n"), "sh": ("n", "n"), "iw": ("k", "n"), "jw": ("k", "n")}
g.input.extend(helper.make_tensor_value_info(n, TensorProto.FLOAT, d) for n, d in dims.items())
del g.value_info[:]
onnx.save(model, dst)
