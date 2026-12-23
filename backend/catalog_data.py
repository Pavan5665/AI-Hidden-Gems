"""Source-backed catalog adapter. Estimates and proxies are explicitly identified."""
from pathlib import Path
import pandas as pd
from trip_planning import cost_breakdown

ROOT=Path(__file__).resolve().parent
CATALOG_PATH=ROOT/'data/real-destinations/India_2500_Real_Destinations.csv'
TYPE_GROUPS={
 'Museum':('Heritage','Culture'), 'Fort':('Heritage','Culture'), 'Palace':('Heritage','Culture'),
 'Temple':('Heritage','Culture'), 'Monastery':('Heritage','Culture'), 'Archaeological Site':('Heritage','Culture'),
 'Hill Station':('Hill Station','Trekking'), 'Beach':('Beach','Relaxation'),
 'Lake':('Nature','Relaxation'), 'Waterfall':('Nature','Photography'), 'Cave':('Adventure','Adventure'),
 'National Park':('Nature','Wildlife Safari'), 'Wildlife Sanctuary':('Nature','Wildlife Safari'),
 'Botanical Garden':('Nature','Photography'), 'Zoo':('Nature','Wildlife Safari'),
}

def load_catalog(path=CATALOG_PATH):
    frame=pd.read_csv(path,encoding='utf-8-sig',keep_default_na=False)
    required={'ID','Destination','State','District','Type','Latitude','Longitude','Source URL','Image URL','Image Source URL','Image License','Image Author','Wikidata Sitelinks'}
    if required-set(frame):raise RuntimeError('Real destination catalog is missing required columns: '+', '.join(sorted(required-set(frame))))
    if frame.empty or frame.ID.duplicated().any():raise RuntimeError('Real catalog must have distinct, nonempty source IDs')
    if not frame.ID.str.match(r'^Q\d+$').all():raise RuntimeError('Catalog IDs must be Wikidata identities')
    frame['Latitude']=pd.to_numeric(frame.Latitude,errors='raise');frame['Longitude']=pd.to_numeric(frame.Longitude,errors='raise')
    if not (frame.Latitude.between(-90,90)&frame.Longitude.between(-180,180)).all():raise RuntimeError('Invalid reference coordinates')
    frame['Source Type']=frame.Type
    frame['Type']=frame['Source Type'].map(lambda x:TYPE_GROUPS.get(x,('Nature','Photography'))[0])
    frame['Primary Activity']=frame['Source Type'].map(lambda x:TYPE_GROUPS.get(x,('Nature','Photography'))[1])
    frame['Activity Status']='Suggested from attraction type; not a verified activity service'
    frame['latitude']=frame.Latitude;frame['longitude']=frame.Longitude
    frame['location_status']='SOURCE_REFERENCE'
    frame['location_address']=frame.apply(lambda x:', '.join(dict.fromkeys(str(v) for v in [x.Destination,x.District,x['Administrative Area'],x.State,'India'] if str(v).strip())),axis=1)
    frame['Budget Status']='Planning estimate from documented assumptions; not a sourced price'
    # Editable allowances by attraction setting, not observed local prices.
    frame['Stay Per Night']=frame['Type'].map({'Hill Station':1200,'Beach':1100,'Adventure':1000}).fillna(900)
    frame['Food Per Day']=500
    frame['Local Transport Per Day']=frame['Type'].map({'Hill Station':600,'Nature':500,'Adventure':600}).fillna(400)
    frame['Budget Basis']=frame.apply(lambda row:
        f"Planning allowances per traveller: ₹{row['Stay Per Night']:g}/night × (days − 1), ₹500/day food, "
        f"₹{row['Local Transport Per Day']:g}/day local transport, plus 15% contingency; attraction fees excluded. "
        "Allowances vary by attraction setting and are not verified prices", axis=1)
    for days in [2,3,4]:
        frame[f'{days}-Day Budget']=frame.apply(lambda row:cost_breakdown(row,days)['total'],axis=1)
    frame['Best Season']='Not sourced'
    frame['Season Status']='Not sourced; selected month is not checked for suitability'
    frame['Crowd Level']=float('nan')
    frame['Crowd Status']='Not measured; crowd preference does not establish live crowd conditions'
    visibility=pd.to_numeric(frame['Wikidata Sitelinks'],errors='coerce').fillna(0).rank(method='average',pct=True)*100
    frame['Popularity Score']=visibility.round(2)
    frame['Hidden Gem Score']=(100-visibility).round(2)
    frame['Score Status']='Online-visibility proxy from Wikimedia sitelinks; not visitor counts or measured hidden-gem quality'
    frame['Recommendation Score']=100.0
    frame['Category']=visibility.map(lambda x:'Lower visibility' if x<=40 else 'Higher visibility' if x>=75 else 'Moderate visibility')
    frame['Description']=frame.apply(lambda x:f"{x.Destination} is a {x['Source Type'].lower()} listed in {x.State}. Its linked Wikidata record supplies the reference location and photograph identity. Confirm site access, entrance location, fees and seasonal conditions before travel.",axis=1)
    return frame
