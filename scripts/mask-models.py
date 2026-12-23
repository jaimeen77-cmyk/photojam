"""마스크의 AI 선택에 쓰는 모델 두 개를 models/에 만든다. 둘 다 가중치까지 Apache-2.0이라고 만든 곳이 밝힌 것만 쓴다.

  python3 -m venv venv && venv/bin/pip install torch "rfdetr[onnx]" onnx onnxruntime
  venv/bin/python scripts/mask-models.py 임시폴더

  objects  RF-DETR-Seg Medium (github.com/roboflow/rf-detr). 사람, 동물, 탈것 같은 COCO 80가지 물체를 하나씩 찾는다
           x: 1×3×432×432 → score: 1×200×91(시그모이드 전), mask: 1×200×108×108(시그모이드 전)
  sky      DINOv2 ViT-S/14 + ADE20K 머리(github.com/facebookresearch/dinov2) → x: 1×3×770×770, y: 1×1×55×55(0~1)
입력 x는 0~1 RGB다. 가중치는 int8로 줄여 담고, 읽을 때 float로 펴진다.
"""
import glob, os, sys, urllib.request
import numpy as np, onnx, onnxruntime, torch, torch.nn as nn, torch.nn.functional as F
from onnx import TensorProto, helper, numpy_helper

TMP = os.path.abspath(sys.argv[1]); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
DINO = 'https://dl.fbaipublicfiles.com/dinov2/dinov2_vits14/'
MEAN, STD = [.485, .456, .406], [.229, .224, .225]

def fetch(url):
    path = os.path.join(TMP, url.rsplit('/', 1)[1])
    if not os.path.exists(path): urllib.request.urlretrieve(url, path)
    return path

def shrink(m, name, size):
    """가중치를 int8로 바꿔 저장하고, 줄이기 전과 결과가 비슷한지 잰다."""
    g = m.graph; x = np.random.default_rng(0).random((1, 3, size, size), np.float32)
    names = [o.name for o in g.output]; before = onnxruntime.InferenceSession(m.SerializeToString()).run(names, {'x': x})
    weights, unpack = [], []
    for i in g.initializer:
        a = numpy_helper.to_array(i)
        if a.dtype != np.float32 or a.size < 2000 or a.ndim < 2: weights.append(i); continue
        # 행렬곱의 가중치는 마지막 축이, 합성곱은 첫 축이 출력이다. 출력마다 배율을 따로 둔다
        axis = tuple(range(a.ndim - 1)) if a.ndim == 2 else tuple(range(1, a.ndim)); s = np.abs(a).max(axis=axis, keepdims=True) / 127; s[s == 0] = 1
        weights += [numpy_helper.from_array(np.round(a / s).astype(np.int8), i.name + '_q'), numpy_helper.from_array(s.astype(np.float32), i.name + '_s')]
        unpack += [helper.make_node('Cast', [i.name + '_q'], [i.name + '_f'], to=TensorProto.FLOAT), helper.make_node('Mul', [i.name + '_f', i.name + '_s'], [i.name])]
    nodes = list(g.node); del g.node[:]; g.node.extend(unpack + nodes); del g.initializer[:]; g.initializer.extend(weights); del g.value_info[:]
    path = os.path.join(OUT, name + '.onnx'); onnx.save(m, path)
    after = onnxruntime.InferenceSession(path).run(names, {'x': x})
    print(name, os.path.getsize(path), [(n, b.shape, float(np.abs(a - b).mean())) for n, a, b in zip(names, before, after)])

class Block(nn.Module):
    def __init__(s, d=384):
        super().__init__(); part = lambda **k: nn.ModuleDict(k)
        s.norm1, s.norm2 = nn.LayerNorm(d, eps=1e-6), nn.LayerNorm(d, eps=1e-6); s.attn = part(qkv=nn.Linear(d, 3 * d), proj=nn.Linear(d, d)); s.mlp = part(fc1=nn.Linear(d, 4 * d), fc2=nn.Linear(4 * d, d))
        s.ls1, s.ls2 = (nn.ParameterDict({'gamma': nn.Parameter(torch.ones(d))}) for _ in range(2))
    def forward(s, x):
        n = x.shape[1]; q, k, v = s.attn['qkv'](s.norm1(x)).reshape(1, n, 3, 6, 64).permute(2, 0, 3, 1, 4)
        x = x + s.attn['proj'](((q * .125) @ k.transpose(-2, -1)).softmax(-1).matmul(v).transpose(1, 2).reshape(1, n, 384)) * s.ls1['gamma']
        return x + s.mlp['fc2'](F.gelu(s.mlp['fc1'](s.norm2(x)))) * s.ls2['gamma']

