"""Require ordinary paths on known local Windows drives for private inputs and outputs."""
import os
from pathlib import Path
import re
import stat


def drive_kind(anchor):
    import ctypes
    fn = ctypes.WinDLL('kernel32', use_last_error=True).GetDriveTypeW
    fn.argtypes = [ctypes.c_wchar_p]
    fn.restype = ctypes.c_uint
    return fn(anchor)


def windows_root(raw):
    if not re.match(r'^[A-Za-z]:[\\/]', raw) or drive_kind(raw[:2]+'\\') not in {2, 3, 6}:
        raise ValueError('Choose an unredirected local drive.')


def local(path):
    path = Path(path)
    raw = str(path)
    if (raw.replace('\\','/').startswith('//') or '..' in path.parts or
            ':' in raw[len(path.drive):] or (path.drive and not path.root) or
            (os.name == 'nt' and path.root and not path.drive)):
        raise ValueError('Choose an ordinary local file path without parent traversal.')
    full = path.absolute()
    if os.name == 'nt':
        windows_root(str(full))
    for entry in (*reversed(full.parents), full):
        if entry.name and os.name == 'nt' and (entry.name.endswith((' ','.')) or
                re.fullmatch(r'(?i)(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?',entry.name)):
            raise ValueError('Reserved path.')
        try:
            info=entry.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError('Use local paths without links or redirects.')
        if entry==full and stat.S_ISREG(info.st_mode) and info.st_nlink>1:
            raise ValueError('Use a file without hard links.')
    return full
