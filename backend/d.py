import os
import duckdb
from dotenv import load_dotenv
load_dotenv()
conn = duckdb.connect(f"md:{os.getenv('db')}?motherduck_token={os.getenv('motherduck_token')}", read_only=True)
row = conn.execute(
    "SELECT session_id, user_uuid, created_at, expires_at FROM user_sessions WHERE session_id = ?",
    ("<paste the fresh session_id here>",)
).fetchone()
print(row)