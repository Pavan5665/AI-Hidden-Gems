import os, sys, secrets, sqlite3, math, json
from pathlib import Path
import pytest
os.environ.setdefault('JWT_SECRET_KEY', secrets.token_hex(32))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app, auth, admin
from fastapi.testclient import TestClient

@pytest.fixture
def client(tmp_path,monkeypatch):
    monkeypatch.setattr(auth,'DATABASE',tmp_path/'users.db')
    monkeypatch.setattr(app,'COMMUNITY_DB_PATH',str(tmp_path/'community.db'))
    monkeypatch.setattr(admin,'DATABASE',tmp_path/'community.db')
    auth.create_tables();app.initialize_community_database()
    with TestClient(app.app) as c: yield c

def account(c,email='person@example.com'):
    r=c.post('/auth/register',json={'name':'Test User','email':email,'password':'example-pass-123'})
    assert r.status_code==200,r.text
    r=c.post('/auth/login',data={'username':email,'password':'example-pass-123'})
    assert r.status_code==200,r.text
    return {'Authorization':'Bearer '+r.json()['access_token']}

def discovery_get(client, url, **kwargs):
    if url.split("?")[0] in ("/destinations", "/destinations/search", "/recommend"):
        if not hasattr(client, "discovery_headers"):
            client.discovery_headers = account(client, "discovery-reader@example.com")
        kwargs.setdefault("headers", client.discovery_headers)
    return client.get(url, **kwargs)

def community_post(client, **kwargs):
    if not hasattr(client, "submission_headers"):
        client.submission_headers = account(client, "submission-reader@example.com")
    kwargs["headers"] = {**client.submission_headers, **kwargs.get("headers", {})}
    return client.post("/community/places", **kwargs)

def contribution(name='Audit Place'):
    return dict(destination=name,state='Tamil Nadu',district='Dharmapuri',place_type='Nature',category='Nature',primary_activity='Photography',best_season='Oct-Feb',description='An audit submission',estimated_budget=2200,latitude=12.11842,longitude=77.77586)

def test_health_and_catalog(client):
    assert discovery_get(client, '/').status_code==200
    r=discovery_get(client, '/destinations?limit=5000');assert r.status_code==200
    rows=r.json()['results'];assert len(rows)==2500
    assert len({(app.normalize_destination_name(x['Destination']),x['State'],x['District']) for x in rows})==2500
    for x in rows:
        assert x['2-Day Budget']>0

def test_recommendations_filters(client):
    for params in [dict(budget=10000,duration=2),dict(budget=10000,duration=3,activity='Photography'),dict(budget=20000,duration=4,destination_type='Beach',season='December')]:
        r=discovery_get(client, '/recommend',params=params);assert r.status_code==200,r.text
        rows=r.json()['results'];assert all(x['Estimated Budget']<=params['budget'] for x in rows)
        scores=[x['AI Score'] for x in rows];assert scores==sorted(scores,reverse=True)
        assert len({(app.normalize_destination_name(x['Destination']),x['State'],x['District']) for x in rows})==len(rows)
    assert discovery_get(client, '/recommend?budget=1').json()['results']==[]

@pytest.mark.parametrize('query',['budget=-1','budget=0','budget=nan','budget=inf','budget=1000&duration=0','budget=1000&duration=1.5','budget=1000&limit=101','budget=1000&crowd_preference=invalid'])
def test_invalid_recommend(client,query):
    assert discovery_get(client, '/recommend?'+query).status_code in (400,422)

def test_auth_preferences(client):
    h=account(client)
    assert discovery_get(client, '/auth/me',headers=h).status_code==200
    assert client.post('/auth/login',data={'username':'person@example.com','password':'wrong'}).status_code==401
    assert discovery_get(client, '/auth/me').status_code==401
    assert discovery_get(client, '/auth/me',headers={'Authorization':'Bearer fake'}).status_code==401
    assert discovery_get(client, '/auth/preferences/me',headers=h).json()['preferences'] is None
    data=dict(budget=10000,duration=3,interests='Nature,Photography',distance=0,crowd_preference='low')
    assert client.put('/auth/preferences/me',headers=h,json=data).status_code==200
    assert discovery_get(client, '/auth/preferences/me',headers=h).json()['preferences']['budget']==10000
    assert discovery_get(client, '/recommend/personalized',headers=h).status_code==200
    assert client.put('/auth/preferences/me',headers=h,json={**data,'budget':0}).status_code==422

