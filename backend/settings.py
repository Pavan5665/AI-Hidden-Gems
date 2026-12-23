"""Local development configuration. Secret files are excluded from releases."""
import os
import secrets
from pathlib import Path

DATA_DIR = Path(os.environ.get("HG_DATA_DIR", Path(__file__).parent)).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)

def load_local_secret():
    path = DATA_DIR / '.jwt-secret'
    if not path.exists():
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            pass
        else:
            with os.fdopen(fd, 'w', encoding='utf-8') as stream:
                stream.write(secrets.token_hex(32))
    return path.read_text(encoding='utf-8').strip()
