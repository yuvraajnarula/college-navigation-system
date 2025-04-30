"""
Database creation and connection management for the application.
"""
import os 
import psycopg2
import qrcode
from dotenv import load_dotenv
load_dotenv()
DB_PIN = os.getenv("DB_PIN")
DB_NAME = os.getenv("DB_NAME")
db_tables= {
    "blocks" : "", 
    "classrooms" : "",
    "labs" : "",
    "eating_areas" : "",
    "libraries" : "",
    "auditoriums" : "",
    "offices" : "",
    "miscel" : ""
}
try:
    conn = psycopg2.connect(
        database="postgres",
        user="postgres",
        password=DB_PIN,
        host="localhost",
        port="5432"
    )
    conn.autocommit = True
    cursor = conn.cursor()
    cursor.execute(f"SELECT 1 FROM pg_catalog.pg_database WHERE datname = '{DB_NAME}'")
    if not cursor.fetchone():
        cursor.execute(f"CREATE DATABASE {DB_NAME}")
        print(f"Database {DB_NAME} created successfully.")
    else:
        print(f"Database {DB_NAME} already exists.")
    conn.close()
except Exception as e:
    print(f"Error connecting to the database: {e}")