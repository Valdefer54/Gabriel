"""Build the judge and source archives from the standalone extension project."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "release"


def add_tree(archive, directory, destination):
    for item in sorted(directory.rglob("*")):
        if item.is_file():
            archive.write(item, destination / item.relative_to(directory))


def package():
    output_files = [
        "demo/index.html", "README.md", "README.es.md", "DEVELOPMENT.md", "LICENSE", ".gitignore", ".env.example",
        "package.json", "package-lock.json", "build.mjs", "context.test.mjs",
        "server/start.mjs", "server/http.mjs", "server/analysis.mjs",
        "server/analysis.test.mjs", ".github/workflows/verify.yml",
        "scripts/package_demo.py",
        "submission/CHECKLIST.md", "submission/JUDGES.txt",
        "submission/THIRD-PARTY.md", "submission/library-news.html",
    ]
    app_files = [
        "manifest.json", "background.js", "context.js", "extract.js", "panel.js",
        "panel.css", "panel.html",
    ]
    app_files.extend(str(path.relative_to(ROOT / "src")) for path in sorted((ROOT / "src/icons").glob("*")) if path.is_file())
    for name in app_files:
        if (ROOT / "src" / name).read_bytes() != (ROOT / "dist" / name).read_bytes():
            raise SystemExit("Run npm run build before packaging.")
    OUTPUT.mkdir(exist_ok=True)
    with ZipFile(OUTPUT / "gabriel-source.zip", "w", ZIP_DEFLATED) as archive:
        for name in output_files + ["src/" + name for name in app_files]:
            archive.write(ROOT / name, name)
        add_tree(archive, ROOT / ".kiro", Path(".kiro"))
    with ZipFile(OUTPUT / "gabriel-test-build.zip", "w", ZIP_DEFLATED) as archive:
        for name in app_files:
            archive.write(ROOT / "dist" / name, "dist/" + name)
        add_tree(archive, ROOT / "dist/zip", Path("dist/zip"))
        # Ship PDF.js runtime assets and their accompanying font and character map notices.
        for name in ["pdf.min.mjs", "pdf.worker.min.mjs", "LICENSE"]:
            archive.write(ROOT / "dist/pdf" / name, "dist/pdf/" + name)
        for name in ["cmaps", "standard_fonts"]:
            add_tree(archive, ROOT / "dist/pdf" / name, Path("dist/pdf") / name)
        for name in ["server/start.mjs", "server/http.mjs", "server/analysis.mjs",
                     "src/manifest.json", "LICENSE"]:
            archive.write(ROOT / name, name)
        archive.write(ROOT / "demo/index.html", "demo/index.html")
        archive.write(ROOT / ".env.example", "configuration.txt")
        for name in ["JUDGES.txt", "library-news.html", "THIRD-PARTY.md"]:
            archive.write(ROOT / "submission" / name, name)


if __name__ == "__main__":
    package()
