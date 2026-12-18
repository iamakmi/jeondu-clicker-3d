#!/usr/bin/env python3
"""전두 유니버스 캐릭터 클릭커 — 3D 뇌(전두) 피규어 지오메트리 생성기.

- SDF(메타볼 스무드 유니언)로 뇌 모양 클레이 캐릭터 본체를 만들고
- marching cubes 로 고해상도 메시를 뽑아 웹 뷰어용 바이너리(assets/jeondu_brain.bin)로 저장
- 하단 기계식 스위치 십자(+) 소켓이 포함된 3D 프린팅용 STL(downloads/jeondu_clicker_cap.stl)도 생성

단위: 웹 뷰어 = cm, STL = mm.
"""
import json
import os
import struct
import sys

import numpy as np
from skimage import measure

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
WORKSPACE = os.path.dirname(os.path.dirname(REPO))
BIN_OUT = os.path.join(REPO, "assets", "jeondu_brain.bin")
STL_OUT = os.path.join(WORKSPACE, "downloads", "jeondu_clicker_cap.stl")

# ----------------------------------------------------------------------------
# SDF (정규화 단위: 뇌 반지름 ~ 1.1)
# ----------------------------------------------------------------------------
FRONT_LOBE = (0.0, -0.08, 0.40, 0.70)  # 얼굴이 나오는 매끈한 앞면 로브 (cx, cy, cz, r)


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
    out = []
    dirs = _fib_dirs(34)
    for i, d in enumerate(dirs):
        if d[2] > 0.44:  # 얼굴 앞면은 매끈한 로브로
            continue
        if d[1] < -0.74:  # 아래(발/몸통 밑)는 평평하게
            continue
        rr = 0.355 + 0.035 * np.sin(i * 2.37)  # 유기적인 크기 변화
        c = d * (0.72 - 0.02 * np.cos(i * 1.3))
        out.append((c[0], c[1], c[2], rr))
    return out


LOBES = lobes()


def brain_sdf(p):
    """p: (N,3) 정규화 좌표 → signed distance (음수 = 내부)."""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = np.sqrt(x * x + (y / 0.98) ** 2 + (z / 0.95) ** 2) - 0.78
    for cx, cy, cz, r in LOBES:
        db = np.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r
        d = smin(d, db, 0.085)
    fx, fy, fz, fr = FRONT_LOBE
    df = np.sqrt((x - fx) ** 2 + (y - fy) ** 2 + (z - fz) ** 2) - fr
    d = smin(d, df, 0.11)
    return d


def gradient(sdf, p, eps=1e-3):
    g = np.zeros_like(p)
    for i in range(3):
        dp = np.zeros(3)
        dp[i] = eps
        g[:, i] = sdf(p + dp) - sdf(p - dp)
    n = np.linalg.norm(g, axis=1, keepdims=True)
    n[n == 0] = 1.0
    return g / n


def build_brain(res=108, bound=1.2):
    lin = np.linspace(-bound, bound, res, dtype=np.float32)
    gx, gy, gz = np.meshgrid(lin, lin, lin, indexing="ij")
    pts = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1).astype(np.float64)
    vol = brain_sdf(pts).reshape(res, res, res).astype(np.float32)
    verts, faces, normals, _ = measure.marching_cubes(vol, level=0.0)
    # voxel index → 정규화 좌표
    v = verts / (res - 1) * 2 * bound - bound
    return v.astype(np.float64), faces.astype(np.int32)