class Sky(nn.Module):
    """DINOv2의 마지막 네 층을 이어 붙여 칸(14px)마다 ADE20K 150가지 가운데 하늘일 확률을 낸다."""
    def __init__(s, size):
        super().__init__(); g = s.g = size // 14; w = torch.load(fetch(DINO + 'dinov2_vits14_pretrain.pth'), map_location='cpu', weights_only=True); w.pop('mask_token')
        s.patch_embed = nn.ModuleDict({'proj': nn.Conv2d(3, 384, 14, 14)}); s.cls_token = nn.Parameter(torch.zeros(1, 1, 384)); s.pos_embed = nn.Parameter(torch.zeros(1, 1 + g * g, 384))
        s.blocks = nn.ModuleList(Block() for _ in range(12)); s.norm = nn.LayerNorm(384, eps=1e-6)
        p = w['pos_embed']; grid = F.interpolate(p[:, 1:].reshape(1, 37, 37, 384).permute(0, 3, 1, 2), size=(g, g), mode='bicubic'); w['pos_embed'] = torch.cat([p[:, :1], grid.flatten(2).transpose(1, 2)], 1); s.load_state_dict(w)
        h = torch.load(fetch(DINO + 'dinov2_vits14_ade20k_ms_head.pth'), map_location='cpu', weights_only=False)['state_dict']; h = {k.removeprefix('decode_head.'): v for k, v in h.items()}
        k = h['bn.weight'] / torch.sqrt(h['bn.running_var'] + 1e-5); b = h['bn.bias'] - h['bn.running_mean'] * k; c = h['conv_seg.weight'] # 정규화를 합성곱에 합친다
        s.head = nn.Conv2d(1536, 150, 1); s.head.weight = nn.Parameter(c * k[None, :, None, None]); s.head.bias = nn.Parameter(h['conv_seg.bias'] + c[:, :, 0, 0] @ b)
        s.register_buffer('mean', torch.tensor(MEAN).reshape(1, 3, 1, 1)); s.register_buffer('std', torch.tensor(STD).reshape(1, 3, 1, 1))
    def forward(s, x):
        x = s.patch_embed['proj']((x - s.mean) / s.std).flatten(2).transpose(1, 2); x = torch.cat([s.cls_token, x], 1) + s.pos_embed; out = []
        for i, b in enumerate(s.blocks):
            x = b(x)
            if i >= 8: out.append(s.norm(x)[:, 1:].transpose(1, 2).reshape(1, 384, s.g, s.g))
        return s.head(torch.cat(out, 1)).softmax(1)[:, 2:3]

def sky(size=770):
    path = os.path.join(TMP, 'sky-raw.onnx'); torch.onnx.export(Sky(size).eval(), (torch.rand(1, 3, size, size),), path, input_names=['x'], output_names=['y'], opset_version=17, dynamo=False)
    shrink(onnx.load(path), 'sky', size)

def objects():
    from rfdetr import RFDETRSegMedium
    m = RFDETRSegMedium(pretrain_weights=fetch('https://repo.roboflow.com/rfdetr/rf-detr-seg-m-ft.pth'), device='cpu'); folder = os.path.join(TMP, 'rfdetr'); m.export(output_dir=folder, verbose=False)
    m = onnx.load(max(glob.glob(folder + '/*.onnx'), key=os.path.getmtime)); g = m.graph; print([(o.name, [d.dim_value for d in o.type.tensor_type.shape.dim]) for o in [*g.input, *g.output]])
    # 입력의 정규화를 모델 안에 넣고, 쓰지 않는 상자 출력은 뺀다
    old = g.input[0].name; size = g.input[0].type.tensor_type.shape.dim[2].dim_value; add = lambda n, v: (g.initializer.append(numpy_helper.from_array(np.array(v, np.float32).reshape(1, 3, 1, 1), n)), n)[1]
    nodes = [helper.make_node('Sub', ['x', add('x_mean', MEAN)], ['x_c']), helper.make_node('Div', ['x_c', add('x_std', STD)], [old]), *g.node, helper.make_node('Identity', ['labels'], ['score']), helper.make_node('Identity', ['masks'], ['mask'])]
    del g.node[:]; g.node.extend(nodes); del g.input[:]; g.input.append(helper.make_tensor_value_info('x', TensorProto.FLOAT, [1, 3, size, size])); del g.output[:]; g.output.extend(helper.make_tensor_value_info(n, TensorProto.FLOAT, None) for n in ('score', 'mask'))
    shrink(m, 'objects', size)

os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
with torch.no_grad(): objects(); sky()
