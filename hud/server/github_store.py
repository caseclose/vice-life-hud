"""GitHub REST API dual-repo mirror & atomic writer for Cloud VICE LIFE HUD.

Pure Python standard library (urllib.request, tarfile, json, base64, concurrent.futures).
Materializes lightweight text/CSV/JSON files from your private my-life and
optional personal-finance repos into /tmp/vice_hud_cache/ so existing parsers,
engine, and finance calculators run with zero code duplication.
"""
from __future__ import annotations

import base64
import io
import json
import os
import shutil
import tarfile
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple, Union

GITHUB_API = "https://api.github.com"
CACHE_ROOT = Path(os.environ.get("HUD_CACHE_DIR", str(Path(tempfile.gettempdir()) / "vice_hud_cache")))
META_FILE = CACHE_ROOT / ".meta.json"
SHA_TTL_SECONDS = 8.0

_SYNC_LOCK = threading.Lock()

# Only extract lightweight text/data files needed by HUD (skip hud/, tools/, screenshots/, assets/, binaries)
MYLIFE_ALLOW_TOP = {
    "README.md",
    "AGENTS.md",
    "metrics",
    "journal",
    "thoughts",
    "decisions",
    "growth",
    "values",
    "life",
    "work",
    "finance",
    "goals",
    "achievements",
    "people",
}
MYLIFE_ALLOW_EXT = {".md", ".json", ".jsonl", ".txt", ".csv"}

FINANCE_ALLOW_TOP = {"data", "README.md", "AGENTS.md"}
FINANCE_ALLOW_EXT = {".csv", ".md", ".json"}


def _repo_config() -> Tuple[str, str, str, str]:
    token = (os.environ.get("HUD_GITHUB_TOKEN") or "").strip()
    if not token:
        raise RuntimeError("缺少环境变量 HUD_GITHUB_TOKEN")
    ml_repo = (os.environ.get("HUD_MYLIFE_REPO") or "").strip()
    if not ml_repo:
        raise RuntimeError("缺少环境变量 HUD_MYLIFE_REPO（格式：owner/repo）")
    pf_repo = (os.environ.get("HUD_FINANCE_REPO") or "").strip()
    branch = (os.environ.get("HUD_BRANCH") or "main").strip()
    return token, ml_repo, pf_repo, branch


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Strip Authorization header when GitHub redirects tarball downloads to codeload/S3."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is None:
            return None
        old_host = urllib.parse.urlparse(req.full_url).hostname or ""
        new_host = urllib.parse.urlparse(newurl).hostname or ""
        if old_host != new_host and not new_host.endswith(".github.com"):
            new_req.remove_header("Authorization")
        return new_req


_OPENER = urllib.request.build_opener(_SafeRedirectHandler)


