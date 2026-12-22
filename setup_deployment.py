
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
BACKUP = ROOT / "deployment_backup"

files = [
    FRONTEND / "src/App.jsx",
    FRONTEND / "src/components/AIVideoStudioPage.jsx",
    FRONTEND / "src/components/ExportStudioPage.jsx",
    FRONTEND / "src/components/VideoEditorPage.jsx",
    FRONTEND / "src/components/VisualStudioPage.jsx",
]

config = FRONTEND / "webpack.config.cjs"

changes = {}

for file in files:
    original = file.read_text(encoding="utf-8")

    updated = original.replace(
        "http://127.0.0.1:8765", ""
    ).replace(
        "http://localhost:8765", ""
    )

    changes[file] = updated

content = config.read_text(encoding="utf-8")

if "proxy:" not in content:
    anchor = "historyApiFallback: true,"

    if anchor not in content:
        raise RuntimeError("Webpack configuration anchor not found.")

    content = content.replace(
        anchor,
        """historyApiFallback: true,

    proxy: [
      {
        context: ["/api"],
        target: "http://127.0.0.1:8765",
        changeOrigin: true,
        timeout: 0,
        proxyTimeout: 0,
      },
    ],""",
        1,
    )

changes[config] = content

for file, updated in changes.items():
    backup_file = BACKUP / file.relative_to(ROOT)
    backup_file.parent.mkdir(parents=True, exist_ok=True)

    if not backup_file.exists():
        shutil.copy2(file, backup_file)

    file.write_text(updated, encoding="utf-8")
    print("UPDATED:", file.name)

print()
print("DEPLOYMENT CONFIGURATION SUCCESSFUL")
print("Backups:", BACKUP)
