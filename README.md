# 전두 유니버스 · 마카롱 캐릭터 클릭커 3D

**바로 열기 → https://iamakmi.github.io/jeondu-clicker-3d/**

전두 유니버스 뇌 캐릭터의 **얼굴/머리만 둥글납작한 마카롱·헤드형 키링**으로 다시 만든 기계식 클릭커 3D 뷰어입니다.
(컨셉 1 `clicker_concept_1_macaron.png` 기준 — 전신·팔·다리·운동화·전구 없음)

- 마카롱 뚜껑: 윗면 몽글몽글한 뇌 로브(주름) + 아랫면 도톰한 둥근 마카롱 껍질(foot)
- 매트한 파스텔 클레이 질감, 얇은 검은 안경테, 큰 눈망울·하이라이트·코·웃는 입·분홍 볼터치
- 반투명 슬림 원형 베이스(캐릭터 색 톤 수지)와 뚜껑 사이 틈새로 **흰색/청축 기계식 스위치 스템**이 살짝 보임
- 측면에 은색 금속 키링 고리 + 체인 + 스플릿 링
- 캐릭터를 누르면 **4mm 쑥 눌렸다가 스프링처럼 튀어 오르며 "똑딱!"** 청축 소리

## 구성

| 모드 | 내용 |
|---|---|
| **1구 전두** | 노란 전두 마카롱 헤드(둥근 안경)가 반투명 노란 슬림 베이스 위에 올라간 단독 클릭커 키링. 오른쪽에 러그·고리·체인·스플릿 링. |
| **4구 남매** | 전두(노랑·둥근 안경)·편이(분홍·리본·둥근 안경)·해미(하늘·사각 안경)·강이(빨강·캣아이 안경) 네 남매가 **슬림한 투명 바** 위에 나란히 꽂혀 **각자 따로 눌리는** 4구 클릭커 키링. |

## 조작

- **드래그 / 한 손가락 스와이프**: 360° 자유 회전 (OrbitControls)
- **휠 / 핀치**: 확대·축소
- **캐릭터 클릭(터치)**: 4mm 눌림 → Web Audio API 합성 "똑딱!" 청축 클릭음 + 스프링 바운스 (누르는 동안 눌린 상태 유지)
- **Space / Enter**: 선택된 모드의 캐릭터 누르기
- **1구 전두 / 4구 남매** 버튼: 모드 전환
- **소리** 버튼: 클릭음 켜기/끄기
- **STL 다운로드** 버튼: 현재 모드의 **마카롱·헤드형 상단 캡(하단 MX 십자 소켓 포함)** 을 바이너리 `.stl`(mm)로 저장
  - 1구 → `jeondu-macaron-clicker-cap.stl`
  - 4구 → `jeondu-macaron-4siblings-caps.stl` (4개 캡을 각각 원래 mm 크기로)

## 3D 모델 메모

- 마카롱 헤드: `tools/gen_macaron_mesh.py` 가 SDF(스무드 유니언) → marching cubes 로 생성한 메시
  (`assets/macaron_head.bin`, 50,426 정점 / 100,848 삼각형, 약 **3.85 × 3.27 × 3.12 cm**).
  - 위쪽: 좌우 대칭 뇌 로브 50여 개 + 매끈한 얼굴 앞면 로브
  - 아래쪽: 둥근 마카롱 껍질(foot) — 지름 3.1 cm, 두께 약 4 mm
- 얼굴(눈·동공·하이라이트·코·볼·입·눈썹·안경)은 `app.js` 가 헤드 메시 표면에 raycast 로 스냅해 배치하는 절차적 지오메트리.
- 스위치: 베이스 안 하우징(흰색) 위로 흰색 십자 스템·파란 칼라·코일 스프링이 베이스 윗면에 올라오고, 누르면 스템·스프링이 함께 4mm 내려가며 스프링이 압축됩니다. 마카롱 바닥 안쪽의 MX 십자 소켓이 스템을 덮습니다.
- 베이스/바: Three.js `MeshPhysicalMaterial` transmission(반투명 수지 · 투명 스모크 바).
- STL 단위: mm (약 38.5 × 40.7 × 31.2 mm, 소켓 보스가 바닥 아래로 4mm 돌출, MX 십자 홈 폭 1.5mm·길이 4.4mm — MX 스위치 스템 규격).
- 사전 생성 STL: 작업 공간의 `downloads/jeondu_macaron_clicker_cap.stl` (마카롱 헤드 + 십자 소켓, 189,920 삼각형).

## 파일

- `index.html` — UI/스타일 + import map
- `assets/app.js` — Three.js 씬, 마카롱 캐릭터 빌더, 스프링 물리, Web Audio, STL 내보내기
- `assets/macaron_head.bin` — 마카롱 헤드 메시 바이너리 (JBRN v2: 헤더 44바이트 + 위치/노멀 float32 + 인덱스 uint32)
- `assets/vendor/` — three.js r160 (three.module.js, OrbitControls, RoomEnvironment, RoundedBoxGeometry)
- `tools/gen_macaron_mesh.py` — 마카롱 헤드 메시 + 3D 프린팅용 STL 생성 스크립트

## 로컬 실행

```bash
python3 -m http.server 8000   # 이 폴더에서 실행 후 http://localhost:8000
```
