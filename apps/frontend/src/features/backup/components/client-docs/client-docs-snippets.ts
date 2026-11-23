export interface SnippetConfig {
  baseUrl: string
  backupKey: string
  triggerToken: string
  storageTargetId: number | string
}

export interface CodeSnippets {
  curl: string
  typescript: string
  python: string
}

export function getStartJobSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/start`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"storage_target_id": ${cfg.storageTargetId}}'`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ storage_target_id: ${cfg.storageTargetId} }),
})
const data = await res.json()`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={"storage_target_id": ${cfg.storageTargetId}},
)
data = res.json()`,
  }
}

export function getHeartbeatSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/heartbeat`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}"`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
  },
})`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
)`,
  }
}

export function getUploadUrlSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/upload-url`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"file_name": "backup-2026-11-23.tar.gz", "content_type": "application/gzip"}'`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    file_name: "backup-2026-11-23.tar.gz",
    content_type: "application/gzip",
  }),
})
const { upload_url, required_headers, file_path } = await res.json()`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={
        "file_name": "backup-2026-11-23.tar.gz",
        "content_type": "application/gzip",
    },
)
grant = res.json()`,
  }
}

export function getLocalUploadSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/upload?file_name=backup-2026-11-23.tar.gz`
  return {
    curl: `curl -X PUT "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @./backup-2026-11-23.tar.gz`,
    typescript: `const res = await fetch("${url}", {
  method: "PUT",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/octet-stream",
  },
  body: archiveBuffer,
})
const { file_path, bytes_uploaded, sha256 } = await res.json()`,
    python: `import requests

with open("backup-2026-11-23.tar.gz", "rb") as f:
    res = requests.put(
        "${url}",
        headers={
            "Authorization": "Bearer ${cfg.backupKey}",
            "Content-Type": "application/octet-stream",
        },
        data=f,
    )
data = res.json()`,
  }
}

export function getResultSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/result`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "status": "success",
    "file_path": "<file_path_from_upload>",
    "file_size_bytes": 1048576,
    "sha256": "<64_char_hex_sha256>"
  }'`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    status: "success",
    file_path: filePath,
    file_size_bytes: fileSizeBytes,
    sha256,
  }),
})`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={
        "status": "success",
        "file_path": file_path,
        "file_size_bytes": file_size_bytes,
        "sha256": sha256,
    },
)`,
  }
}