@pytest.mark.parametrize('email',['invalid','', 'a@'])
def test_invalid_email(client,email):
    assert client.post('/auth/register',json={'name':'Tester','email':email,'password':'examplepass'}).status_code==422

def test_email_identity(client):
    account(client,'person@example.com')
    r=client.post('/auth/register',json={'name':'Test User','email':' Person@Example.com ','password':'example-pass-123'})
    assert r.status_code in (400,409)
    assert client.post('/auth/login',data={'username':'PERSON@EXAMPLE.COM','password':'example-pass-123'}).status_code==200

def test_moderation_flow(client):
    h=account(client)
    assert discovery_get(client, '/admin/community/pending').status_code==401
    assert discovery_get(client, '/admin/community/pending',headers=h).status_code==403
    assert client.get('/auth/me',headers=h).json()['role']=='user'
    with auth.get_db() as c:c.execute("UPDATE users SET role='admin'")
    assert client.get('/auth/me',headers=h).json()['role']=='admin'
    r=community_post(client, json=contribution());assert r.status_code==200,r.text
    pid=r.json()['id']
    assert client.get('/activity/me',headers=client.submission_headers).json()['approved_contribution_count']==0
    assert discovery_get(client, '/community/places').json()['count']==0
    assert discovery_get(client, '/community/places/search?query=Audit').json()['count']==0
    assert discovery_get(client, '/admin/community/pending',headers=h).json()['count']==1
    duplicate=community_post(client, json=contribution()).json();assert not duplicate['success']
    assert client.patch(f'/admin/community/{pid}/approve',headers=h).status_code==200
    assert client.patch(f'/admin/community/{pid}/approve',headers=h).status_code==409
    assert client.get('/activity/me',headers=client.submission_headers).json()['approved_contribution_count']==1
    assert client.get('/activity/me',headers=h).json()['approved_contribution_count']==0
    place=discovery_get(client, '/community/places').json()['results'][0]
    assert place['latitude']==12.11842 and place['longitude']==77.77586 and place['location_status']=='VERIFIED'
    pid2=community_post(client, json=contribution('Rejected Audit')).json()['id']
    assert client.patch(f'/admin/community/{pid2}/reject',headers=h,json={'reason':'x'}).status_code==422
    assert client.patch(f'/admin/community/{pid2}/reject',headers=h,json={'reason':'Test rejection'}).status_code==200
    assert discovery_get(client, '/community/places/search?query=Rejected').json()['count']==0
    with sqlite3.connect(app.COMMUNITY_DB_PATH) as c:
        r=c.execute('SELECT reviewed_by,reviewed_at,rejection_reason FROM contributed_places WHERE id=?',(pid2,)).fetchone();assert all(r)

@pytest.mark.parametrize('field,value',[('latitude',91),('longitude',181),('latitude',None),('estimated_budget',-1),('estimated_budget',float('inf'))])
def test_invalid_contribution(client,field,value):
    data=contribution();data[field]=value
    if isinstance(value,float) and math.isinf(value):
        r=community_post(client, content=json.dumps(data),headers={'Content-Type':'application/json'})
    else:r=community_post(client, json=data)
    assert r.status_code==422,r.text

def test_photo_manifest():
    root=Path(__file__).resolve().parents[2]/'frontend/public'
    mapping=json.loads((root/'destinations/catalog-photos.json').read_text())
    for row in app.df.to_dict('records'):
        assert row['Image Source URL'].startswith('https://commons.wikimedia.org/wiki/File:')
        assert row['Image License'] and (row['Image Author'] or row['Image License'].lower() in ['public domain','cc0'])
        if row['ID'] in mapping:
            from PIL import Image
            with Image.open(root/mapping[row['ID']].lstrip('/')) as im:im.verify()


def test_budget_one_day():
    assert app.calculate_budget({'2-Day Budget':2000,'3-Day Budget':3300,'4-Day Budget':4800},1)==1000

def test_validation_context_and_whitespace(client):
    h=account(client)
    data=dict(budget=10000,duration=2,interests='  ',distance=0,crowd_preference='low')
    assert client.put('/auth/preferences/me',headers=h,json=data).status_code==422
    assert community_post(client, json={**contribution(),'destination':' '}).status_code==422
    assert client.post('/auth/register',json={'name':'  ','email':'a@example.com','password':'password123'}).status_code==422

