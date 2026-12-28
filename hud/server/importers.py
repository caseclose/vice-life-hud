"""Health data importers tailored for vivo (iQOO Neo9S Pro + vivo Watch GT2).

Supports three practical paths:
1. vivo Official Data Export (.zip with optional password, .xlsx, .csv) — pure Python stdlib XML/CSV parser
2. vivo Health -> Keep bridge (pull workout logs synced to Keep, credentials never stored in git)
3. Structured batch JSON import (e.g., AI-parsed vivo Watch GT2 screenshots)
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

EXCEL_EPOCH = datetime(1899, 12, 30)
XML_NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def _hash8(s: str) -> str:
    return hashlib.sha1(s.encode("utf-8")).hexdigest()[:8]


def _parse_date_str(raw: Any) -> Optional[str]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    # Excel serial date number (e.g., 46019 or 46019.5)
    if re.match(r"^\d{5}(\.\d+)?$", s):
        try:
            dt = EXCEL_EPOCH + timedelta(days=float(s))
            if 2015 <= dt.year <= 2035:
                return dt.date().isoformat()
        except Exception:
            pass
    # 13-digit or 10-digit unix timestamp
    if re.match(r"^\d{13}$", s):
        return datetime.fromtimestamp(int(s) / 1000.0).date().isoformat()
    if re.match(r"^\d{10}$", s):
        return datetime.fromtimestamp(int(s)).date().isoformat()
    # YYYY-MM-DD or YYYY/MM/DD or YYYY年MM月DD日
    m = re.search(r"(20\d{2})[-/年.](\d{1,2})[-/月.](\d{1,2})", s)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    # YYYYMMDD
    m2 = re.match(r"^(20\d{2})(\d{2})(\d{2})$", s)
    if m2:
        return f"{m2.group(1)}-{m2.group(2)}-{m2.group(3)}"
    return None


def _parse_float(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    m = re.search(r"-?\d+(?:\.\d+)?", s.replace(",", ""))
    return float(m.group(0)) if m else None


def _parse_duration_minutes(raw: Any, header: str = "") -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    # HH:MM:SS or MM:SS
    m_hms = re.match(r"^(\d+):(\d{1,2})(?::(\d{1,2}))?$", s)
    if m_hms:
        a, b, c = int(m_hms.group(1)), int(m_hms.group(2)), int(m_hms.group(3) or 0)
        if m_hms.group(3) is not None:
            return round(a * 60 + b + c / 60.0, 1)
        return round(a + b / 60.0, 1)
    # "7小时30分" / "1h 20m"
    m_zh = re.search(r"(\d+(?:\.\d+)?)\s*(?:小时|h)", s, re.I)
    m_min = re.search(r"(\d+(?:\.\d+)?)\s*(?:分钟|分|m)", s, re.I)
    if m_zh or m_min:
        hrs = float(m_zh.group(1)) if m_zh else 0.0
        mins = float(m_min.group(1)) if m_min else 0.0
        return round(hrs * 60 + mins, 1)
    v = _parse_float(s)
    if v is None:
        return None
    hl = header.lower()
    if "毫秒" in hl or "ms" in hl:
        return round(v / 60000.0, 1)
    if "秒" in hl or "sec" in hl:
        return round(v / 60.0, 1)
    if "小时" in hl or "hour" in hl:
        return round(v * 60.0, 1)
    # Heuristic: if workout duration > 600 without unit, likely seconds
    if v > 600:
        return round(v / 60.0, 1)
    return round(v, 1)


def _col_index(cell_ref: str) -> int:
    col = re.sub(r"\d+", "", cell_ref)
    idx = 0
    for ch in col:
        idx = idx * 26 + (ord(ch.upper()) - ord("A") + 1)
    return max(0, idx - 1)


def _read_xlsx_tables(raw_bytes: bytes) -> List[Tuple[str, List[Dict[str, str]]]]:
    """Pure stdlib .xlsx reader returning [(sheet_name, rows_as_dicts), ...]."""
    tables: List[Tuple[str, List[Dict[str, str]]]] = []
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        shared: List[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall("s:si", XML_NS):
                parts = [t.text or "" for t in si.findall(".//s:t", XML_NS)]
                shared.append("".join(parts))

        sheet_names = [
            n for n in sorted(zf.namelist())
            if re.match(r"^xl/worksheets/sheet\d+\.xml$", n)
        ]
        for sname in sheet_names:
            root = ET.fromstring(zf.read(sname))
            grid: List[List[str]] = []
            for row_el in root.findall(".//s:sheetData/s:row", XML_NS):
                vals: Dict[int, str] = {}
                max_c = -1
                for c in row_el.findall("s:c", XML_NS):
                    ref = c.attrib.get("r", "")
                    ci = _col_index(ref) if ref else (max_c + 1)
                    max_c = max(max_c, ci)
                    ctype = c.attrib.get("t", "")
                    if ctype == "inlineStr":
                        txt = "".join(t.text or "" for t in c.findall(".//s:t", XML_NS))
                    else:
                        v_el = c.find("s:v", XML_NS)
                        raw_v = v_el.text if (v_el is not None and v_el.text is not None) else ""
                        if ctype == "s" and raw_v.isdigit():
                            si_idx = int(raw_v)
                            txt = shared[si_idx] if si_idx < len(shared) else raw_v
                        else:
                            txt = raw_v
                    vals[ci] = txt.strip()
                if max_c >= 0:
                    row_list = [vals.get(i, "") for i in range(max_c + 1)]
                    if any(row_list):
                        grid.append(row_list)
            if len(grid) >= 2:
                header = grid[0]
                dict_rows = []
                for r in grid[1:]:
                    d = {header[i]: (r[i] if i < len(r) else "") for i in range(len(header)) if header[i]}
                    if any(d.values()):
                        dict_rows.append(d)
                tables.append((sname, dict_rows))
    return tables


def _read_csv_table(raw_bytes: bytes) -> List[Dict[str, str]]:
    text = None
    for enc in ("utf-8-sig", "utf-8", "gb18030", "gbk"):
        try:
            text = raw_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        return []
    reader = csv.DictReader(io.StringIO(text))
    return [
        {k.strip(): (v or "").strip() for k, v in row.items() if k}
        for row in reader
        if any((v or "").strip() for v in row.values())
    ]


def _pick_col(row: Dict[str, str], keywords: Tuple[str, ...]) -> Tuple[str, str]:
    for k, v in row.items():
        kl = k.lower()
        for kw in keywords:
            if kw in kl and v != "":
                return k, v
    return "", ""


def _rows_to_events(
    source_label: str,
    rows: List[Dict[str, str]],
    baselines: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    events: List[Dict[str, Any]] = []
    if not rows:
        return events
    bl = baselines or {}
    sleep_target = float(bl.get("sleep_target_hours") or 7.0)
    steps_target = int(bl.get("daily_steps_target") or 9000)
    stand_target = int(bl.get("daily_stand_hours_target") or 10)
    water_target = int(bl.get("daily_water_target_ml") or 2500)

    headers_joined = " ".join(rows[0].keys()).lower()
    is_sleep = any(k in headers_joined for k in ("睡眠", "sleep", "入睡", "深睡"))
    is_weight = any(k in headers_joined for k in ("体重", "weight", "腰围", "体脂"))
    is_workout = any(k in headers_joined for k in ("运动", "exercise", "workout", "配速", "骑行", "跑步", "爬升"))
    has_steps = any(k in headers_joined for k in ("步数", "step", "walk_step"))
    has_stand = any(k in headers_joined for k in ("站立", "起立", "活动小时", "stand", "active_hour"))
    has_water = any(k in headers_joined for k in ("喝水", "饮水", "water", "hydration"))

    for idx, row in enumerate(rows):
        _, d_raw = _pick_col(row, ("日期", "date", "开始时间", "测量时间", "入睡时间", "时间", "time"))
        d_str = _parse_date_str(d_raw)
        if not d_str:
            continue

        if is_sleep:
            k_dur, v_dur = _pick_col(row, ("睡眠时长", "总时长", "总睡眠", "duration", "sleep"))
            mins = _parse_duration_minutes(v_dur, k_dur)
            if mins and 60 <= mins <= 1080:
                hours = round(mins / 60.0, 2)
                events.append(
                    {
                        "id": f"vivo_export:{d_str}:sleep",
                        "date": d_str,
                        "dim": "physique",
                        "type": "sleep_hit" if hours >= sleep_target else "sleep_log",
                        "value": hours,
                        "unit": "h",
                        "note": f"vivo 健康导出睡眠 {hours}h（{source_label}）",
                        "tags": ["vivo", "睡眠"],
                        "source": "vivo_export",
                        "evidence": source_label,
                    }
                )
            continue

        if is_weight:
            _, v_w = _pick_col(row, ("体重", "weight"))
            w = _parse_float(v_w)
            if w and 30 <= w <= 200:
                events.append(
                    {
                        "id": f"vivo_export:{d_str}:weight",
                        "date": d_str,
                        "dim": "physique",
                        "type": "body_measure",
                        "value": round(w, 1),
                        "unit": "kg",
                        "note": f"vivo 健康体重记录 {w:.1f}kg",
                        "tags": ["vivo", "体重"],
                        "source": "vivo_export",
                        "evidence": source_label,
                    }
                )
            continue

        matched_daily = False
        if has_steps and not is_workout:
            _, v_steps = _pick_col(row, ("总步数", "步数", "steps", "step", "walk_step"))
            st = _parse_float(v_steps)
            if st and 100 <= st <= 100000:
                st_int = max(0, int(st + 0.5))
                events.append(
                    {
                        "id": f"{d_str}:steps_daily",
                        "date": d_str,
                        "dim": "physique",
                        "type": "steps_hit" if st_int >= steps_target else "steps_log",
                        "value": st_int,
                        "unit": "steps",
                        "note": f"vivo 健康每日步数 {st_int} 步",
                        "tags": ["vivo", "步数"],
                        "source": "vivo_export",
                        "evidence": source_label,
                    }
                )
                matched_daily = True

        if has_stand:
            _, v_stand = _pick_col(row, ("站立小时", "站立次数", "活动小时", "站立", "起立", "stand", "active_hour"))
            sh = _parse_float(v_stand)
            if sh is not None and 1 <= sh <= 24:
                sh_int = max(0, int(sh + 0.5))
                events.append(
                    {
                        "id": f"{d_str}:stand_daily",
                        "date": d_str,
                        "dim": "physique",
                        "type": "stand_hit" if sh_int >= stand_target else "stand_log",
                        "value": sh_int,
                        "unit": "次",
                        "note": f"vivo 健康起立 {sh_int} 次",
                        "tags": ["vivo", "起立"],
                        "source": "vivo_export",
                        "evidence": source_label,
                    }
                )
                matched_daily = True

        if has_water:
            k_w, v_water = _pick_col(row, ("饮水量", "喝水", "饮水", "water", "hydration"))
            wt = _parse_float(v_water)
            if wt and wt > 0:
                ml_raw = wt * 1000 if (wt <= 10 and ("l" in k_w.lower() or "升" in k_w)) else wt
                ml = max(0, int(ml_raw + 0.5))
                if 50 <= ml <= 10000:
                    events.append(
                        {
                            "id": f"{d_str}:water_daily",
                            "date": d_str,
                            "dim": "physique",
                            "type": "water_hit" if ml >= water_target else "water_log",
                            "value": ml,
                            "unit": "ml",
                            "note": f"vivo 健康饮水 {ml} ml",
                            "tags": ["vivo", "喝水"],
                            "source": "vivo_export",
                            "evidence": source_label,
                        }
                    )
                    matched_daily = True

        if matched_daily and not is_workout:
            continue

        if is_workout or ("时长" in headers_joined):
            _, wtype = _pick_col(row, ("运动类型", "类型", "sport", "type"))
            k_dur, v_dur = _pick_col(row, ("运动时长", "时长", "duration", "costtime"))
            _, v_dist = _pick_col(row, ("距离", "distance"))
            _, v_cal = _pick_col(row, ("热量", "卡路里", "calorie"))
            mins = _parse_duration_minutes(v_dur, k_dur) or 0.0
            if mins < 10:
                continue
            wlabel = wtype or "运动"
            bits = [f"{wlabel} {mins:.0f} 分钟"]
            dist = _parse_float(v_dist)
            if dist and dist > 0:
                km = dist / 1000.0 if dist > 100 else dist
                bits.append(f"{km:.2f} km")
            cal = _parse_float(v_cal)
            if cal and cal > 0:
                bits.append(f"{cal:.0f} kcal")
            sig = f"{d_str}:{wlabel}:{mins:.0f}:{idx}"
            events.append(
                {
                    "id": f"vivo_export:{d_str}:workout:{_hash8(sig)}",
                    "date": d_str,
                    "dim": "physique",
                    "type": "workout_long" if mins >= 45 else "workout_short",
                    "value": round(mins, 1),
                    "unit": "min",
                    "note": " · ".join(bits),
                    "tags": ["vivo", wlabel],
                    "source": "vivo_export",
                    "evidence": source_label,
                }
            )
    return events


def parse_vivo_export_bytes(
    filename: str,
    raw_bytes: bytes,
    password: Optional[str] = None,
    baselines: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Parse vivo official export (.zip / .xlsx / .csv) into normalized HUD events."""
    fname = filename or "vivo_export"
    lower = fname.lower()
    found_files: List[str] = []
    events: List[Dict[str, Any]] = []

    if lower.endswith(".zip"):
        pwd_bytes = password.encode("utf-8") if password else None
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                inner = info.filename
                il = inner.lower()
                if not (il.endswith(".xlsx") or il.endswith(".csv")):
                    continue
                found_files.append(inner)
                data = zf.read(info, pwd=pwd_bytes)
                if il.endswith(".xlsx"):
                    for sname, rows in _read_xlsx_tables(data):
                        events.extend(_rows_to_events(f"{inner}:{sname}", rows, baselines))
                elif il.endswith(".csv"):
                    events.extend(_rows_to_events(inner, _read_csv_table(data), baselines))
    elif lower.endswith(".xlsx"):
        found_files.append(fname)
        for sname, rows in _read_xlsx_tables(raw_bytes):
            events.extend(_rows_to_events(f"{fname}:{sname}", rows, baselines))
    elif lower.endswith(".csv"):
        found_files.append(fname)
        events.extend(_rows_to_events(fname, _read_csv_table(raw_bytes), baselines))
    else:
        raise ValueError("仅支持 vivo 官方导出的 .zip / .xlsx / .csv 文件")

    # Deduplicate within batch
    deduped = {}
    for ev in events:
        deduped[ev["id"]] = ev
    out = sorted(deduped.values(), key=lambda e: e["date"], reverse=True)
    return {"files_scanned": found_files, "count": len(out), "events": out}


