"""Installe Sellbird (ethanplusai/sellbird, AGPL-3.0) sur le PC, à la version relue.

  python scripts/installer_sellbird_pc.py [dossier]

N'envoie rien, ne se connecte à aucune boîte mail et ne modifie aucune
configuration d'agent : ces étapes restent manuelles (voir le skill « sellbird »).
"""
import pathlib
import shutil
import subprocess
import sys

COMMIT = "b9787e43dd06f75fb000b42aab8cd611fd93abb4"
URL = "https://github.com/ethanplusai/sellbird.git"


def run(*args, cwd=None):
    subprocess.run([str(a) for a in args], cwd=cwd, check=True)


def main() -> int:
    if sys.version_info < (3, 11):
        print("Python 3.11 ou plus récent est nécessaire.")
        return 1
    ici = pathlib.Path(__file__).resolve().parent.parent
    dest = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path.home() / "sellbird-yeba").resolve()
    if not (dest / ".git").exists():
        run("git", "clone", "-q", URL, dest)
    run("git", "-c", "advice.detachedHead=false", "checkout", "-q", COMMIT, cwd=dest)
    run(sys.executable, "-m", "venv", dest / ".venv")
    bin_ = dest / ".venv" / ("Scripts" if sys.platform == "win32" else "bin")
    run(bin_ / "python", "-m", "pip", "install", "-q", "-e", dest)
    for source, cible in (("sellbird.local.yaml", "sellbird.local.yaml"), ("email_rules.md", "skills/email_rules.md")):
        if not (dest / cible).exists():  # ne jamais écraser vos réglages
            shutil.copy(ici / "examples" / "sellbird" / source, dest / cible)
    print(f"\nSellbird est installé dans {dest}\nTableau de bord : {bin_ / 'sellbird'} dashboard")
    return 0


if __name__ == "__main__":
    sys.exit(main())