def test_source_linked_photo_api(client,monkeypatch):
    monkeypatch.setattr(app,'find_wikimedia_image',lambda *args: (_ for _ in ()).throw(AssertionError('Catalog photos must not use a name search')))
    for row in app.remove_duplicate_destinations(app.df).to_dict('records'):
        r=discovery_get(client, '/destination-image',params={'destination':row['Destination'],'state':row['State'],'district':row['District']})
        assert r.status_code==200,r.text
        url=r.json()['image_url'];assert url.startswith(('/photos/','/catalog-photo/'))

def test_source_location_reference(client):
    source=app.df.iloc[0]
    r=discovery_get(client, '/destinations/search',params={'destination':source.Destination})
    assert r.status_code==200,r.text
    rows=[p for p in r.json()['results'] if p['ID']==source.ID]
    assert rows and rows[0]['latitude']==source.Latitude and rows[0]['longitude']==source.Longitude
    assert rows[0]['location_status']=='SOURCE_REFERENCE'


def test_old_submission_without_pin_cannot_be_approved(client):
    h=account(client)
    with auth.get_db() as c:c.execute("UPDATE users SET role='admin'")
    pid=community_post(client, json=contribution()).json()['id']
    with sqlite3.connect(app.COMMUNITY_DB_PATH) as c:c.execute('UPDATE contributed_places SET latitude=NULL WHERE id=?',(pid,))
    assert client.patch(f'/admin/community/{pid}/approve',headers=h).status_code==422

def test_migration_is_repeatable_and_retains_records(client):
    pid=community_post(client, json=contribution()).json()['id']
    app.initialize_community_database();app.initialize_community_database()
    with sqlite3.connect(app.COMMUNITY_DB_PATH) as c: assert c.execute('SELECT count(*) FROM contributed_places WHERE id=?',(pid,)).fetchone()[0]==1

def test_sql_like_input_is_data(client):
    r=discovery_get(client, '/community/places/search',params={'query':"' OR 1=1 --"})
    assert r.status_code==200 and r.json()['count']==0

def test_unicode_password_and_expired_token(client):
    from datetime import timedelta
    assert client.post('/auth/register',json={'name':'Tester','email':'test@example.com','password':'é'*50}).status_code==400
    h=account(client)
    with auth.get_db() as c: uid=c.execute('SELECT id FROM users').fetchone()[0]
    expired=auth.create_access_token({'sub':str(uid)},expires_delta=timedelta(seconds=-10))
    assert discovery_get(client, '/auth/me',headers={'Authorization':'Bearer '+expired}).status_code==401

def test_concurrent_duplicate_submission(client):
    client.submission_headers = account(client, "submission-reader@example.com")
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses=list(pool.map(lambda _: community_post(client, json=contribution()),range(2)))
    assert sum(r.json()['success'] for r in responses)==1
    with sqlite3.connect(app.COMMUNITY_DB_PATH) as c: assert c.execute('SELECT count(*) FROM contributed_places').fetchone()[0]==1

@pytest.mark.parametrize('budget',[1000,4000,8000,16000])
@pytest.mark.parametrize('duration',[1,2,3,5])
@pytest.mark.parametrize('kind',['Beach','Hill Station'])
def test_trip_profile_invariants(client,budget,duration,kind):
    r=discovery_get(client, '/recommend',params={'budget':budget,'duration':duration,'destination_type':kind,'limit':100})
    assert r.status_code==200,r.text
    rows=r.json()['results']
    assert all(x['Estimated Budget']<=budget and x['Type']==kind for x in rows)
    assert [x['AI Score'] for x in rows]==sorted((x['AI Score'] for x in rows),reverse=True)
    assert len({(app.normalize_destination_name(x['Destination']),x['State'],x['District']) for x in rows})==len(rows)

@pytest.mark.parametrize('path,params',[
    ('/destinations/search',{'destination':'['}),
    ('/destinations/search',{'district':'*'}),
    ('/recommend',{'budget':10000,'activity':'['}),
    ('/recommend',{'budget':10000,'destination_type':'('}),
])
def test_search_treats_punctuation_literally(client,path,params):
    r=discovery_get(client, path,params=params)
    assert r.status_code==200,r.text
    assert r.json()['results']==[]

def test_score_formula():
    assert app.calculate_ai_score(90,85,80,75,100)==85.25

