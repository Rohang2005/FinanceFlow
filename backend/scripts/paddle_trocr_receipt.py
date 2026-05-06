#!/usr/bin/env python3
"""
Full receipt: PaddleOCR (detection + recognition on the whole image).
Lines that look handwritten (low Paddle confidence or empty rec) are cropped
and re-read with TrOCR (microsoft/trocr-base-handwritten).

Print one JSON object to stdout: {"ok": true, "text": "..."} or {"ok": false, "error": "..."}
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any


def _center_y(item: list[Any]) -> float:
    box = item[0]
    return float(box[0][1] + box[2][1]) / 2.0


def _box_rect(poly: list[list[float]], w: int, h: int, pad: int = 2) -> tuple[int, int, int, int]:
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    left = max(0, int(min(xs)) - pad)
    top = max(0, int(min(ys)) - pad)
    right = min(w, int(max(xs)) + pad)
    bottom = min(h, int(max(ys)) + pad)
    return left, top, right, bottom


def main() -> None:
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "error": "usage: paddle_trocr_receipt.py <image_path>"}))
        sys.exit(1)

    path = Path(sys.argv[1])
    if not path.is_file():
        print(json.dumps({"ok": False, "error": f"not found: {path}"}))
        sys.exit(1)

    cache_root = Path(os.environ.get("RECEIPT_OCR_CACHE_DIR", Path(__file__).resolve().parent.parent / ".ocr-cache"))
    cache_root.mkdir(parents=True, exist_ok=True)
    temp_root = cache_root / "temp"
    temp_root.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("PADDLE_PDX_CACHE_HOME", str(cache_root / "paddlex"))
    os.environ.setdefault("XDG_CACHE_HOME", str(cache_root))
    os.environ.setdefault("HF_HOME", str(cache_root / "huggingface"))
    os.environ.setdefault("TRANSFORMERS_CACHE", str(cache_root / "huggingface"))
    os.environ.setdefault("PADDLE_HOME", str(cache_root / "paddle"))
    os.environ.setdefault("TMP", str(temp_root))
    os.environ.setdefault("TEMP", str(temp_root))
    os.environ.setdefault("TMPDIR", str(temp_root))
    hw_conf = float(os.environ.get("HANDWRITING_CONF_THRESHOLD", "0.88"))
    trocr_model_name = os.environ.get("TROCR_MODEL", "microsoft/trocr-base-handwritten")
    os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

    try:
        import numpy as np
        from PIL import Image
    except ImportError as e:
        print(json.dumps({"ok": False, "error": f"missing dependency: {e}"}))
        sys.exit(1)

    img = Image.open(path).convert("RGB")
    w, h = img.size
    img_np = np.array(img)

    try:
        from paddleocr import PaddleOCR
    except ImportError as e:
        print(json.dumps({"ok": False, "error": f"paddleocr not installed: {e}"}))
        sys.exit(1)

    ocr = PaddleOCR(use_textline_orientation=True, lang="en")
    result = ocr.predict(img_np)

    page = result[0] if result else None
    if not page:
        print(json.dumps({"ok": True, "text": "", "meta": {"lines": 0}}))
        return

    lines_sorted = sorted(page, key=_center_y)

    rows: list[tuple[list[Any], str, float, bool]] = []
    for item in lines_sorted:
        rec = item[1]
        if rec is None:
            text, conf = "", 0.0
        else:
            text, conf = rec[0], float(rec[1])
        need_trocr = (conf < hw_conf) or (not (text or "").strip())
        rows.append((item[0], text, conf, need_trocr))

    trocr_loaded = False
    processor = None
    model = None
    device = None

    def load_trocr() -> None:
        nonlocal trocr_loaded, processor, model, device
        if trocr_loaded:
            return
        import torch
        from transformers import TrOCRProcessor, VisionEncoderDecoderModel

        device = "cuda" if torch.cuda.is_available() else "cpu"
        processor = TrOCRProcessor.from_pretrained(trocr_model_name)
        model = VisionEncoderDecoderModel.from_pretrained(trocr_model_name)
        model.to(device)
        model.eval()
        trocr_loaded = True

    out_lines: list[str] = []
    trocr_count = 0
    for poly, text, conf, need_trocr in rows:
        final = text
        if need_trocr:
            load_trocr()
            left, top, right, bottom = _box_rect(poly, w, h)
            if right > left and bottom > top:
                import torch

                crop = img.crop((left, top, right, bottom))
                trocr_count += 1
                try:
                    assert processor is not None and model is not None and device is not None
                    pixel_values = processor(images=crop, return_tensors="pt").pixel_values.to(device)
                    with torch.no_grad():
                        generated_ids = model.generate(pixel_values)
                    decoded = processor.batch_decode(generated_ids, skip_special_tokens=True)[0]
                    if (decoded or "").strip():
                        final = decoded
                except Exception:
                    final = text

        out_lines.append((final or "").strip())

    full_text = "\n".join(out_lines)

    print(
        json.dumps(
            {
                "ok": True,
                "text": full_text,
                "meta": {"lines": len(out_lines), "trocr_crops": trocr_count},
            }
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}))
        sys.exit(1)
