# 포토잼

라이트룸 같은 사진 보정 앱입니다. 보정 화면 하나를 웹과 안드로이드 앱에서 함께 씁니다.

## 되는 것

- 사진과 RAW 불러오기, 빛·색·효과 조절, 프리셋, 자르기와 회전, 원본 비교, 실행 취소
- JPEG, PNG 저장 (안드로이드 앱은 갤러리의 "포토잼" 앨범에 저장)
- RAW 샘플로 확인한 카메라: 소니 a9, a1 II / 루믹스 GX85, GF6, GF8

아직 없는 것: 시놀로지 연동, iPhone·iPad 앱, PC 설치형 앱. 안드로이드 앱은 실제 휴대폰에서 아직 확인하지 않았습니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| `web/` | 화면(`app.js`, `style.css`)과 보정 엔진(`engine.js`, WebGL 2) |
| `src/raw-worker.js` | RAW 현상 작업자 (LibRaw WebAssembly) |
| `android/` | Capacitor 안드로이드 앱. 갤러리 저장은 `PhotoSaverPlugin.java` |
| `assets/` | 앱에 넣는 로고 글꼴 (Jua, SIL OFL 1.1) |
| `scripts/build.sh` | 웹용과 앱용 파일 만들기 |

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

## 라이선스 고지

RAW 해석에 LibRaw(LGPL 2.1 / CDDL 1.0)와 `@colorhythm/libraw-wasm`(MIT)을 씁니다. 전문은 `web/vendor/LICENSES.txt`에 있습니다. 예시 사진은 SciPy에 들어 있던 너구리 사진입니다.
