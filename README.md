# 포토잼

라이트룸 같은 사진 보정 앱입니다. 보정 화면 하나를 웹, 안드로이드 앱, 윈도우 앱, 시놀로지에 까는 웹 버전에서 함께 씁니다.

## 되는 것

- 사진과 RAW 불러오기, 빛·색·효과 조절, 자르기와 회전, 원본 비교, 실행 취소
- 보정 전후 비교: 누르는 동안 원본 보기, 선을 좌우로 끌어 한 사진에서 비교하기(비교선, Shift+Y), 보정 전 사진과 보정 후 사진을 나란히 보기(나란히, Y). 휴대폰처럼 좁고 긴 화면에서는 위아래로 나눌 때 더 크게 보이면 위아래로 나눕니다
- 보정 탭: 기본, 곡선, 색상 혼합, 색 보정(색상환), 세부 사항, 광학, 효과, 색 보정(원색)이 처음에는 닫혀 있고, 누르면 펴집니다. 값 옆의 세모를 누르면 딸린 막대가 나옵니다
- 사진 위에서 고르기: 흰색 균형, 곡선, 색상 혼합, 포인트 색상, 해의 자리는 사진을 눌러서 정합니다
- 세부 사항: 선명하게(반경, 세부 사항, 마스크), 수동 노이즈 감소, AI 노이즈 축소, AI 선명 효과. RAW 세부 정보는 RAW를 더 정교한 방법으로 다시 현상하고(PC에서만), 슈퍼 해상도는 원본 크기로 저장할 때 AI로 가로세로를 두 배로 키웁니다
- 효과: 비네팅, 그레인, 광선(확산, 블룸, 헐레이션, 모션, 스트릭), 수퍼샤프, 태양광선(해에 가까울수록 밝아지고 빛이 안 닿는 곳은 어두워짐), 트와일라이트 인핸서, 대기(안개, 층안개, 옅은 안개, 연무), 매직라이트(작은 불빛을 찾아 빛줄기를 더함), 신비로운 효과, 글로우(소프트 포커스, 글로우, 오톤, 소프트 오톤). 다른 프로그램의 같은 이름 효과와 결과가 똑같지는 않습니다
- 카메라 프로필: RAW에 라이트룸의 카메라 프로필(.dcp, 예: 카메라 SH, PT, ST)을 골라 씁니다. 윈도우 앱은 그 PC에 깔린 라이트룸에서 저절로 찾고, 그 밖의 기기에서는 .dcp 파일을 추가합니다. 프로필 파일은 어도비 것이라 앱과 저장소에 넣지 않습니다. JPEG에도 쓸 수 있습니다. 카메라가 이미 입힌 색을 풀고 고른 프로필을 다시 입히므로 RAW에 쓴 것과 비슷하지만 똑같지는 않습니다. 자기 카메라에 없는 프로필은 소니 a1 II의 것을 씁니다
- 사전 설정: 라이트룸 사전 설정(.xmp)을 여러 개 한꺼번에 불러와 쓰고, 지금 보정을 새 사전 설정으로 저장합니다. 파일에 든 값만 바꾸고, 포토잼에 없거나 다르게 보일 수 있는 것은 고를 때 알려 줍니다. AI 마스크는 사진마다 다시 찾습니다. 같은 숫자라도 라이트룸과 색이 똑같지는 않습니다
- 프리셋 적용 강도: 고른 프리셋을 0~200%로 약하게 하거나 세게 합니다. 0은 고르기 전, 100은 프리셋 그대로입니다. 프리셋이 넣은 마스크의 세기도 함께 바뀌고, 고른 뒤에 손으로 고친 값과 자르기, 렌즈 교정은 그대로 둡니다
- 보정 복사: 옮길 항목을 골라 복사하고 다른 사진에 붙여넣습니다(Ctrl+Shift+C, Ctrl+Shift+V)
- 조절 막대: 손잡이를 두 번 누르면 그 항목만 초기화. 휴대폰에서는 손잡이를 옆으로 끌 때만 값이 바뀌고, 오른쪽 손잡이를 위아래로 끌어 기능을 넘깁니다
- 광학: 색수차 제거(소니 RAW는 파일에 든 값, 나머지는 사진에서 재서), 언저리 색 제거, 렌즈 교정. 렌즈 교정은 RAW에 카메라가 적어 둔 값을 씁니다(소니 ARW: 왜곡과 주변부 밝기, 루믹스 RW2: 왜곡). 외부 렌즈 데이터는 쓰지 않습니다
- 수평 맞추기: 자동, 수평, 수직, 전체, 안내선과 세로·가로 원근
- 마스크: 브러시, 선형·방사형 그라디언트, 색상 범위, 밝기 범위로 사진의 일부만 보정. 마스크마다 보정값(빛, 색, 색상 혼합과 포인트 색상, 신비로운 효과, 글로우)을 따로 주고, 여러 조각을 더하기·빼기·교차·반전할 수 있습니다
- AI 마스크: 피사체, 하늘, 배경, 인물을 눌러서 골라 줍니다. 사진을 밖으로 보내지 않고 기기 안에서 계산합니다. 피사체는 사람, 동물, 차처럼 흔한 물체 80종류를 찾습니다
- 오른쪽 탭: 프리셋, 프로필, 보정, 자르기, 지우기, 적목현상, 마스크, 인물수정. 내용이 아직 없는 탭은 숨깁니다
- 적용한 보정 목록: 왼쪽 아래(휴대폰은 "적용한 보정" 단추)에 적용한 것이 하나씩 쌓이고, 고른 것만 지웁니다. 맨 왼쪽의 "작업" 단추를 누르면 폴더창 자리에 크게 나옵니다. 지우개 자국과 적목현상은 사진에서 자리를 보여 줍니다
- 적목현상: 플래시 때문에 빨갛게 나온 눈동자를 누르면 자연스러운 색으로 바꿉니다
- 인물수정(베타): 얼굴과 피부를 찾아 피부만 보정합니다. 부드럽게, 질감, 모공, 잡티, 주근깨·기미, 톤 고르게, 번들거림, 밝기, 미간 주름, 다크서클. 얼굴 위치는 손으로 맞출 수 있고, 얼굴이 없어도 몸 피부를 보정합니다. 사진을 밖으로 보내지 않고 기기 안에서 계산합니다
- 지우개: 물체나 잡티를 여러 번 칠한 뒤 지우기를 누르면 지우고 주변에 맞게 채웁니다. 일반 지우기는 사진의 다른 곳을 옮겨 오고, 생성형 지우기는 AI가 주변에 어울리게 새로 그립니다. AI 노이즈 제거: 노이즈를 AI로 지우고 세기를 막대로 조절합니다. 모두 기기 안에서 계산하며 사진을 밖으로 보내지 않습니다
- JPEG, PNG 저장 (안드로이드 앱은 갤러리의 "포토잼" 앨범에, 윈도우 앱은 지정한 폴더에 저장)
- 시놀로지 연결 (윈도우, 안드로이드 앱, 시놀로지에 까는 웹 버전): Synology Photos의 개인 공간, 공유 공간, 앨범과 NAS 폴더에서 사진과 RAW를 열고, 지정한 NAS 폴더에 저장. 시놀로지 창에서 여러 장을 골라 이동, 이름 변경, 삭제하고 공유 링크를 만들거나 끊기
- 작업 폴더 (윈도우, 안드로이드 앱, 시놀로지에 까는 웹 버전): 시놀로지 폴더와 그 기기의 폴더(PC, 휴대폰)를 왼쪽 폴더창에 여러 개 추가해 두고 오가면, 하위 폴더와 그 아래 모든 사진이 보이고, 골라서 보정하고 저장합니다. 보정값은 사진마다 이 기기에 기억하며 원본은 바꾸지 않습니다
- 사진 목록: 왼쪽 단추로 사진 목록, 고른 사진의 위치(GPS 좌표), 작업 폴더를 오갑니다. 폴더는 여러 개를 켜고 꺼서 함께 봅니다. 사진을 한 번 누르면 오른쪽에 촬영 정보(날짜, 카메라, 렌즈, 조리개, 셔터, ISO, 초점 거리, 35mm 환산, 노출 보정, 측광, 화이트 밸런스, 플래시, 용량, 해상도, 형식)가 나오고, 두 번 누르거나 "보정하기"를 누르면 보정합니다. 목록에서 화살표와 Enter, 별점은 0~5 글쇠도 됩니다. Ctrl을 누른 채 누르면 하나씩, Shift를 누른 채 누르면 범위로 여러 장을 고르고(Ctrl+A는 모두, Esc는 해제), 휴대폰에서는 길게 눌러 고르기를 시작합니다. 별점은 고른 사진 모두에 매겨집니다
- 고른 사진 정리: 한 장이나 여러 장을 다른 폴더로 옮기거나 휴지통으로 보냅니다(Delete 글쇠도 됨). 시놀로지끼리, PC 폴더끼리 옮기며, 같은 이름이 있으면 덮어쓰지 않고 그대로 둡니다. 보정값과 별점은 옮긴 사진을 따라갑니다. 시놀로지에서는 지우기 전에 작은 시험 파일로 휴지통이 켜져 있는지 확인하고, 아니면 되살릴 수 없다고 알린 뒤 다시 묻습니다. 휴대폰 안의 폴더에서는 아직 안 됩니다
- 끌어다 놓기 (윈도우 앱): 사진 목록에 탐색기의 사진을 놓으면 지금 고른 폴더로, 왼쪽 폴더 이름 위에 놓으면 그 폴더로 옮깁니다. 새 자리에 온전히 들어간 뒤에 원본을 치웁니다(시놀로지로 옮기면 원본은 PC의 휴지통으로). 보정 화면에 놓으면 그 사진을 엽니다
- 검색: 이름, 별점, 카메라, 렌즈, 35mm 환산 초점거리, ISO, 플래시, 날짜, 파일 형식. 촬영 정보는 파일의 앞부분(64KB)만 읽어 기기에 기억하고, 휴대폰에서 시놀로지의 사진은 검색 창을 연 뒤에 한꺼번에 읽습니다
- 별점은 이 기기에만 기억하고 원본에는 쓰지 않습니다. 카메라나 다른 프로그램이 파일에 적어 둔 별점은 보여 줍니다. 좌표는 지도 단추를 눌렀을 때만 브라우저로 넘깁니다
- 최근에 연 RAW는 현상한 결과를 메모리에 두어, 오갈 때 다시 현상하지 않습니다. 기기 메모리에 맞춰 PC는 최대 2GB, 휴대폰은 최대 256MB까지 두고 오래 안 본 것부터 버립니다
- 사진을 보는 동안 다음 사진(PC 두 장, 휴대폰 한 장)을 메모리에 미리 열어 둡니다. 디스크에는 저장하지 않고, 이동통신으로는 시놀로지에서 미리 받지 않습니다
- RAW 샘플로 확인한 카메라: 소니 a9, a1 II / 루믹스 GX85, GF6, GF8