def test_registration_cannot_grant_admin_role(client):
    r=client.post('/auth/register',json={'name':'Tester','email':'tester@example.com','password':'password-123','role':'admin'})
    assert r.status_code==200
    with auth.get_db() as c: assert c.execute('SELECT role FROM users').fetchone()[0]=='user'


def test_metadata_and_unknown_values(client):
    r=discovery_get(client, '/catalog/metadata');assert r.status_code==200
    assert r.json()['count']==2500 and r.json()['states_and_uts']==35
    rows=discovery_get(client, '/destinations?limit=5000').json()['results']
    assert all(r['Crowd Level'] is None and r['Best Season']=='Not sourced' for r in rows)
    assert all(r['Budget Status'].startswith('Planning estimate') and r['Source URL'] and r['Image License'] for r in rows)
    assert all(r['location_status']=='SOURCE_REFERENCE' for r in rows)

def test_unknown_crowd_is_neutral():
    assert all(app.calculate_crowd_score(float('nan'),p)==50 for p in ['low','medium','high'])

def test_catalog_photo_rejects_unknown_identity(client):
    assert discovery_get(client, '/catalog-photo/not-a-qid').status_code==404
    assert discovery_get(client, '/catalog-photo/Q9999999999999').status_code==404

def test_photo_cache_download_decode_and_reuse(client,monkeypatch,tmp_path):
    from PIL import Image
    import io
    monkeypatch.setattr(app,'PHOTO_DIR',tmp_path)
    raw=io.BytesIO();Image.new('RGB',(500,300),'green').save(raw,'JPEG')
    class Response:
        def __enter__(self):return self
        def __exit__(self,*args):return False
        def raise_for_status(self):pass
        def iter_content(self,size):yield raw.getvalue()
    calls=[]
    monkeypatch.setattr(app.requests,'get',lambda *a,**kw: calls.append(a[0]) or Response())
    qid=app.df.iloc[0].ID
    for _ in range(2):
        r=discovery_get(client, '/catalog-photo/'+qid);assert r.status_code==200 and r.headers['content-type']=='image/jpeg'
    assert len(calls)==1
    assert (tmp_path/'real'/f'{qid}.jpg').exists()

def test_photo_failure_is_retryable(client,monkeypatch,tmp_path):
    monkeypatch.setattr(app,'PHOTO_DIR',tmp_path)
    def fail(*a,**kw):raise app.requests.Timeout('test timeout')
    monkeypatch.setattr(app.requests,'get',fail)
    qid=app.df.iloc[0].ID
    assert discovery_get(client, '/catalog-photo/'+qid).status_code==502
    assert not list(tmp_path.rglob('*.jpg'))


@pytest.mark.parametrize('activity',['Nature','Beach','Adventure','Trekking','Relaxation','Photography'])
def test_supported_activity_choices_have_matching_catalog_results(client,activity):
    r=discovery_get(client, '/recommend',params={'budget':12000,'duration':2,'activity':activity,'interest':activity})
    assert r.status_code==200,r.text
    rows=r.json()['results'];assert rows,activity
    assert all(activity.casefold() in x['Primary Activity'].casefold() or activity.casefold()==x['Type'].casefold() for x in rows)