def main():
    v, f = build_brain()
    # x,z 중심 정렬 & 스케일: 좌우 반폭 = 1.70 cm (지름 3.4cm 피규어)
    half = np.max(np.abs(v[:, 0]))
    S = 1.70 / half  # cm per unit
    v = v * S
    v[:, 0] -= 0.5 * (v[:, 0].min() + v[:, 0].max())
    v[:, 2] -= 0.5 * (v[:, 2].min() + v[:, 2].max())
    v[:, 1] -= 0.5 * (v[:, 1].min() + v[:, 1].max())  # 중심을 원점에

    n = gradient(brain_sdf, v / S)  # 정규화 공간에서 노멀 → 스케일 무관
    bmin = v.min(axis=0)
    bmax = v.max(axis=0)
    print(f"brain mesh: {len(v)} verts, {len(f)} tris, scale {S:.4f} cm/unit")
    print("bbox cm:", np.round(bmin, 3), np.round(bmax, 3))

    os.makedirs(os.path.dirname(BIN_OUT), exist_ok=True)
    with open(BIN_OUT, "wb") as fp:
        fp.write(b"JBRN")
        fp.write(struct.pack("<I", 1))
        fp.write(struct.pack("<f", float(S)))
        fp.write(struct.pack("<II", len(v), f.size))
        fp.write(struct.pack("<6f", *bmin, *bmax))
        fp.write(np.asarray(v, dtype="<f4").tobytes())
        fp.write(np.asarray(n, dtype="<f4").tobytes())
        fp.write(np.asarray(f.ravel(), dtype="<u4").tobytes())
    print("saved", BIN_OUT, os.path.getsize(BIN_OUT), "bytes")

    # ------------------------------------------------------------------
    # STL (mm): 뇌 본체 + 하단 기계식 스위치 십자(+) 소켓
    # ------------------------------------------------------------------
    mm = 10.0
    v_mm = v * mm
    # 뇌 본체(약간 아래로 살짝 자른 평평한 바닥) — 원본 그대로 사용
    tris_v = [v_mm]
    tris_f = [f]
    offset = len(v_mm)

    # 소켓: 원통 보스(r=5.5mm) + 관통 십자 홈(폭 1.5mm, 길이 4.4mm)
    def socket_sdf(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        # y: -10 .. 0 mm (뇌 아래로 튀어나온 보스)
        r = np.sqrt(x * x + z * z)
        d_cyl = np.maximum(r - 5.5, np.maximum(-y - 10.5, y))
        # 십자 홈 (x 방향·z 방향 채널)
        w, L = 0.75, 2.2
        ch1 = np.maximum(np.abs(x) - w, np.abs(z) - L)
        ch2 = np.maximum(np.abs(z) - w, np.abs(x) - L)
        d_hole = np.minimum(ch1, ch2)
        # 보스 ∩ (홈 밖) : 홈은 위아래로 관통
        d = np.maximum(d_cyl, -d_hole)
        return d

    res2 = 120
    lin2 = np.linspace(-6.5, 6.5, res2)
    ly = np.linspace(-11.0, 1.0, int(res2 * 12 / 13))
    gx, gy, gz = np.meshgrid(lin2, ly, lin2, indexing="ij")
    p2 = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1).astype(np.float64)
    vol2 = socket_sdf(p2).reshape(gx.shape).astype(np.float32)
    v2, f2, _, _ = measure.marching_cubes(vol2, level=0.0)
    sx = lin2[0] + v2[:, 0] / (res2 - 1) * (lin2[-1] - lin2[0])
    sy = ly[0] + v2[:, 1] / (len(ly) - 1) * (ly[-1] - ly[0])
    sz = lin2[0] + v2[:, 2] / (res2 - 1) * (lin2[-1] - lin2[0])
    v2 = np.stack([sx, sy, sz], axis=1)
    # 뇌 아래쪽에 겹쳐 붙도록 y 위치: 소켓 상단(-0.5)이 뇌 하단 안쪽으로 들어가게
    v2[:, 1] += v_mm[:, 1].min() + 6.0  # 소켓 상단 6mm는 뇌 안쪽에 묻히고, 4.5mm가 아래로 돌출

    with open(STL_OUT, "wb") as fp:
        header = b"Jeondu Universe character clicker top with MX cross socket (mm) - generated by gen_brain_mesh.py"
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
    # STL bbox 검증
    allmin = np.minimum(v_mm.min(axis=0), v2.min(axis=0))
    allmax = np.maximum(v_mm.max(axis=0), v2.max(axis=0))
    print("STL bbox mm:", np.round(allmin, 2), np.round(allmax, 2))


if __name__ == "__main__":
    main()