아직 없는 것: QuickConnect 주소로 연결, iPhone·iPad 앱, 맥 앱. 안드로이드 앱은 실제 휴대폰에서 아직 확인하지 않았습니다. 윈도우 앱은 GitHub의 윈도우에서 설치, 열기, 저장까지 확인했습니다. 시놀로지 연동은 가짜 서버(`desktop/test/fake-nas.js`)로만 확인했고 실제 NAS로는 아직입니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| `web/` | 화면(`app.js`, `style.css`)과 보정 엔진(`engine.js`, WebGL 2) |
| `web/masks.js` | 마스크 화면(목록, 붓질, 손잡이). 마스크를 그리는 일은 `engine.js`의 `MaskEngine` |
| `web/mask-fx.js` | 마스크마다 주는 색상 혼합, 포인트 색상, 신비로운 효과, 글로우의 화면. 그리는 일은 `engine.js`의 `MFXGLSL` |
| `web/applied.js` | 적용한 보정 목록. 보정값에 새 항목을 더하면 `read()`에도 한 줄을 더해야 목록에 보입니다(막대는 저절로 보임) |
| `web/redeye.js` | 적목현상: 눈동자 찾기와 화면 (색 바꾸기는 `web/engine.js`) |
| `web/person.js`, `web/person-find.js` | 인물수정: 화면, 그리고 얼굴·이목구비·피부의 자리 찾기 (픽셀 보정은 `web/engine.js`의 `SKIN`과 `SkinEngine`) |
| `web/xmp.js`, `web/presets.js`, `web/curve.js` | 라이트룸 사전 설정 읽기, 사전 설정과 보정 복사 화면, 톤 커브 화면 |
| `web/strength.js` | 프리셋 적용 강도. 고르기 전의 값과 프리셋의 값 사이를 잇습니다. 세기가 아닌 새 보정값을 더하면 `app.js`의 `fixed`나 `skip`에도 적습니다 |
| `web/edit-panel.js` | 보정 탭: 접었다 펴는 항목, 색상환, 포인트 색상, 사진 위에서 고르는 도구 |
| `web/sharpen.js` | AI 선명 효과와 슈퍼 해상도 |
| `web/erase.js`, `web/fill-worker.js`, `web/denoise.js`, `web/retouch.js` | 지우개, AI 노이즈 제거, 두 기능의 화면 |
| `web/ai.js`, `web/ai-worker.js` | AI 모델을 돌리는 공용 작업자 (ONNX Runtime Web. WebGPU가 되면 그래픽 카드, 아니면 CPU) |
| `web/ai-masks.js` | AI 마스크. 모델에 사진을 넣고 나온 결과를 마스크로 바꿈 |
| `models/` | AI 모델. `denoise.onnx`는 NAFNet-SIDD-width32(MIT). `scripts/shrink-model.py`로 줄였습니다. `objects.onnx`(피사체와 인물)는 RF-DETR-Seg Medium, `sky.onnx`(하늘)는 DINOv2 ViT-S/14(둘 다 Apache-2.0)이고 `scripts/mask-models.py`로 만듭니다. `super.onnx`(AI 선명 효과와 슈퍼 해상도)는 Real-ESRGAN realesr-general-x4v3(BSD-3-Clause)이고 `scripts/super-model.py`로 만듭니다. `face.onnx`(얼굴), `landmarks.onnx`(이목구비), `skin.onnx`(피부)는 구글 MediaPipe 모델(Apache-2.0)이고 `scripts/face-models.py`로 만듭니다. `erase.onnx`(생성형 지우기)는 LaMa의 Big-LaMa(Apache-2.0)이고 `scripts/erase-model.py`로 만듭니다 |
| `web/nas.js`, `web/synology-core.js` | 시놀로지 화면과 통신 규칙 (두 앱 공용). 안드로이드의 실제 통신은 `web/nas-android.js`와 `NasPlugin.java`, `NasHttp.java` |
| `web/nas-web.js` | 시놀로지에 까는 웹 버전의 통신과 로그인 저장. 패키지는 `scripts/build-spk.sh` |
| `web/arrange.js` | 고른 사진의 이동과 삭제, 탐색기에서 끌어다 놓기. PC 쪽 일은 `desktop/local.js`, 시놀로지 쪽은 `web/synology-core.js` |
| `web/library.js` | 작업 폴더 화면. PC 폴더는 `desktop/local.js`, 휴대폰 폴더는 `web/folders-android.js`와 `FoldersPlugin.java` |
| `web/photo-info.js` | 촬영 정보 읽기(EXIF, GPS, 별점)와 기억하기(IndexedDB `photojam-info`) |
| `web/photo-search.js`, `web/photo-panel.js` | 검색 조건, 상세 정보와 위치 화면. 다른 파일은 `lib.addFilter`로 검색 조건을 더합니다 |
| `web/auto.js`, `web/upright.js` | 자동 보정과 색수차 재기, 수평 맞추기 |
| `web/profile.js` | 카메라 프로필(.dcp) 읽기와 색 계산. PC에서 찾는 일은 `desktop/profiles.js`. 기본 곡선이 들어 있지 않은 Adobe 표준은 직접 잰 곡선을 써서 라이트룸과 밝기가 조금 다를 수 있습니다 |
| `web/look.js` | JPEG에 적힌 카메라 이름과 찍을 때의 색 설정(소니 크리에이티브 룩, 루믹스 포토 스타일) 읽기. 프로필을 JPEG에 맞게 바꾸는 계산은 `web/profile.js`의 `swap` |
| `src/lens.js` | RAW에 든 렌즈 교정 값 읽기 |
| `web/ahead.js` | 다음 사진을 메모리에 미리 열어 두는 곳 |
| `web/raw-cache.js` | 최근에 현상한 RAW를 메모리에 두는 곳 |
| `src/raw-worker.js` | RAW 현상 작업자 (LibRaw WebAssembly) |
| `android/` | Capacitor 안드로이드 앱. 갤러리 저장은 `PhotoSaverPlugin.java` |
| `desktop/` | Electron 윈도우 앱. 파일 열기와 폴더 저장은 `main.js`, `files.js`, 시놀로지 통신은 `synology.js` |
| `assets/` | 앱에 넣는 로고 글꼴 (Jua, SIL OFL 1.1) |
| `scripts/build.sh`, `scripts/build-spk.sh` | 웹용과 앱용 파일 만들기, 시놀로지 패키지 만들기 |

