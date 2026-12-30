// raw-worker.js가 쓰는 만큼만 LibRaw를 부르는 함수들. scripts/libraw-wasm.sh가 LibRaw와 함께 웹어셈블리로 묶는다.
// 기종 이름과 검정 값은 LibRaw의 C API에 없어서 여기서 구한다
#include <cstring>
#include "libraw/libraw.h"
#define API extern "C"
typedef libraw_data_t Lr;

// 갓 나온 기종은 색을 바꾸는 행렬이 LibRaw에 없어서 색이 흐리게 나온다. 같은 회사의 가장 가까운 기종 것을 빌린다. DNG는 파일에 적힌 것을 쓴다
class Raw : public LibRaw {
  int adobe_coeff(unsigned maker, const char *model, int inside = 0) override {
    if (LibRaw::adobe_coeff(maker, model, inside)) return 1;
    if (imgdata.idata.dng_version) return 0;
    static const struct { unsigned maker; const char *head, *use; } near[] = {
      {LIBRAW_CAMERAMAKER_Fujifilm, "GFX", "GFX 100 II"}, {LIBRAW_CAMERAMAKER_Fujifilm, "X", "X-T5"},
      {LIBRAW_CAMERAMAKER_Nikon, "Z", "Z5_2"}, {LIBRAW_CAMERAMAKER_Canon, "EOS R", "EOS R6 Mark III"},
      {LIBRAW_CAMERAMAKER_Sony, "ILCE-", "ILCE-7M5"}, {LIBRAW_CAMERAMAKER_Sony, "ILME-", "ILCE-7M5"}, {LIBRAW_CAMERAMAKER_Sony, "ZV-", "ILCE-7M5"},
      {LIBRAW_CAMERAMAKER_Panasonic, "DC-S", "DC-S1M2"}, {LIBRAW_CAMERAMAKER_Panasonic, "DC-G", "DC-G9M2"},
      {LIBRAW_CAMERAMAKER_Olympus, "", "OM-3"}, {LIBRAW_CAMERAMAKER_OmDigital, "", "OM-3"},
    };
    for (const auto &n : near) if (n.maker == maker && !strncmp(model, n.head, strlen(n.head))) return LibRaw::adobe_coeff(maker == LIBRAW_CAMERAMAKER_OmDigital ? (unsigned)LIBRAW_CAMERAMAKER_Olympus : maker, n.use, inside);
    return 0;
  }
};
API Lr *pj_new() { try { return &(new Raw())->imgdata; } catch (...) { return nullptr; } }

API const char *pj_name(Lr *l, int i) { const libraw_iparams_t &p = l->idata; return i == 0 ? p.normalized_make : i == 1 ? p.normalized_model : i == 2 ? p.make : p.model; }
// 0 원본 너비, 1 원본 높이, 2 사진 너비, 3 사진 높이, 4 왼쪽 여백, 5 위 여백, 6 회전, 7 색의 수, 8 한 줄의 바이트
API int pj_size(Lr *l, int i) {
  const libraw_image_sizes_t &s = l->sizes; const int v[] = {s.raw_width, s.raw_height, s.width, s.height, s.left_margin, s.top_margin, s.flip, l->idata.colors, (int)s.raw_pitch};
  return i >= 0 && i < 9 ? v[i] : 0;
}
API ushort *pj_raw(Lr *l) { return l->rawdata.raw_image; }
API float pj_xyz(Lr *l, int i, int j) { return l->rawdata.color.cam_xyz[i & 3][j % 3]; }
// 왼쪽 위 픽셀의 검정 값: 모두에 같은 값 + 색마다의 값 + 되풀이되는 무늬의 값
API unsigned pj_black(Lr *l) {
  const libraw_colordata_t &c = l->rawdata.color; const unsigned *k = c.cblack; int f = ((LibRaw *)l->parent_class)->COLOR(0, 0);
  return c.black + k[f & 3] + (k[4] && k[5] ? k[6] : 0);
}
API void pj_setup(Lr *l, int color, int half, int demosaic) {
  libraw_output_params_t &p = l->params; p.use_camera_wb = 1; p.output_color = color; p.output_bps = 16; p.gamm[0] = 1 / 2.4; p.gamm[1] = 12.92; p.no_auto_bright = 1; p.half_size = half;
  if (demosaic >= 0) p.user_qual = demosaic;
}
