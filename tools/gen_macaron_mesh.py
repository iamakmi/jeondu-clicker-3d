#!/usr/bin/env python3
"""전두 유니버스 마카롱형 캐릭터 클릭커 — 3D 마카롱·헤드(상단 캡) 지오메트리 생성기.

- 컨셉 1(마카롱·헤드형 키링) 기준:
  · 머리 전체가 둥글납작한 매카롱 뚜껑 — 윗면 몽글몽글한 뇌 로브 + 아랫면 도톰한 둥근 마카롱 껍질(foot)
  · 팔·다리·운동화·전구 없음 (얼굴/머리만)
- SDF(스무드 유니언) → marching cubes 로 고해상도 메시를 뽑아
  · 웹 뷰어용 바이너리 assets/macaron_head.bin (cm 단위, JBRN 포맷)
  · 3D 프린팅용 STL downloads/jeondu_macaron_clicker_cap.stl (mm 단위, 하단 MX 십자 소켓 포함)

단위: 웹 뷰어 = cm, STL = mm.
"""
import os
import struct

import numpy as np
from skimage import measure

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
WORKSPACE = os.path.dirname(os.path.dirname(REPO))
BIN_OUT = os.path.join(REPO, "assets", "macaron_head.bin")
STL_OUT = os.path.join(WORKSPACE, "downloads", "jeondu_macaron_clicker_cap.stl")

# ----------------------------------------------------------------------------
# 크기 상수 (cm) — 웹 뷰어(app.js)와 동일한 수치를 유지한다
# ----------------------------------------------------------------------------
SX, SY, SZ = 2.00, 1.50, 1.42          # 정규화 뇌(반지름 ~1) → cm 스케일 (둥글납작 마카롱)
FOOT_R = 1.56                           # 마카롱 껍질(foot) 반지름
FOOT_CY = -1.60                         # foot 중심 y (마카롱 중심 좌표)
FOOT_HH = 0.20                          # foot 반높이 (도톰한 둥근 테두리)
FOOT_RC = 0.175                         # foot 모서리 라운딩


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def _fib_dirs(n):
    i = np.arange(n, dtype=np.float64)
    phi = np.pi * (3.0 - np.sqrt(5.0))
    y = 1.0 - (i + 0.5) / n * 2.0
    r = np.sqrt(np.maximum(0.0, 1.0 - y * y))
    theta = phi * i
    return np.stack([np.cos(theta) * r, y, np.sin(theta) * r], axis=1)


def lobes():
    """뇌 주름 로브 목록 (정규화 좌표, 좌우 대칭)."""
    out = []
    dirs = _fib_dirs(92)
    for i, d in enumerate(dirs):
        if d[2] > 0.30:            # 얼굴 앞면은 매끈한 프론트 로브로
            continue
        if d[0] < -0.02:           # 좌우 대칭: 오른쪽(+x)만 만들고 거울 복사
            continue
        rr = 0.265 + 0.028 * np.sin(i * 2.37)
        c = d * (0.735 - 0.012 * np.cos(i * 1.3))
        out.append((float(c[0]), float(c[1]), float(c[2]), float(rr)))
        if d[0] > 0.02:
            out.append((float(-c[0]), float(c[1]), float(c[2]), float(rr)))
    return out


LOBES = lobes()
FRONT = (0.0, -0.06, 0.36, 0.66)   # 매끈한 얼굴 앞면 로브 (cx, cy, cz, r)


def brain_sdf_unit(q):
    """q: (N,3) 정규화 좌표 → signed distance (정규화 단위)."""
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    d = np.sqrt(x * x + (y / 0.97) ** 2 + (z / 0.94) ** 2) - 0.70
    for cx, cy, cz, r in LOBES:
        db = np.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r
        d = smin(d, db, 0.050)
    fx, fy, fz, fr = FRONT
    df = np.sqrt((x - fx) ** 2 + (y - fy) ** 2 + (z - fz) ** 2) - fr
    d = smin(d, df, 0.10)
    return d


