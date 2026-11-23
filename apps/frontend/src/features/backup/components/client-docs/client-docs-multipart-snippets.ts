import type { CodeSnippets, SnippetConfig } from './client-docs-snippets'

export function getMultipartInitiateSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/multipart-uploads`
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
const { upload_id, file_path, status } = await res.json()`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={
        "file_name": "backup-2026-11-23.tar.gz",
        "content_type": "application/gzip",
    },
)
upload = res.json()`,
  }
}

export function getMultipartPartsSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/parts`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"part_numbers": [1, 2, 3]}'`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ part_numbers: [1, 2, 3] }),
})
const { parts } = await res.json()`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={"part_numbers": [1, 2, 3]},
)
parts = res.json()["parts"]`,
  }
}

export function getMultipartCompleteSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/complete`
  return {
    curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${cfg.backupKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"parts": [{"part_number": 1, "etag": "\\"d41d8cd98f00b204e9800998ecf8427e\\""}]}'`,
    typescript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${cfg.backupKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    parts: [{ part_number: 1, etag }],
  }),
})
const completed = await res.json()`,
    python: `import requests

res = requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${cfg.backupKey}"},
    json={"parts": [{"part_number": 1, "etag": etag}]},
)
completed = res.json()`,
  }
}

export function getMultipartAbortSnippets(cfg: SnippetConfig): CodeSnippets {
  const url = `${cfg.baseUrl}/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/abort`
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
