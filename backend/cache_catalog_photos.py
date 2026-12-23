"""Download source-linked photographs once. Safe to stop and resume; never changes catalog facts."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
from app import df, catalog_photo, PHOTO_DIR
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--workers',type=int,choices=range(1,5),default=2)
parser.add_argument('--limit',type=int,default=0,help='0 means the full catalog')
args=parser.parse_args()
ids=df.ID.tolist()[:args.limit or None]
failed=[]
def cache(qid):
    try:catalog_photo(qid);return True
    except Exception:return False
with ThreadPoolExecutor(max_workers=args.workers) as pool:
    jobs={pool.submit(cache,qid):qid for qid in ids}
    for i,job in enumerate(as_completed(jobs),1):
        qid=jobs[job];ok=job.result()
        if not ok:failed.append(qid)
        print(f'{i}/{len(ids)} {qid}: '+('cached' if ok else 'retry later'),flush=True)
result={'requested':len(ids),'cached':sum((PHOTO_DIR/'real'/f'{qid}.jpg').is_file() for qid in ids),'retry_ids':failed}
Path(__file__).with_name('photo-cache-report.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
