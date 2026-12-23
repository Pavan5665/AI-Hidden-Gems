"""Grant admin access to an existing local account; never creates default credentials."""
import argparse
from auth import get_db
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('email',help='Email of an account you registered in this installation')
a=parser.parse_args()
with get_db() as c:
    row=c.execute('SELECT id FROM users WHERE LOWER(TRIM(email))=?',(a.email.strip().lower(),)).fetchone()
    if row is None:parser.error('Account not found. Register through the website first.')
    c.execute("UPDATE users SET role='admin' WHERE id=?",(row['id'],))
print('Administrator access enabled for the selected account. Sign in and open /admin.')
