"""Download real catalog photographs once. Resume safely and report missing matches."""
import csv, hashlib, io, json, re, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'frontend/public/destinations/catalog'
DATA = ROOT / 'backend/HIDDEN GEM DATASET (1).csv'
ALIASES = {'Coorg':'Kodagu','Chitrakote':'Chitrakote Falls','Dzuko Valley':'Dzüko Valley','Hogenakkal':'Hogenakkal Falls','Kalesar':'Kalesar National Park','Dudhwa':'Dudhwa National Park','Harike':'Harike Wetland','Havelock Island':'Swaraj Dweep','Laknavaram':'Laknavaram Lake','Mandu':'Mandu, Madhya Pradesh','Rock Garden':'Rock Garden of Chandigarh','Paradise Beach':'Paradise Beach (Puducherry)','Valmiki Nagar':'Valmikinagar','Agatti':'Agatti Island','Daman':'Daman, India','Auli':'Auli, India','Ananthagiri Hills':'Ananthagiri Hills, Vikarabad','Chitrakoot':'Chitrakoot, Madhya Pradesh','Zuluk':'Zuluk'}
SUFFIX = r' (Adventure Route|Discovery Zone|Explorer Route|Nature Circuit|Scenic Route|Travel Point|Weekend Escape|Circuit|Trail)$'

def clean(name):
    return re.sub(SUFFIX, '', name, flags=re.I).strip()

def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent':'HiddenGemCatalogPhotoDownloader/1.0 (educational project)'}), timeout=20) as response:
                return response.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)

def api(host, **params):
    return json.loads(fetch('https://' + host + '/w/api.php?' + urlencode({'format':'json',**params})))

def download(name):
    key = name.casefold()
    filename = hashlib.sha256(key.encode()).hexdigest()[:20] + '.jpg'
    target = OUT / filename
    metadata = OUT / (filename + '.json')
    if target.exists() and metadata.exists():
        return key, json.loads(metadata.read_text(encoding='utf-8'))
    title = ALIASES.get(name,name)
    pages = api('en.wikipedia.org', action='query', titles=title, redirects=1, prop='pageimages', piprop='name|thumbnail', pithumbsize=1280).get('query',{}).get('pages',{})
    page = next(iter(pages.values()),{})
    image_name = page.get('pageimage')
    if image_name and re.search(r'flag|logo|map|coat.of.arms|seal|emblem', image_name, re.I):
        image_name = None
    if not image_name:
        return key, {'status':'NEEDS_REVIEW','destination':name,'reason':'No photograph on matched Wikipedia page'}
    pages = api('commons.wikimedia.org', action='query', titles='File:'+image_name, prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=1280).get('query',{}).get('pages',{})
    info = next(iter(pages.values()),{}).get('imageinfo',[{}])[0]
    url = info.get('thumburl') or info.get('url')
    if not url:
        return key, {'status':'NEEDS_REVIEW','destination':name,'reason':'No downloadable Commons photograph'}
    raw = fetch(url)
    from PIL import Image
    image = Image.open(io.BytesIO(raw))
    if image.width < 500 or image.height < 250:
        return key, {'status':'NEEDS_REVIEW','destination':name,'reason':'Image too small'}
    temp = target.with_suffix('.tmp')
    image.convert('RGB').save(temp, format='JPEG', quality=88)
    temp.replace(target)
    ext = info.get('extmetadata',{})
    record = {'status':'DOWNLOADED','destination':name,'image':'/destinations/catalog/'+filename,'source':info.get('descriptionurl',''),'artist':ext.get('Artist',{}).get('value',''),'license':ext.get('LicenseShortName',{}).get('value',''),'license_url':ext.get('LicenseUrl',{}).get('value','')}
    metadata.write_text(json.dumps(record,ensure_ascii=False),encoding='utf-8')
    return key,record

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    with DATA.open(encoding='utf-8-sig') as file:
        rows = list(csv.DictReader(file))
    names = sorted({clean(row['Destination']) for row in rows})
    records = {}
    with ThreadPoolExecutor(max_workers=4) as executor:
        jobs = {executor.submit(download,name):name for name in names}
        for job in as_completed(jobs):
            name = jobs[job]
            try:
                key,record = job.result()
            except Exception as error:
                key,record = name.casefold(),{'status':'FAILED','destination':name,'reason':str(error)}
            records[key]=record
            print(record['status'],name,flush=True)
    manifest = {key:r['image'] for key,r in records.items() if r['status']=='DOWNLOADED'}
    path = OUT.parent / 'catalog-photos.json'
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
    temp.replace(path)
    (OUT / 'photo-audit.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Downloaded',len(manifest),'of',len(names),'base destinations for',len(rows),'catalog rows.',flush=True)

if __name__ == '__main__':
    main()
