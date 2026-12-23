# Real-ESRGAN의 작은 모델(realesr-general-x4v3, BSD-3-Clause)을 앱에서 쓸 ONNX로 바꾼다.
# 사진을 네 배로 키운 뒤 절반으로 줄여 두 배로 내보낸다. 가중치는 float16으로 담고 읽을 때 float로 되돌린다.
#   pip install onnx numpy
#   curl -LO https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth
#   python scripts/super-model.py realesr-general-x4v3.pth models/super.onnx
import collections, io, pickle, sys, zipfile
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

src, dst = sys.argv[1:3]
z = zipfile.ZipFile(src)
root = z.namelist()[0].split("/")[0]


# PyTorch 없이 가중치만 읽는다. 허락한 이름 말고는 아무것도 불러오지 않는다
class Weights(pickle.Unpickler):
    def find_class(self, module, name):
        if name == "_rebuild_tensor_v2":
            return lambda store, off, size, stride, *rest: store[off:off + int(np.prod(size))].reshape(size)
        if name == "OrderedDict":
            return collections.OrderedDict
        if name == "FloatStorage":
            return name
        raise pickle.UnpicklingError(module + "." + name)

    def persistent_load(self, pid):
        return np.frombuffer(z.read(f"{root}/data/{pid[2]}"), "<f4")


w = Weights(io.BytesIO(z.read(root + "/data.pkl"))).load()
w = w.get("params", w)
nodes, init = [], []


def const(name, a):
    init.append(numpy_helper.from_array(a.astype(np.float16), name + "_h"))
    nodes.append(helper.make_node("Cast", [name + "_h"], [name], to=TensorProto.FLOAT))
    return name


x = "inp"
last = max(int(k.split(".")[1]) for k in w)
for i in range(last + 1):
    p = w[f"body.{i}.weight"]
    if p.ndim == 4:
        nodes.append(helper.make_node("Conv", [x, const(f"w{i}", p), const(f"b{i}", w[f"body.{i}.bias"])], [f"x{i}"], kernel_shape=[3, 3], pads=[1, 1, 1, 1]))
    else:
        nodes.append(helper.make_node("PRelu", [x, const(f"p{i}", p.reshape(-1, 1, 1))], [f"x{i}"]))
    x = f"x{i}"
init.append(numpy_helper.from_array(np.array([1, 1, 4, 4], np.float32), "scale"))
nodes += [helper.make_node("DepthToSpace", [x], ["up"], blocksize=4, mode="CRD"),
          helper.make_node("Resize", ["inp", "", "scale"], ["near"], mode="nearest", coordinate_transformation_mode="asymmetric", nearest_mode="floor"),
          helper.make_node("Add", ["up", "near"], ["big"]),
          helper.make_node("AveragePool", ["big"], ["out"], kernel_shape=[2, 2], strides=[2, 2])]
g = helper.make_graph(nodes, "super", [helper.make_tensor_value_info("inp", TensorProto.FLOAT, [1, 3, "h", "w"])], [helper.make_tensor_value_info("out", TensorProto.FLOAT, [1, 3, "H", "W"])], init)
m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)])
m.ir_version = 8
onnx.checker.check_model(m)
onnx.save(m, dst)
