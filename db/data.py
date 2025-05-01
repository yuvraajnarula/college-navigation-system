"""
Database creation and connection management for the application.
"""

import os
import psycopg2
import qrcode
import re
from dotenv import load_dotenv

# Load .env variables
load_dotenv()
DB_PIN = os.getenv("DB_PIN")
DB_NAME = os.getenv("DB_NAME")

# --- Clean invisible characters from coordinates ---
def clean_coord(text):
    """Remove zero width & invisible characters from text"""
    return re.sub(r'[\u200B-\u200D\uFEFF]', '', text)

# Define blocks with coordinates
blocks = {
    "Block 1": {
        "latitude": "12.9098° N",
        "longitude": "77.4803° E​",
    },
    "Block 2": {
        "latitude": "12.862910° N",
        "longitude": "77.438393° E​",
    },
    "Block 3": {
        "latitude": "12.8626899° N",
        "longitude": "77.4389000° E​",
    },
    "Block 4": {
        "latitude": "12.862205° N",
        "longitude": "77.439127° E​",
    },
    "Block 5": {
        "latitude": "12.862087° N",
        "longitude": "77.438739° E​",
    },
    "Block 6": {
        "latitude": "12.8622465° N",
        "longitude": "77.4398828° E​",
    },
    "Architecture Block": {
        "latitude": "12.8602299° N",
        "longitude": "77.4384297° E​",
    },
}

# Clean all coordinates in blocks dict
for block in blocks:
    blocks[block]["latitude"] = clean_coord(blocks[block]["latitude"])
    blocks[block]["longitude"] = clean_coord(blocks[block]["longitude"])

try:
    # Connect to the default postgres database to create/check DB
    conn = psycopg2.connect(
        database="postgres",
        user="postgres",
        password=DB_PIN,
        host="localhost",
        port="5433",
    )
    conn.autocommit = True
    cursor = conn.cursor()

    # Check if the target database exists
    cursor.execute("SELECT 1 FROM pg_catalog.pg_database WHERE datname = %s", (DB_NAME,))
    if not cursor.fetchone():
        cursor.execute(f"CREATE DATABASE {DB_NAME}")
        print(f"✅ Database '{DB_NAME}' created successfully.")
    else:
        print(f"ℹ️ Database '{DB_NAME}' already exists.")

    cursor.close()
    conn.close()

    # Now connect to the target database
    conn = psycopg2.connect(
        database=DB_NAME,
        user="postgres",
        password=DB_PIN,
        host="localhost",
        port="5433",
    )
    conn.autocommit = True
    cursor = conn.cursor()

    # Check if 'blocks' table exists
    cursor.execute("SELECT to_regclass('public.blocks')")
    if cursor.fetchone()[0] is None:
        cursor.execute("""
            CREATE TABLE blocks (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255),
                location VARCHAR(255),
                qr_code VARCHAR(255)
            )
        """)
        print("✅ Table 'blocks' created successfully.")

        # Ensure qr_codes folder exists
        os.makedirs("./qr_codes", exist_ok=True)

        # Insert data into blocks table
        for block, coords in blocks.items():
            latitude = coords['latitude']
            longitude = coords['longitude']

            # Generate QR code
            qr = qrcode.QRCode(
                version=1,
                error_correction=qrcode.constants.ERROR_CORRECT_L,
                box_size=10,
                border=4,
            )
            qr.add_data(f"{block} - {latitude}, {longitude}")
            qr.make(fit=True)
            img = qr.make_image(fill_color="black", back_color="white")

            qr_code_path = f"./qr_codes/{block.replace(' ', '_')}.png"
            img.save(qr_code_path)

            # Insert block record
            cursor.execute(
                "INSERT INTO blocks (name, location, qr_code) VALUES (%s, %s, %s)",
                (block, f"{latitude}, {longitude}", qr_code_path)
            )

        print("✅ Block data inserted successfully.")
    else:
        print("ℹ️ Table 'blocks' already exists.")

    # Fetch and print all rows
    cursor.execute("SELECT * FROM blocks")
    rows = cursor.fetchall()
    for row in rows:
        print(row)

    cursor.close()
    conn.close()

except Exception as e:
    print(f"❌ Error: {e}")
