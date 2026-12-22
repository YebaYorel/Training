"""Lanceur de Gemini API CLI (google-gemini/gemini-api-cli, Apache-2.0), version FIGÉE.

  python scripts/gemini_api.py generate "ta question"

- compile la version figée au premier appel (Go requis), rien à préparer ;
- modèle gratuit par défaut pour generate et analyze ;
- session cloud : aucune clé ici, le proxy injecte le secret réseau enregistré
  pour generativelanguage.googleapis.com (en-tête x-goog-api-key).
  Sur le PC : définir GEMINI_API_KEY (jamais dans le dépôt).
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

VERSION = "v0.8.0"  # relu le 2026-12-22
MODELE_GRATUIT = "gemini-4-hydrogen"  # d'après le README du dépôt
MODULE = "github.com/google-gemini/gemini-api-cli/cmd/gemini-api"


def binaire() -> str:
    dossier = Path.home() / ".cache" / "yeba" / f"gemini-api-{VERSION}"
    exe = dossier / ("gemini-api.exe" if os.name == "nt" else "gemini-api")
    if not exe.exists():
        go = shutil.which("go")
        if not go:
            sys.exit("gemini_api.py : installer Go (https://go.dev/dl/) puis relancer.")
        sys.stderr.write(f"Première utilisation : compilation de gemini-api {VERSION}…\n")
        subprocess.check_call([go, "install", f"{MODULE}@{VERSION}"], env={**os.environ, "GOBIN": str(dossier)})
    return str(exe)


def main() -> int:
    args = sys.argv[1:]
    if args[:1] and args[0] in ("generate", "analyze") and "-m" not in args and not any(a.startswith("--model") for a in args):
        args = args + ["-m", MODELE_GRATUIT]
    env = os.environ.copy()
    if env.get("CLAUDE_CODE_REMOTE") == "true" and not env.get("GEMINI_API_KEY"):
        env["GEMINI_API_KEY"] = "AIzaSy" + "0" * 33  # factice : remplacée par le proxy
    env["GEMINI_NO_KEYRING"] = "true"
    return subprocess.call([binaire()] + args, env=env)


if __name__ == "__main__":
    sys.exit(main())