## 시놀로지에 까는 웹 버전

맥, 아이폰, 아이패드처럼 앱이 없는 기기에서 브라우저로 쓰는 버전입니다. DSM 7.2 이상에 패키지로 깝니다.

```sh
npm install
sh scripts/build-spk.sh   # dist-spk/photojam-nas-버전.spk
cd desktop && npm ci && node test/web.js && node test/web.js plain   # 가짜 시놀로지로 확인
```

- 패키지 센터 > 수동 설치에서 `.spk`를 고릅니다. DSM 메인 메뉴의 포토잼이나 `DSM 주소/photojam`(예: `http://192.168.0.10:5000/photojam`)으로 엽니다. 짧은 주소를 넣느라 설치할 때 DSM의 웹 서버가 한 번 다시 시작됩니다.
- 화면 파일만 내려주고, 사진 계산은 여는 기기의 브라우저가 합니다. 시놀로지에서 따로 도는 프로그램은 없습니다.
- 브라우저는 주소나 포트가 다른 곳의 요청을 막습니다. 그래서 Web Station이 아니라 DSM과 같은 주소에 두어야 시놀로지에 연결됩니다(`web/nas-web.js`).
- http로 열면 브라우저가 로그인 저장과 WebGPU를 막습니다. https가 좋습니다.
- 업데이트: 패키지 센터 > 설정 > 패키지 소스에 `http://127.0.0.1:5000/photojam/update`를 한 번 추가하면 새 버전이 패키지 센터에 나옵니다. 목록은 릴리스할 때 `photojam-release`의 `synology.json`에 적습니다(`scripts/spk-catalog.js`).
- 기기의 사진(`web/folders-web.js`): PC에서는 폴더를, 휴대폰에서는 사진을 골라 추가합니다. https로 연 크롬과 엣지에서는 폴더를 기억하고 그 폴더에 저장까지 합니다. http나 다른 브라우저에서는 읽기만 하고, 새로고침하면 다시 골라야 합니다.
- 실제 DSM에서는 화면이 열리는 것까지 확인했고, 아이폰 사파리에서는 아직 확인하지 않았습니다.