def sync_from_keep(
    account: str,
    password: str,
    token_cache_path: Path,
    sport_types: Tuple[str, ...] = ("running", "hiking", "cycling", "walking"),
) -> Dict[str, Any]:
    """Pull workouts synced from vivo Health -> Keep.

    Credentials are never written into git; optional token cached in gitignored hud/.runtime/.
    """
    token = None
    if not account and not password and token_cache_path.exists():
        try:
            token = json.loads(token_cache_path.read_text(encoding="utf-8")).get("token")
        except Exception:
            token = None

    if not token:
        if not account or not password:
            raise ValueError("请输入 Keep 账号（手机号或邮箱）与密码")
        form_data = urllib.parse.urlencode(
            {"mobile": account, "password": password} if "@" not in account else {"email": account, "password": password}
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.gotokeep.com/v1.1/users/login",
            data=form_data,
            headers={
                "User-Agent": "Mozilla/5.0",
                "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")[:200]
            raise RuntimeError(f"Keep 登录失败 (HTTP {e.code}): {detail}")
        except Exception as e:
            raise RuntimeError(f"无法连接 Keep 接口: {e}")

        token = (body.get("data") or {}).get("token")
        if not token:
            raise RuntimeError(f"Keep 登录未返回 token: {body.get('text') or body}")
        token_cache_path.parent.mkdir(parents=True, exist_ok=True)
        token_cache_path.write_text(json.dumps({"token": token, "saved_at": datetime.now().isoformat()}), encoding="utf-8")

    headers = {"Authorization": f"Bearer {token}", "User-Agent": "Mozilla/5.0"}
    events: List[Dict[str, Any]] = []
    type_zh = {"running": "跑步", "hiking": "徒步", "cycling": "骑行", "walking": "健走"}

    for st in sport_types:
        url = f"https://api.gotokeep.com/pd/v3/stats/detail?dateUnit=all&type={st}&lastDate=0"
        req = urllib.request.Request(url, headers=headers, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except Exception:
            continue
        records = (data.get("data") or {}).get("records") or []
        for rec in records:
            for item in rec.get("logs") or []:
                stats = item.get("stats") or {}
                if stats.get("isDoubtful"):
                    continue
                run_id = str(stats.get("id") or "")
                start_ms = stats.get("startTime") or stats.get("endTime")
                if not run_id or not start_ms:
                    continue
                dt = datetime.fromtimestamp(float(start_ms) / 1000.0)
                dur_sec = float(stats.get("duration") or 0)
                mins = round(dur_sec / 60.0, 1)
                if mins < 10:
                    continue
                dist_m = float(stats.get("distance") or 0)
                cal = float(stats.get("calorie") or 0)
                zh = type_zh.get(st, st)
                bits = [f"{zh} {mins:.0f} 分钟"]
                if dist_m > 0:
                    bits.append(f"{dist_m / 1000.0:.2f} km")
                if cal > 0:
                    bits.append(f"{cal:.0f} kcal")
                events.append(
                    {
                        "id": f"keep:{run_id}",
                        "date": dt.date().isoformat(),
                        "ts": dt.astimezone().isoformat(timespec="seconds"),
                        "dim": "physique",
                        "type": "workout_long" if mins >= 45 else "workout_short",
                        "value": mins,
                        "unit": "min",
                        "note": " · ".join(bits) + "（vivo→Keep）",
                        "tags": ["vivo", "Keep", zh],
                        "source": "vivo_keep",
                        "evidence": f"keep:{run_id}",
                    }
                )

    events.sort(key=lambda e: e["date"], reverse=True)
    return {"count": len(events), "events": events}