def foot_sdf(p):
    """마카롱 껍질(아래 도톰한 둥근 테두리) — 실측 cm 좌표."""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    rad = np.sqrt(x * x + z * z)
    dr = rad - (FOOT_R - FOOT_RC)
    dy = np.abs(y - FOOT_CY) - (FOOT_HH - FOOT_RC)
    return np.minimum(np.maximum(dr, dy), 0.0) + np.sqrt(np.maximum(dr, 0.0) ** 2 + np.maximum(dy, 0.0) ** 2) - FOOT_RC


def macaron_sdf(p):
    """전체 마카롱 헤드 SDF (cm)."""
    q = np.stack([p[:, 0] / SX, p[:, 1] / SY, p[:, 2] / SZ], axis=1)
    d_brain = brain_sdf_unit(q) * 1.85   # 정규화 거리 → 대략 cm
    d_foot = foot_sdf(p)
    return smin(d_brain, d_foot, 0.11)


def gradient(sdf, p, eps=0.01):
    g = np.zeros_like(p)
    for i in range(3):
        dp = np.zeros(3)
        dp[i] = eps
        g[:, i] = sdf(p + dp) - sdf(p - dp)
    n = np.linalg.norm(g, axis=1, keepdims=True)
    n[n == 0] = 1.0
    return g / n


def build_macaron(res=(130, 116, 104)):
    """직육면체 그리드에서 marching cubes → (verts cm, faces)."""
    x = np.linspace(-2.25, 2.25, res[0], dtype=np.float32)
    y = np.linspace(-2.05, 2.00, res[1], dtype=np.float32)
    z = np.linspace(-1.95, 1.95, res[2], dtype=np.float32)
    gx, gy, gz = np.meshgrid(x, y, z, indexing="ij")
    pts = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1).astype(np.float64)
    vol = macaron_sdf(pts).reshape(res).astype(np.float32)
    verts, faces, _, _ = measure.marching_cubes(vol, level=0.0)
    vx = x[0] + verts[:, 0] / (res[0] - 1) * (x[-1] - x[0])
    vy = y[0] + verts[:, 1] / (res[1] - 1) * (y[-1] - y[0])
    vz = z[0] + verts[:, 2] / (res[2] - 1) * (z[-1] - z[0])
    v = np.stack([vx, vy, vz], axis=1).astype(np.float64)
    return v, faces.astype(np.int32)


