"""Package exactly the allowlisted extension files with stable archive metadata."""
import json
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent.parent
plan = json.load(sys.stdin)
for browser in ('chrome', 'firefox'):
    source = root / 'dist' / browser
    output = root / 'dist' / f'immersion-{browser}.zip'
    with NamedTemporaryFile(dir=output.parent, delete=False) as staging:
        temporary = Path(staging.name)
    try:
        with ZipFile(temporary, 'w') as archive:
            for name in sorted(set(plan[browser])):
                file = (source / name).resolve()
                if not file.is_relative_to(source.resolve()) or not file.is_file():
                    raise RuntimeError(f'Invalid or missing release file: {name}')
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, file.read_bytes(), compress_type=ZIP_DEFLATED)
        temporary.chmod(0o644)
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f'Packaged {output.name}')
