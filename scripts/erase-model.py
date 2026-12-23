"""생성형 지우기에 쓰는 모델 models/erase.onnx를 만든다. LaMa의 Big-LaMa(github.com/advimman/lama, Samsung Research, Apache-2.0).

  curl -LO https://github.com/Sanster/models/releases/download/add_big_lama/big-lama.pt
  python3 -m venv venv && venv/bin/pip install onnx onnxruntime numpy
  venv/bin/python scripts/erase-model.py big-lama.pt 임시폴더

  erase  x: 1×4×512×512 (지울 곳을 0으로 비운 RGB 0~1, 지울 곳이 1인 마스크) → y: 1×3×512×512 (0~1)
푸리에 변환은 WebGPU에 없는 연산이라, 크기를 512로 정해 두고 행렬곱으로 바꾼다. 배치 정규화는 앞의 합성곱에 합친다.
"""
import collections, hashlib, io, os, pickle, subprocess, sys, zipfile
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

SIZE, N = 512, 64  # N: 가운데 층의 한 변
SHA = '344c77bbcb158f17dd143070d1e789f38a66c04202311ae3a258ef66667a9ea9'
src, tmp = sys.argv[1:3]; HERE = os.path.dirname(os.path.abspath(__file__))
if hashlib.sha256(open(src, 'rb').read()).hexdigest() != SHA: sys.exit('받은 파일이 다르다: ' + src)
z = zipfile.ZipFile(src); root = z.namelist()[0].split('/')[0]


class Box:  # 모델의 층. 속성만 담는다
    def __setstate__(self, d): self.__dict__.update(d)


# PyTorch 없이 가중치만 읽는다. 허락한 이름 말고는 아무것도 불러오지 않는다
class Weights(pickle.Unpickler):
    def find_class(self, module, name):
        if module.startswith('__torch__'): return Box
        if name == '_rebuild_tensor_v2': return lambda store, off, size, stride, *rest: np.lib.stride_tricks.as_strided(store[off:], size, [s * store.itemsize for s in stride]).copy()
        if name == 'OrderedDict': return collections.OrderedDict
        if name in ('FloatStorage', 'LongStorage'): return name
        raise pickle.UnpicklingError(module + '.' + name)

    def persistent_load(self, pid): return np.frombuffer(z.read(f'{root}/data/{pid[2]}'), '<f4' if pid[1] == 'FloatStorage' else '<i8')


net = Weights(io.BytesIO(z.read(root + '/data.pkl'))).load().generator.model
layer = lambda i: getattr(net, str(i))
nodes, init, n = [], {}, 0


def op(kind, inputs, **a):
    global n; n += 1; nodes.append(helper.make_node(kind, inputs, [f't{n}'], **a)); return f't{n}'


def const(name, a):
    init[name] = numpy_helper.from_array(np.ascontiguousarray(a), name); return name


def norm(bn, eps=1e-5):
    """배치 정규화를 곱하기와 더하기로 바꾼 값"""
    k = bn.weight / np.sqrt(bn.running_var + eps); return k, bn.bias - bn.running_mean * k


def conv(x, w, b=None, **a):
    name = f'w{len(init)}'; return op('Conv', [x, const(name, w.astype(np.float32))] + ([const(name + 'b', b.astype(np.float32))] if b is not None else []), kernel_shape=list(w.shape[2:]), **a)


pad = lambda x, p=1: op('Pad', [x, const(f'pad{p}', np.array([0, 0, p, p, 0, 0, p, p], np.int64))], mode='reflect')
scaled = lambda w, k: w * k[:, None, None, None]
relu = lambda x: op('Relu', [x])

# 푸리에 변환의 행렬. F = C - iS, 가로는 절반(H칸)만 쓴다
H = N // 2 + 1; t = 2 * np.pi * np.outer(np.arange(N), np.arange(N)) / N; twice = np.where(np.arange(H) % (N // 2) == 0, 1, 2)[:, None]
for name, a in {'C': np.cos(t), 'S': np.sin(t), 'Cw': np.cos(t)[:, :H], 'Sw': -np.sin(t)[:, :H], 'Ci': twice * np.cos(t)[:H], 'Si': twice * np.sin(t)[:H]}.items(): const(name, (a / np.sqrt(N)).astype(np.float32))
mul = lambda a, b: op('MatMul', [a, b])