def main():
    v, f = build_macaron()
    n = gradient(macaron_sdf, v)   # 노멀은 정렬(이동) 전 좌표에서 계산
    # x,z 중심 정렬, 바닥(y 최솟값)을 0으로 — 헤드 로컬 좌표계: y=0 이 마카롱 바닥
    v[:, 0] -= 0.5 * (v[:, 0].min() + v[:, 0].max())
    v[:, 2] -= 0.5 * (v[:, 2].min() + v[:, 2].max())
    v[:, 1] -= v[:, 1].min()
    bmin = v.min(axis=0)
    bmax = v.max(axis=0)
    print(f"macaron mesh: {len(v)} verts, {len(f)} tris")
    print("bbox cm (y=0 bottom):", np.round(bmin, 3), np.round(bmax, 3))
    print(f"size cm: W {bmax[0]-bmin[0]:.2f}  H {bmax[1]-bmin[1]:.2f}  D {bmax[2]-bmin[2]:.2f}")

    os.makedirs(os.path.dirname(BIN_OUT), exist_ok=True)
    with open(BIN_OUT, "wb") as fp:
        fp.write(b"JBRN")
        fp.write(struct.pack("<I", 2))          # version 2 = macaron head
        fp.write(struct.pack("<f", float(SX)))
        fp.write(struct.pack("<II", len(v), f.size))
        fp.write(struct.pack("<6f", *bmin, *bmax))
        fp.write(np.asarray(v, dtype="<f4").tobytes())
        fp.write(np.asarray(n, dtype="<f4").tobytes())
        fp.write(np.asarray(f.ravel(), dtype="<u4").tobytes())
    print("saved", BIN_OUT, os.path.getsize(BIN_OUT), "bytes")

    # ------------------------------------------------------------------
    # STL (mm): 마카롱 헤드 + 하단 기계식 스위치(MX) 십자(+) 소켓 보스
    # ------------------------------------------------------------------
    mm = 10.0
    v_mm = v * mm
    v_mm[:, 1] += 4.0          # 소켓 보스가 바닥 아래로 4mm 돌출되도록 헤드를 4mm 위로

    def socket_sdf(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        r = np.sqrt(x * x + z * z)
        # y: -4.0 .. +6.0 mm (위쪽 6mm는 마카롱 foot 안쪽에 묻힘)
        d_cyl = np.maximum(r - 5.0, np.maximum(-y - 4.0, y - 6.0))
        w, L = 0.75, 2.2      # 십자 홈: 폭 1.5mm, 길이 4.4mm (MX 스위치 스템 규격)
        ch1 = np.maximum(np.abs(x) - w, np.abs(z) - L)
        ch2 = np.maximum(np.abs(z) - w, np.abs(x) - L)
        d_hole = np.minimum(ch1, ch2)
        return np.maximum(d_cyl, -d_hole)

    res2 = 104
    lin2 = np.linspace(-6.5, 6.5, res2)
    ly = np.linspace(-4.8, 6.6, int(res2 * 11.4 / 13))
    gx, gy, gz = np.meshgrid(lin2, ly, lin2, indexing="ij")
    p2 = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1).astype(np.float64)
    vol2 = socket_sdf(p2).reshape(gx.shape).astype(np.float32)
    v2, f2, _, _ = measure.marching_cubes(vol2, level=0.0)
    sx = lin2[0] + v2[:, 0] / (res2 - 1) * (lin2[-1] - lin2[0])
    sy = ly[0] + v2[:, 1] / (len(ly) - 1) * (ly[-1] - ly[0])
    sz = lin2[0] + v2[:, 2] / (res2 - 1) * (lin2[-1] - lin2[0])
    v2 = np.stack([sx, sy, sz], axis=1)

    with open(STL_OUT, "wb") as fp:
        header = b"Jeondu Universe macaron head clicker cap with MX cross socket (mm) - gen_macaron_mesh.py"
        fp.write(header[:80].ljust(80, b" "))
        parts = [(v_mm, f), (v2, f2.astype(np.int32))]
        total = sum(len(ff) for _, ff in parts)
        fp.write(struct.pack("<I", total))

        def write_tris(verts, faces):
            a = verts[faces[:, 0]]
            b = verts[faces[:, 1]]
            c = verts[faces[:, 2]]
            nrm = np.cross(b - a, c - a)
            ln = np.linalg.norm(nrm, axis=1, keepdims=True)
            ln[ln == 0] = 1
            nrm = nrm / ln
            rec = np.zeros(len(faces), dtype=[("n", "<f4", 3), ("a", "<f4", 3), ("b", "<f4", 3), ("c", "<f4", 3), ("attr", "<u2")])
            rec["n"], rec["a"], rec["b"], rec["c"] = nrm, a, b, c
            fp.write(rec.tobytes())

        for vv, ff in parts:
            write_tris(vv, ff)
    print("saved", STL_OUT, os.path.getsize(STL_OUT), "bytes,", total, "tris")
    allmin = np.minimum(v_mm.min(axis=0), v2.min(axis=0))
    allmax = np.maximum(v_mm.max(axis=0), v2.max(axis=0))
    print("STL bbox mm:", np.round(allmin, 2), np.round(allmax, 2))


if __name__ == "__main__":
    main()
