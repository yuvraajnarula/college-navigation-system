import argparse
import os
import sys
 
import duckdb
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import BulkWriteError
 
load_dotenv()
 
 
def get_duckdb_conn():
    db_name = os.getenv("db")
    token = os.getenv("motherduck_token")
    if not db_name or not token:
        raise RuntimeError(
            "Both 'db' and 'motherduck_token' environment variables must be set."
        )
    db_path = f"md:{db_name}?motherduck_token={token}"
    return duckdb.connect(db_path, read_only=True)
 
 
def get_mongo_db():
    mongo_uri = os.getenv("DB_URI")
    if not mongo_uri:
        raise RuntimeError("The 'DB_URI' environment variable must be set.")
    db_name = os.getenv("mongodb_db", "campus_navigation")
    client = MongoClient(mongo_uri)
    return client[db_name]
 
 
def table_exists(conn, table_name: str) -> bool:
    result = conn.execute(
        "SELECT count(*) FROM information_schema.tables WHERE table_name = ?",
        (table_name,),
    ).fetchone()
    return result[0] > 0
 
 
def fetch_all_as_dicts(conn, table_name: str):
    cols = [
        row[0]
        for row in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_name = ? ORDER BY ordinal_position",
            (table_name,),
        ).fetchall()
    ]
    rows = conn.execute(f"SELECT * FROM {table_name}").fetchall()
    return [dict(zip(cols, row)) for row in rows], cols
 
 
def migrate_table(conn, mongo_db, table_name: str, mongo_collection: str,
                   dry_run: bool = False):
    if not table_exists(conn, table_name):
        print(f"  [skip] '{table_name}' does not exist in DuckDB — skipping.")
        return 0
 
    docs, cols = fetch_all_as_dicts(conn, table_name)
    print(f"  '{table_name}': {len(docs)} rows, columns: {cols}")
 
    if dry_run or not docs:
        return len(docs)
 
    collection = mongo_db[mongo_collection]
    try:
        collection.insert_many(docs, ordered=False)
    except BulkWriteError as e:
        # Likely duplicate keys if you re-run this script — report and continue.
        write_errors = e.details.get("writeErrors", [])
        dup_count = sum(1 for err in write_errors if err.get("code") == 11000)
        other_errors = [err for err in write_errors if err.get("code") != 11000]
        print(f"    -> {dup_count} duplicate(s) skipped.")
        if other_errors:
            print(f"    -> {len(other_errors)} OTHER write errors, first one:")
            print(f"       {other_errors[0]}")
 
    return len(docs)
 
 
TABLES = [
    # (duckdb_table_name, mongo_collection_name)
    ("users", "users"),
    ("activity_logs", "activity_logs"),
    ("navigation_logs", "navigation_logs"),
    ("scan_logs", "scan_logs"),
    ("qr_codes", "qr_codes"),
    ("events", "events"),
    ("user_sessions", "user_sessions"),
]
 
 
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true",
                         help="Count rows per table, write nothing to Mongo.")
    parser.add_argument("--table", default=None,
                         help="Migrate only this DuckDB table (name as in DuckDB).")
    args = parser.parse_args()
 
    print("Connecting to MotherDuck (read-only)...")
    conn = get_duckdb_conn()
 
    mongo_db = None
    if not args.dry_run:
        print("Connecting to MongoDB...")
        mongo_db = get_mongo_db()
    else:
        print("DRY RUN — no data will be written to MongoDB.")
 
    targets = TABLES
    if args.table:
        targets = [t for t in TABLES if t[0] == args.table]
        if not targets:
            print(f"Unknown table '{args.table}'. Known tables: "
                  f"{[t[0] for t in TABLES]}")
            sys.exit(1)
 
    print("\nMigrating:")
    total = 0
    for duckdb_table, mongo_collection in targets:
        total += migrate_table(conn, mongo_db, duckdb_table, mongo_collection,
                                dry_run=args.dry_run)
 
    conn.close()
    print(f"\nDone. {total} total rows processed across {len(targets)} table(s).")
    if not args.dry_run:
        print("Next: create indexes by calling database_mongo.DatabaseService().init_db() "
              "once, or run its _ensure_indexes() manually.")
 
 
if __name__ == "__main__":
    main()
