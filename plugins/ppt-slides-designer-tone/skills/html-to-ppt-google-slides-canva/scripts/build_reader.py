"""Build the optional offline reader in a private Studio copy using pre-downloaded, verified inputs."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import tarfile
import re

DIGESTS = {
    'pdf.js': 'e3d99fe758b806291b2f021400bb6830187f6483784c9e0cdde1557bbf985284',
    'pdf.worker.js': '8348532fd71af554b83a2c4ce4411bcb51f4e0f7868b0b3792862b27cf2e67c1',
    'pdf.tgz': '7461aefcd27c4ef0dd76f9ca5760f09466eb6b3f934432670c12132e7b3d6faa',
    'ocr.tgz': '1b5863e7d912de9fc639222a38ede7876b2344565f8ad8d9527b242b0d793e24',
    'eng.traineddata': '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
    'chi_tra.traineddata': '529c5b5797d64b126065cd55f2bb4c7fd7b15790798091b1ff259941a829330b',
    'chi_sim.traineddata': 'a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730',
    'LICENSE': 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
}


def b64(data):
    return base64.b64encode(data).decode('ascii')


def file_bytes(folder, name):
    p = folder / name
    if not p.is_file() or p.resolve() != p or p.stat().st_size > 40000000:
        raise ValueError('Missing or invalid local reader input.')
    data = p.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGESTS[name]:
        raise ValueError('The local reader input does not match the reviewed version.')
    return data


def members(data, names):
    import io
    selected = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for item in archive:
            name = item.name.removeprefix('package/')
            if item.isfile() and any(re.fullmatch(pattern, name) for pattern in names):
                selected[name] = archive.extractfile(item).read()
    return selected


def build(folder, target):
    pdf = members(file_bytes(folder,'pdf.tgz'), [r'LICENSE',r'cmaps/[\w.-]+',r'standard_fonts/[\w.-]+'])
    ocr = members(file_bytes(folder,'ocr.tgz'), [r'LICENSE',r'tesseract-core-lstm\.(?:wasm|js)'])
    assets = {k.split('/')[-1]:b64(v) for k,v in pdf.items() if 'LICENSE' not in k}
    data = {n:b64(file_bytes(folder,n+'.traineddata')) for n in ('eng','chi_tra','chi_sim')}
    sources = [file_bytes(folder,k).decode('utf8') for k in ('pdf.worker.js','pdf.js')]
    sources += ['const readerAssets='+json.dumps(assets)+';',
                'const readerLanguages='+json.dumps(data)+';',
                'const readerCore='+json.dumps(ocr['tesseract-core-lstm.js'].decode('utf8'))+';',
                'const readerBinary='+json.dumps(b64(ocr['tesseract-core-lstm.wasm']))+';',
                Path(__file__).with_name('reader.js').read_text(encoding='utf8')]
    code = '\n;\n'.join(sources).replace('\r\n','\n')
    if re.search(r'</script',code,re.I):
        raise ValueError('Invalid script boundary.')
    digest = b64(hashlib.sha256(code.encode()).digest())
    policy = ("default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; "
              "img-src data: blob:; worker-src blob:; script-src 'sha256-"+digest+"' 'wasm-unsafe-eval'")
    page = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta http-equiv="Content-Security-Policy" content="'+policy+'">'
            '<meta name="referrer" content="no-referrer"><title>Offline document reader</title>'
            '</head><body><script>'+code+'</script></body></html>')
    notices = ['Mozilla PDF.js (pdfjs-dist 6.5.438). Local IIFE build with PDF worker, character maps and standard fonts.',
               'Tesseract.js-core 6.1.2, LSTM build. Tesseract tessdata_fast 87416418657359cb625c412a48b6e1d6d41c29bd.',
               'English, Traditional Chinese and Simplified Chinese. Original runtimes embedded for offline processing.']
    notices += [name+'\n'+body.decode('utf8') for name,body in pdf.items() if 'LICENSE' in name]
    notices += ['Tesseract.js-core\n'+ocr['LICENSE'].decode('utf8'),
                'tessdata_fast\n'+file_bytes(folder,'LICENSE').decode('utf8')]
    target.mkdir(exist_ok=False)
    (target/'frame.html').write_bytes(page.encode())
    (target/'NOTICES.txt').write_bytes('\n\n'.join(notices).encode())
    print('Offline reader built with',len(assets),'local PDF assets and',len(data),'languages.')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inputs',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    build(args.inputs.resolve(),args.output.resolve())