## 실행

```sh
npm install
npm start        # http://localhost:8080
```

## APK 만들기

JDK 21과 Android SDK 36이 필요합니다(`ANDROID_HOME` 설정).

서명 키는 저장소에 없습니다. `android/keystore.properties`를 만들고 키 정보를 적으세요. `storeFile`은 `android/` 폴더 기준 경로입니다. 이미 설치한 앱 위에 업데이트하려면 같은 키로 서명해야 합니다.

```properties
storeFile=내키.keystore
storePassword=...
keyAlias=...
keyPassword=...
```

```sh
npm run apk      # android/app/build/outputs/apk/release/
```

## 윈도우 앱 만들기

먼저 맨 위 폴더에서 `npm install`을 한 뒤 실행합니다. 리눅스에서 만들 때는 Wine(32비트 포함)이 필요합니다.

```sh
cd desktop
npm install
node node_modules/electron/install.js   # npm start로 바로 띄워 볼 때만 필요
npm start        # 창으로 띄워 보기
npm run dist     # desktop/dist/photojam-setup-버전.exe
```

`npm test`는 앱을 띄워 사진을 열고 저장하는 과정을 확인합니다.

GitHub에 올리면 `.github/workflows/build.yml`이 두 앱을 만들고 확인한 뒤 윈도우 설치 파일을 [Actions](https://github.com/jaimeen77-cmyk/photojam/actions/workflows/build.yml) 탭에 14일 동안 올려 둡니다.

## 새 버전 내기

1. `desktop/package.json`과 `desktop/package-lock.json`의 버전을 올립니다. 안드로이드 앱도 이 버전을 씁니다. (`cd desktop && npm version 0.4.0 --no-git-tag-version`)
2. 기본 브랜치에 합칩니다. `build.yml`이 두 앱을 만들고 업데이트까지 시험한 뒤, 아직 공개하지 않은 버전이면 [photojam-release](https://github.com/jaimeen77-cmyk/photojam-release/releases)에 올립니다.

앱은 켜질 때 이 공개 저장소를 확인합니다. 윈도우 앱은 새 버전을 미리 받아 두고 앱을 닫을 때 설치하며, 안드로이드 앱은 새 버전을 알려 주고 누르면 브라우저로 설치 파일을 받습니다. 받은 파일은 직접 눌러 설치합니다. 앱이 직접 설치하는 권한(`REQUEST_INSTALL_PACKAGES`)은 Play 프로텍트가 앱을 막을 수 있어 쓰지 않습니다. 업데이트 기능은 0.3.0부터 있습니다.

이 저장소의 Actions secrets에 두 값이 필요합니다. 값은 `build.yml`의 `ready`와 `release` 작업에서만 쓰며, 코드나 설치 파일에는 들어가지 않습니다.

| 이름 | 내용 |
| --- | --- |
| `RELEASE_TOKEN` | `photojam-release`에만 Contents 읽기와 쓰기 권한이 있는 fine-grained 토큰 |
| `ANDROID_SIGNING` | 안드로이드 서명 키. `keystore`, `alias`, `password` 파일을 묶은 것 (`tar cz keystore alias password \| base64 -w0`) |

## 시놀로지 연결

- 비밀번호는 윈도우 계정으로 암호화(DPAPI), 안드로이드에서는 기기 키(Android Keystore)로 암호화해 그 기기에만 저장하며, 저장하지 않을 수도 있습니다.
- 공인 인증서가 아니면 인증서 지문을 보여 주고, 허락한 지문과 같을 때만 연결합니다.
- 이미 있는 파일은 덮어쓰지 않습니다. 이동과 이름 변경도 같은 이름이 있으면 하지 않습니다.
- 이동, 이름 변경, 삭제는 공식 File Station API로만 합니다. Synology Photos에서 고른 사진은 `/photo`나 `/home/Photos` 아래의 파일 경로를 찾아 크기까지 같을 때만 건드립니다. 삭제는 두 번 확인합니다.
- 공유 링크는 비밀번호와 만료일이 정말 걸렸는지 다시 읽어 보고, 아니면 링크를 없앱니다. Synology Photos의 사진은 앨범 하나(`포토잼 공유 날짜 시각`)로 묶어 공유하고, 폴더와 그 밖의 파일은 File Station 링크를 하나씩 만듭니다.
- 저장은 공식 File Station API를 씁니다. Synology Photos API는 공식 문서가 없어 DSM 업데이트로 바뀔 수 있습니다.

## 사람별로 사진 찾기

- "얼굴 찾기 시작"을 눌러야 시작합니다. 사진 목록이 보이는 동안 켜 둔 폴더의 최근 사진부터 찾고, 보정하는 동안에는 쉽니다.
- 얼굴 자리와 점은 MediaPipe로, 같은 사람인지는 AuraFace(`scripts/who-model.py`)로 봅니다. 모두 기기 안에서 계산하며 얼굴 데이터는 밖으로 보내지 않고 기기마다 따로 둡니다(IndexedDB `photojam-faces`).
- "얼굴 데이터 지우기"는 이 저장소를 통째로 지웁니다. 작업 폴더를 목록에서 빼면 그 폴더의 얼굴 데이터도 지웁니다.
- 시놀로지에서는 NAS가 만든 큰 미리 보기 그림을 받아 씁니다. 미리 보기가 없는 사진은 건너뜁니다.

## 설치 경고

코드 서명을 하지 않아 처음 설치할 때 윈도우가 경고를 띄웁니다.

## 라이선스 고지

RAW 해석에 LibRaw(LGPL 2.1 / CDDL 1.0)와 `@colorhythm/libraw-wasm`(MIT)을, AI 계산에 ONNX Runtime Web(MIT)과 NAFNet 모델(MIT, 일부 코드 Apache-2.0), RF-DETR-Seg와 DINOv2, MediaPipe, AuraFace, LaMa 모델(Apache-2.0), Real-ESRGAN 모델(BSD-3-Clause)을 씁니다. 전문은 `web/vendor/LICENSES.txt`에 있고, 앱에서는 보정 탭 맨 아래(휴대폰은 프리셋 탭) "오픈소스 라이선스"에서 볼 수 있습니다. 일반 지우기는 모델 없이 직접 쓴 코드로 채웁니다. 예시 사진은 SciPy에 들어 있던 너구리 사진입니다.