def spectral(x, m, k):
    """사진 전체를 한꺼번에 보는 갈래"""
    s, b = norm(getattr(m.conv1, '1')); x = relu(conv(x, scaled(getattr(m.conv1, '0').weight, s), b))
    re, im = mul(x, 'Cw'), mul(x, 'Sw')
    re, im = op('Add', [mul('C', re), mul('S', im)]), op('Sub', [mul('C', im), mul('S', re)])
    # 원래는 실수와 허수를 채널마다 번갈아 둔다. 실수끼리, 허수끼리 모으도록 가중치의 순서를 바꾼다
    s, b = norm(m.fu.bn); w = scaled(m.fu.conv_layer.weight, s); order = np.r_[0:len(w):2, 1:len(w):2]
    y = relu(conv(op('Concat', [re, im], axis=1), w[order][:, order], b[order])); half = len(w) // 2
    nodes.append(helper.make_node('Split', [y, const('half', np.array([half, half], np.int64))], [y + 'r', y + 'i'], axis=1)); re, im = y + 'r', y + 'i'
    re, im = op('Sub', [mul('C', re), mul('S', im)]), op('Add', [mul('C', im), mul('S', re)])
    return conv(op('Add', [x, op('Sub', [mul(re, 'Ci'), mul(im, 'Si')])]), scaled(m.conv2.weight, k))


def block(l, g, m):
    f = m.ffc; pl, pg = pad(l), pad(g); kl, bl = norm(m.bn_l); kg, bg = norm(m.bn_g)
    return (relu(op('Add', [conv(pl, scaled(f.convl2l.weight, kl), bl), conv(pg, scaled(f.convg2l.weight, kl))])),
            relu(op('Add', [conv(pl, scaled(f.convl2g.weight, kg), bg), spectral(g, f.convg2g, kg)])))


x = 'x'
for i in range(1, 4):
    m = layer(i); k, b = norm(m.bn_l); x = relu(conv(pad(x, 3 if i == 1 else 1), scaled(m.ffc.convl2l.weight, k), b, strides=[1 if i == 1 else 2] * 2))
m = layer(4); x = pad(x); (kl, bl), (kg, bg) = norm(m.bn_l), norm(m.bn_g)
l, g = (relu(conv(x, scaled(w.weight, k), b, strides=[2, 2])) for w, k, b in ((m.ffc.convl2l, kl, bl), (m.ffc.convl2g, kg, bg)))
for i in range(5, 23):
    a, b = block(*block(l, g, layer(i).conv1), layer(i).conv2); l, g = op('Add', [l, a]), op('Add', [g, b])
x = op('Concat', [l, g], axis=1)
for i in (24, 27, 30):
    m = layer(i); k, b = norm(layer(i + 1)); name = f'up{i}'
    x = relu(op('ConvTranspose', [x, const(name, (m.weight * k[None, :, None, None]).astype(np.float32)), const(name + 'b', (m.bias * k + b).astype(np.float32))], kernel_shape=[3, 3], strides=[2, 2], pads=[1, 1, 1, 1], output_padding=[1, 1]))
m = layer(34); nodes.append(helper.make_node('Sigmoid', [conv(pad(x, 3), m.weight, m.bias)], ['y']))

info = lambda name, c: helper.make_tensor_value_info(name, TensorProto.FLOAT, [1, c, SIZE, SIZE])
m = helper.make_model(helper.make_graph(nodes, 'erase', [info('x', 4)], [info('y', 3)], list(init.values())), opset_imports=[helper.make_opsetid('', 17)]); m.ir_version = 8
onnx.checker.check_model(m); os.makedirs(tmp, exist_ok=True); big = os.path.join(tmp, 'erase.onnx'); onnx.save(m, big)
subprocess.run([sys.executable, os.path.join(HERE, 'shrink-model.py'), big, os.path.join(HERE, '..', 'models', 'erase.onnx'), '4'], check=True)
