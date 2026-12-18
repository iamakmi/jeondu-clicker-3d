# 전두 유니버스 · 캐릭터 클릭커 3D

**바로 열기 → https://iamakmi.github.io/jeondu-clicker-3d/**

전두 유니버스 뇌 캐릭터 **피규어 자체가 누르는 버튼(뚜껑)** 인 기계식 클릭커 키링 3D 뷰어입니다.
네모난 키캡 없이, 캐릭터 입체 피규어가 아래의 투명 캡슐 하우징 속 기계식 스위치(청축)와 바로 연결되어 있어
캐릭터를 누르면 **4mm 쑥 눌렸다가 스프링처럼 튀어 오르며 "똑딱!"** 소리가 납니다.

## 구성

| 모드 | 내용 |
|---|---|
| **1구 전두** | 노란 전두 피규어(둥근 검은 안경·전구·흰 장갑·노란 운동화)가 둥근 반투명 스모크 캡슐 하우징 위에 올라간 단독 클릭커 키링. 캡슐 안에 스위치(하우징·청축 십자 스템·코일 스프링)가 비쳐 보이고 측면 고리에 체인 + 스플릿 키링. |
| **4구 남매** | 전두(노랑)·편이(분홍·리본)·해미(하늘·네모 안경)·강이(빨강·캣아이 안경) 네 피규어가 슬림한 반투명 라운드 바 위에 나란히 서서 **각자 따로 눌리는** 4구 캐릭터 클릭커 키링. |

## 조작

- **드래그 / 한 손가락 스와이프**: 360° 자유 회전 (OrbitControls)
- **휠 / 핀치**: 확대·축소
- **캐릭터 클릭(터치)**: 4mm 눌림 → Web Audio API 합성 "똑딱!" 청축 클릭음 + 스프링 바운스 (누르는 동안 눌린 상태 유지)
- **Space / Enter**: 선택된 모드의 캐릭터 누르기
- **1구 전두 / 4구 남매** 버튼: 모드 전환
- **소리** 버튼: 클릭음 켜기/끄기
- **STL 다운로드** 버튼: 현재 모드의 **캐릭터 피규어 상단(하단 기계식 스위치 십자 홈 포함)** 을 바이너리 `.stl`로 저장
  - 1구 → `jeondu-clicker-jeondu-top.stl`
  - 4구 → `jeondu-clicker-4siblings-top.stl`

## 3D 모델 메모

- 뇌 본체: `tools/gen_brain_mesh.py` 가 SDF(메타볼 스무드 유니언) → marching cubes 로 생성한 고해상도 메시(`assets/jeondu_brain.bin`, 38,974 정점 / 77,944 삼각형, 약 3.4cm 폭).
- 얼굴·안경·눈·입·장갑·운동화·전구·리본은 Three.js 절차적 지오메트리.
- 하단 소켓: 원통 보스(r 5.5mm) + 관통 십자 홈(폭 1.4mm·길이 4.4mm — MX 스위치 십자 스템 규격). 웹 뷰어와 STL 모두 동일 형상.
- 스위치: 아래 하우징(파랑)·상부 하우징(흰색)·십자 스템·코일 스프링. 누르면 스템과 스프링이 함께 4mm 내려가고 스프링이 압축됩니다.
- 하우징: Three.js `MeshPhysicalMaterial` transmission(투명 스모크 유리) — 안쪽 스위치가 비쳐 보입니다.
- STL 단위: mm (뇌 폭 약 33mm, 소켓 포함 전체 높이 약 34mm).

## 파일

- `index.html` — UI/스타일 + import map
- `assets/app.js` — Three.js 씬, 캐릭터 빌더, 스프링 물리, Web Audio, STL 내보내기
- `assets/jeondu_brain.bin` — 뇌 메시 바이너리 (JBRN: 헤더 44바이트 + 위치/노멀 float32 + 인덱스 uint32)
- `assets/vendor/` — three.js r160 (three.module.js, OrbitControls, RoomEnvironment, RoundedBoxGeometry)
- `tools/gen_brain_mesh.py` — 뇌 메시 + 3D 프린팅용 STL 생성 스크립트
- 사전 생성 STL: 작업 공간의 `downloads/jeondu_clicker_cap.stl` (뇌 본체 + 십자 소켓 보스, 212,520 삼각형)

## 로컬 실행

```bash
python3 -m http.server 8000   # 이 폴더에서 실행 후 http://localhost:8000
```