@pytest.mark.parametrize("path", ["/destinations", "/destinations/search", "/recommend?budget=12000"])
def test_discovery_requires_login(client, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer invalid"}).status_code == 401
    headers = account(client, "authorized-reader@example.com")
    assert client.get(path, headers=headers).status_code == 200

def test_activity_privacy_and_idempotency(client):
    from uuid import uuid4
    alice = account(client, "alice@example.com")
    bob = account(client, "bob@example.com")
    payload = {"event_id": str(uuid4()), "action": "view", "destination": "Test destination"}
    assert client.post("/activity", json=payload).status_code == 401
    assert client.post("/activity", headers=alice, json=payload).status_code == 200
    assert client.post("/activity", headers=alice, json=payload).status_code == 200
    assert client.get("/activity/me", headers=alice).json()["total"] == 1
    assert client.get("/activity/me", headers=bob).json()["total"] == 0
    assert client.get("/admin/activity", headers=bob).status_code == 403
    assert client.get("/admin/notifications", headers=bob).status_code == 403
    auth.create_tables()
    assert client.get("/activity/me", headers=alice).json()["total"] == 1

def test_submission_notifications_and_ownership(client):
    user = account(client, "contributor@example.com")
    owner = account(client, "owner@example.com")
    with auth.get_db() as connection:
        connection.execute("UPDATE users SET role='admin' WHERE email='owner@example.com'")
    assert client.post("/community/places", json=contribution()).status_code == 401
    result = client.post("/community/places", headers=user, json=contribution()).json()
    notification = client.get("/admin/notifications", headers=owner).json()
    assert notification["unread"] == 1
    assert notification["results"][0]["id"] == result["id"]
    assert client.get("/activity/me", headers=user).json()["submissions"][0]["id"] == result["id"]
    assert client.get("/activity/me", headers=owner).json()["submissions"] == []
    assert client.post("/admin/notifications/read", headers=owner, json={"through_id":result["id"]}).status_code == 200
    assert client.get("/admin/notifications", headers=owner).json()["unread"] == 0
    second = client.post("/community/places", headers=user, json=contribution("Second place")).json()
    client.post("/admin/notifications/read", headers=owner, json={"through_id":result["id"]})
    assert client.get("/admin/notifications", headers=owner).json()["unread"] == 1
    assert second["id"] > result["id"]


def test_city_distance_budget_and_saved_trip(client):
    headers = account(client, "trip-planner@example.com")
    cities = client.get("/trip/cities", headers=headers).json()["results"]
    city = next(city for city in cities if city["name"] in ("Bengaluru", "Bangalore"))
    params = {"budget": 20000, "duration": 2, "origin_city": city["id"],
              "max_distance": 300, "travel_rate": 3, "limit": 10}
    response = client.get("/recommend", params=params, headers=headers)
    assert response.status_code == 200, response.text
    rows = response.json()["results"]
    assert rows
    for row in rows:
        assert 0 <= row["Distance km"] <= 300
        assert row["Origin City"] == city["name"]
        costs = row["Budget Breakdown"]
        assert costs["total"] == sum(value for key, value in costs.items() if key != "total")
        assert costs["total"] == row["Estimated Budget"] <= 20000
        assert costs["round_trip_travel"] == round(row["Distance km"] * 1.3 * 2 * 3)
        assert row["Match Reasons"]
    preferences = {"budget": 20000, "duration": 2, "interests": "Nature",
                   "distance": 300, "crowd_preference": "low",
                   "origin_city": city["id"], "travel_rate": 4}
    assert client.put("/auth/preferences/me", headers=headers, json=preferences).status_code == 200
    auth.create_tables()
    saved = client.get("/auth/preferences/me", headers=headers).json()["preferences"]
    assert saved["origin_city"] == city["id"] and saved["travel_rate"] == 4
    personalized = client.get("/recommend/personalized", headers=headers).json()
    assert personalized["results"]
    assert all(row["Distance km"] <= 300 and row["Estimated Budget"] <= 20000 for row in personalized["results"])
    preferences["budget"] = 1
    assert client.put("/auth/preferences/me", headers=headers, json=preferences).status_code == 200
    assert client.get("/recommend/personalized", headers=headers).json()["results"] == []


@pytest.mark.parametrize("extra", [
    {"max_distance": 100}, {"origin_city": "invalid"}, {"max_distance": -1},
    {"travel_rate": -1}, {"travel_rate": "nan"}, {"max_distance": "inf"},
])
def test_invalid_trip_parameters(client, extra):
    headers = account(client)
    assert client.get("/recommend", headers=headers, params={"budget": 20000, **extra}).status_code == 422


def test_legacy_preferences_and_one_day_costs(client):
    from trip_planning import cost_breakdown, distance_km
    assert distance_km(0, 0, 0, 0) == 0
    assert 111 < distance_km(0, 0, 0, 1) < 112
    row = app.df.iloc[0]
    costs = cost_breakdown(row, 1)
    assert costs["accommodation"] == 0
    assert app.calculate_budget(row, 1) == costs["total"]
    headers = account(client)
    preferences = dict(budget=10000, duration=2, interests="Nature", distance=0, crowd_preference="low")
    assert client.put("/auth/preferences/me", headers=headers, json=preferences).status_code == 200
    with auth.get_db() as connection:
        connection.execute("UPDATE preferences SET distance=300")
    result = client.get("/recommend/personalized", headers=headers).json()
    assert result["results"]
    assert "Choose a starting city" in result["distance_note"]
