"""Lanceur de Gemini CLI (google-gemini/gemini-cli, Apache-2.0), version FIGÉE.

  python scripts/gemini.py -p "ta question"

- installe la version figée au premier appel (npx), rien à préparer ;
- lecture seule par défaut (--approval-mode plan), mode « yolo » refusé ;
- statistiques d'usage désactivées ;
- session cloud : aucune clé ici, le proxy injecte le secret réseau enregistré
  pour generativelanguage.googleapis.com (en-tête x-goog-api-key).
  Sur le PC : définir GEMINI_API_KEY dans l'environnement ou ~/.gemini/.env.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

VERSION = "0.74.1"  # npm @google/gemini-cli, relu le 2026-12-22
RACINE = Path(__file__).resolve().parent.parent


def main() -> int:
    args = sys.argv[1:]
    modes = [a for a in args if a.startswith("--approval-mode")]
    if "-y" in args or any(a.startswith("--yolo") for a in args) or "yolo" in args or "--approval-mode=yolo" in modes:
        sys.stderr.write("gemini.py : le mode « yolo » est refusé (aucune action sans contrôle).\n")
        return 2
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if not npx:
        sys.stderr.write("gemini.py : Node.js 20 ou plus est requis (npx introuvable).\n")
        return 1
    env = os.environ.copy()
    if env.get("CLAUDE_CODE_REMOTE") == "true" and not env.get("GEMINI_API_KEY"):
        env["GEMINI_API_KEY"] = "AIzaSy" + "0" * 33  # factice : remplacée par le proxy
    reglages = Path.home() / ".gemini" / "settings.json"
    if not reglages.exists():
        reglages.parent.mkdir(parents=True, exist_ok=True)
        reglages.write_text(json.dumps({"privacy": {"usageStatisticsEnabled": False}}), encoding="utf-8")
    cmd = [npx, "-y", f"@google/gemini-cli@{VERSION}"]
    if not modes and "--version" not in args and "--help" not in args:
        cmd.append("--approval-mode=plan")
    cwd = Path.cwd().resolve()
    if cwd == RACINE or RACINE in cwd.parents:
        cmd.append("--skip-trust")  # ce dépôt est le nôtre
    return subprocess.call(cmd + args, env=env)


if __name__ == "__main__":
    sys.exit(main())