def _gh_request(
    method: str,
    url: str,
    token: str,
    payload: Optional[Dict[str, Any]] = None,
    accept: str = "application/vnd.github+json",
    timeout: float = 25.0,
) -> Tuple[int, bytes]:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": accept,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "vice-life-hud-cloud/1.0",
    }
    data = None
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with _OPENER.open(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        body = e.read()
        return e.code, body


def _get_branch_head(repo: str, branch: str, token: str) -> Optional[Tuple[str, Optional[str]]]:
    url = f"{GITHUB_API}/repos/{repo}/commits/{urllib.parse.quote(branch, safe='')}"
    status, body = _gh_request("GET", url, token)
    if status == 404:
        return None
    if status != 200:
        msg = _extract_gh_error(body)
        raise RuntimeError(f"读取 {repo}@{branch} 失败 (HTTP {status}): {msg}")
    data = json.loads(body.decode("utf-8"))
    sha = str(data.get("sha") or "")
    if not sha:
        return None
    commit = data.get("commit") or {}
    updated_at = (
        str(
            (commit.get("committer") or {}).get("date")
            or (commit.get("author") or {}).get("date")
            or ""
        )
        or None
    )
    return sha, updated_at


def _get_branch_sha(repo: str, branch: str, token: str) -> Optional[str]:
    head = _get_branch_head(repo, branch, token)
    return head[0] if head else None


def _extract_gh_error(body: bytes) -> str:
    try:
        return str(json.loads(body.decode("utf-8")).get("message") or body[:200])
    except Exception:
        return body[:200].decode("utf-8", errors="ignore")


def _should_extract(rel: str, allow_top: set, allow_ext: set) -> bool:
    if not rel or rel.startswith("/") or ".." in Path(rel).parts:
        return False
    parts = Path(rel).parts
    if not parts:
        return False
    top = parts[0]
    if top not in allow_top:
        return False
    if Path(rel).suffix.lower() not in allow_ext:
        return False
    return True


def _download_and_extract(repo: str, sha: str, token: str, target_dir: Path, allow_top: set, allow_ext: set) -> None:
    url = f"{GITHUB_API}/repos/{repo}/tarball/{sha}"
    status, raw = _gh_request("GET", url, token, accept="*/*", timeout=40.0)
    if status != 200:
        raise RuntimeError(f"下载 {repo} 快照失败 (HTTP {status}): {_extract_gh_error(raw)}")

    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix=f".sync-{target_dir.name}-", dir=str(CACHE_ROOT)))
    try:
        with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as tf:
            for member in tf.getmembers():
                if not member.isfile():
                    continue
                # Strip GitHub's top-level "<owner>-<repo>-<shortsha>/" directory
                parts = Path(member.name).parts
                if len(parts) < 2:
                    continue
                rel = "/".join(parts[1:])
                if not _should_extract(rel, allow_top, allow_ext):
                    continue
                dest = (tmp_dir / rel).resolve()
                if tmp_dir.resolve() not in dest.parents:
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                src = tf.extractfile(member)
                if src is not None:
                    dest.write_bytes(src.read())

        backup = CACHE_ROOT / f".old-{target_dir.name}-{os.getpid()}-{int(time.time()*1000)}"
        if target_dir.exists():
            target_dir.rename(backup)
        tmp_dir.rename(target_dir)
        if backup.exists():
            shutil.rmtree(backup, ignore_errors=True)
    except Exception:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise


def _load_meta() -> Dict[str, Any]:
    if not META_FILE.exists():
        return {}
    try:
        return json.loads(META_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _save_meta(meta: Dict[str, Any]) -> None:
    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    tmp = META_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    tmp.replace(META_FILE)


def sync_repos(force: bool = False) -> Tuple[Path, Optional[Path], Dict[str, Any]]:
    """Ensure /tmp/vice_hud_cache/{my-life,personal-finance} matches GitHub HEAD.

    Returns (mylife_root, finance_root_or_none, sync_info).
    """
    token, ml_repo, pf_repo, branch = _repo_config()
    ml_dir = CACHE_ROOT / "my-life"
    pf_dir = CACHE_ROOT / "personal-finance"

    with _SYNC_LOCK:
        meta = _load_meta()
        now = time.time()

        # Fast-path inside short TTL window when cache is warm and not forced
        if (
            not force
            and ml_dir.exists()
            and meta.get("ml_sha")
            and (now - float(meta.get("checked_at", 0))) < SHA_TTL_SECONDS
        ):
            pf_path = pf_dir if (pf_dir / "data").exists() else None
            return ml_dir, pf_path, {
                "cached": True,
                "my_life_repo": ml_repo,
                "my_life_sha": meta.get("ml_sha", "")[:7],
                "my_life_updated_at": meta.get("my_life_updated_at"),
                "finance_repo": pf_repo,
                "finance_sha": (meta.get("pf_sha") or "")[:7],
                "finance_updated_at": meta.get("finance_updated_at"),
                "branch": branch,
            }

        # Check HEAD SHAs & commit timestamps of both repos in parallel (~100ms)
        with ThreadPoolExecutor(max_workers=2) as ex:
            f_ml = ex.submit(_get_branch_head, ml_repo, branch, token)
            f_pf = ex.submit(_get_branch_head, pf_repo, branch, token) if pf_repo else None
            ml_head = f_ml.result()
            pf_head = None
            if f_pf is not None:
                try:
                    pf_head = f_pf.result()
                except Exception:
                    pf_head = None

        ml_sha = ml_head[0] if ml_head else None
        ml_updated_at = ml_head[1] if ml_head else None
        pf_sha = pf_head[0] if pf_head else None
        pf_updated_at = pf_head[1] if pf_head else None

        if not ml_sha:
            raise RuntimeError(f"无法访问主仓库 {ml_repo}@{branch}，请确认 Fine-Grained Token 已授权该仓库")

        need_ml = (not ml_dir.exists()) or (meta.get("ml_sha") != ml_sha)
        need_pf = bool(pf_sha) and ((not (pf_dir / "data").exists()) or (meta.get("pf_sha") != pf_sha))

        if need_ml or need_pf:
            with ThreadPoolExecutor(max_workers=2) as ex:
                tasks = []
                if need_ml:
                    tasks.append(ex.submit(
                        _download_and_extract, ml_repo, ml_sha, token, ml_dir, MYLIFE_ALLOW_TOP, MYLIFE_ALLOW_EXT
                    ))
                if need_pf and pf_sha:
                    tasks.append(ex.submit(
                        _download_and_extract, pf_repo, pf_sha, token, pf_dir, FINANCE_ALLOW_TOP, FINANCE_ALLOW_EXT
                    ))
                for t in tasks:
                    t.result()

        meta.update({
            "ml_sha": ml_sha,
            "pf_sha": pf_sha,
            "my_life_updated_at": ml_updated_at,
            "finance_updated_at": pf_updated_at,
            "checked_at": time.time(),
            "branch": branch,
        })
        _save_meta(meta)

        pf_path = pf_dir if (pf_dir / "data").exists() else None
        return ml_dir, pf_path, {
            "cached": not (need_ml or need_pf),
            "my_life_repo": ml_repo,
            "my_life_sha": ml_sha[:7],
            "my_life_updated_at": ml_updated_at,
            "finance_repo": pf_repo,
            "finance_sha": (pf_sha or "")[:7],
            "finance_updated_at": pf_updated_at,
            "branch": branch,
        }


class GitHubConflictError(RuntimeError):
    status_code = 409


def _write_local_mirror_file(local_file: Path, content: str) -> None:
    with _SYNC_LOCK:
        local_file.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=f".{local_file.name}.", suffix=".tmp", dir=str(local_file.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(content)
            os.replace(tmp_name, local_file)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise


def _fetch_remote_file_content(
    repo: str,
    clean_path: str,
    quoted_path: str,
    branch: str,
    token: str,
) -> Tuple[Optional[str], str]:
    url = f"{GITHUB_API}/repos/{repo}/contents/{quoted_path}?ref={urllib.parse.quote(branch, safe='')}"
    status_get, body_get = _gh_request("GET", url, token)
    if status_get == 404:
        return None, ""
    if status_get != 200:
        raise RuntimeError(f"读取远端文件 {repo}/{clean_path} 失败 (HTTP {status_get}): {_extract_gh_error(body_get)}")

    info = json.loads(body_get.decode("utf-8"))
    blob_sha = str(info.get("sha") or "") or None
    encoding = str(info.get("encoding") or "").lower()
    size = int(info.get("size") or 0)
    raw_b64 = info.get("content") if isinstance(info.get("content"), str) else ""

    if encoding == "none" or (not raw_b64 and size > 0):
        if not blob_sha:
            raise RuntimeError(f"远端文件 {repo}/{clean_path} 内容为空且缺少 blob SHA，拒绝覆盖历史数据")
        blob_url = f"{GITHUB_API}/repos/{repo}/git/blobs/{urllib.parse.quote(blob_sha, safe='')}"
        st_b, body_b = _gh_request("GET", blob_url, token)
        if st_b != 200:
            raise RuntimeError(f"读取远端大文件 blob {repo}/{clean_path} 失败 (HTTP {st_b}): {_extract_gh_error(body_b)}")
        b_info = json.loads(body_b.decode("utf-8"))
        b_content = b_info.get("content") if isinstance(b_info.get("content"), str) else ""
        if not b_content and size > 0:
            raise RuntimeError(f"远端文件 {repo}/{clean_path} blob 内容为空，拒绝覆盖历史数据")
        return blob_sha, (base64.b64decode(b_content).decode("utf-8") if b_content else "")

    if raw_b64:
        if encoding and encoding != "base64":
            raise RuntimeError(f"不支持的远端文件编码 {encoding} ({repo}/{clean_path})")
        return blob_sha, base64.b64decode(raw_b64).decode("utf-8")

    return blob_sha, ""


def _advance_meta(repo_kind: str, new_commit_sha: str, new_commit_date: str) -> None:
    with _SYNC_LOCK:
        meta = _load_meta()
        if repo_kind == "my-life":
            if new_commit_sha:
                meta["ml_sha"] = new_commit_sha
            if new_commit_date:
                meta["my_life_updated_at"] = new_commit_date
        else:
            if new_commit_sha:
                meta["pf_sha"] = new_commit_sha
            if new_commit_date:
                meta["finance_updated_at"] = new_commit_date
        meta["checked_at"] = time.time()
        _save_meta(meta)


UpdaterResult = Union[None, str, Tuple[str, bool], Dict[str, Any]]


def update_file(
    repo_kind: str,
    rel_path: str,
    updater: Callable[[str], UpdaterResult],
    message: str,
    max_retries: int = 2,
) -> Dict[str, Any]:
    """Atomically read-modify-write a file on GitHub via Contents API with 409/422 retry.

    Never overwrites concurrent commits: on every attempt, fetches latest remote content + exact
    blob SHA, invokes `updater(latest_content)`, and PUTs with that exact blob SHA.
    """
    token, ml_repo, pf_repo, branch = _repo_config()
    clean_path = rel_path.lstrip("/")
    if repo_kind == "my-life":
        repo = ml_repo
        local_file = CACHE_ROOT / "my-life" / clean_path
    elif repo_kind == "personal-finance":
        if not pf_repo:
            raise RuntimeError("未配置环境变量 HUD_FINANCE_REPO，无法写入财务仓库")
        repo = pf_repo
        local_file = CACHE_ROOT / "personal-finance" / clean_path
    else:
        raise ValueError(f"未知仓库类型: {repo_kind}")

    quoted_path = urllib.parse.quote(clean_path, safe="/")
    url = f"{GITHUB_API}/repos/{repo}/contents/{quoted_path}"

    for attempt in range(max_retries + 1):
        blob_sha, latest_content = _fetch_remote_file_content(repo, clean_path, quoted_path, branch, token)

        upd = updater(latest_content)
        changed = True
        new_content = latest_content
        if upd is None:
            changed = False
        elif isinstance(upd, dict):
            new_content = str(upd.get("content", latest_content))
            changed = bool(upd.get("changed", True))
        elif isinstance(upd, tuple):
            new_content = str(upd[0])
            changed = bool(upd[1])
        else:
            new_content = str(upd)
            changed = True

        if not changed:
            _write_local_mirror_file(local_file, latest_content)
            return {
                "repo": repo,
                "path": clean_path,
                "commit_sha": "",
                "committed_at": "",
                "content": latest_content,
                "message": message,
                "skipped": True,
            }

        b64_content = base64.b64encode(new_content.encode("utf-8")).decode("ascii")
        payload: Dict[str, Any] = {
            "message": message,
            "content": b64_content,
            "branch": branch,
        }
        if blob_sha:
            payload["sha"] = blob_sha

        status_put, body_put = _gh_request("PUT", url, token, payload=payload)
        if status_put in (409, 422):
            if attempt < max_retries:
                continue
            raise GitHubConflictError(f"远端 {repo}/{clean_path} 刚刚被其他设备更新，请刷新页面后重试")
        if status_put not in (200, 201):
            raise RuntimeError(f"提交到 {repo}/{clean_path} 失败 (HTTP {status_put}): {_extract_gh_error(body_put)}")

        resp = json.loads(body_put.decode("utf-8"))
        commit_obj = resp.get("commit") or {}
        new_commit_sha = str(commit_obj.get("sha") or "")
        new_commit_date = (
            str(
                (commit_obj.get("committer") or {}).get("date")
                or (commit_obj.get("author") or {}).get("date")
                or ""
            )
            or datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        )

        _write_local_mirror_file(local_file, new_content)
        _advance_meta(repo_kind, new_commit_sha, new_commit_date)

        return {
            "repo": repo,
            "path": clean_path,
            "commit_sha": new_commit_sha[:7],
            "committed_at": new_commit_date,
            "content": new_content,
            "message": message,
        }

    raise GitHubConflictError(f"远端 {repo}/{clean_path} 并发写入冲突，请刷新页面后重试")


def commit_file(
    repo_kind: str,
    rel_path: str,
    message: str,
    expected_blob_sha: Optional[str] = None,
) -> Dict[str, Any]:
    """Commit a modified/created file from /tmp mirror straight to GitHub via Contents API."""
    token, ml_repo, pf_repo, branch = _repo_config()
    clean_path = rel_path.lstrip("/")
    if repo_kind == "my-life":
        repo = ml_repo
        local_file = CACHE_ROOT / "my-life" / clean_path
    elif repo_kind == "personal-finance":
        if not pf_repo:
            raise RuntimeError("未配置环境变量 HUD_FINANCE_REPO，无法写入财务仓库")
        repo = pf_repo
        local_file = CACHE_ROOT / "personal-finance" / clean_path
    else:
        raise ValueError(f"未知仓库类型: {repo_kind}")

    if not local_file.is_file():
        raise FileNotFoundError(f"待提交文件不存在: {local_file}")

    raw_bytes = local_file.read_bytes()
    b64_content = base64.b64encode(raw_bytes).decode("ascii")
    quoted_path = urllib.parse.quote(clean_path, safe="/")
    url = f"{GITHUB_API}/repos/{repo}/contents/{quoted_path}"

    blob_sha = expected_blob_sha
    if blob_sha is None:
        status_get, body_get = _gh_request("GET", f"{url}?ref={urllib.parse.quote(branch, safe='')}", token)
        if status_get == 200:
            blob_sha = json.loads(body_get.decode("utf-8")).get("sha")
        elif status_get != 404:
            raise RuntimeError(f"读取远端文件 {repo}/{clean_path} 失败 (HTTP {status_get}): {_extract_gh_error(body_get)}")

    payload: Dict[str, Any] = {
        "message": message,
        "content": b64_content,
        "branch": branch,
    }
    if blob_sha:
        payload["sha"] = blob_sha

    status_put, body_put = _gh_request("PUT", url, token, payload=payload)
    if status_put in (409, 422):
        raise GitHubConflictError(f"远端 {repo}/{clean_path} 刚刚被其他设备更新，请刷新页面后重试")
    if status_put not in (200, 201):
        raise RuntimeError(f"提交到 {repo}/{clean_path} 失败 (HTTP {status_put}): {_extract_gh_error(body_put)}")

    resp = json.loads(body_put.decode("utf-8"))
    commit_obj = resp.get("commit") or {}
    new_commit_sha = str(commit_obj.get("sha") or "")
    new_commit_date = (
        str(
            (commit_obj.get("committer") or {}).get("date")
            or (commit_obj.get("author") or {}).get("date")
            or ""
        )
        or datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    )

    _advance_meta(repo_kind, new_commit_sha, new_commit_date)

    return {
        "repo": repo,
        "path": clean_path,
        "commit_sha": new_commit_sha[:7],
        "committed_at": new_commit_date,
        "content": raw_bytes.decode("utf-8", errors="replace"),
        "message": message,
    }
