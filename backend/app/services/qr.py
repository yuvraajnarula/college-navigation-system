import uuid
from app.db.connection import get_db


class QRService:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_db()
        return self._db

    def get_all_qr_codes(self):
        results = self.db.conn.execute("""
            SELECT
                id,
                location_name,
                location_id,
                qr_data,
                total_scans,
                status,
                created_at,
                updated_at
            FROM qr_codes
            ORDER BY created_at DESC
        """).fetchall()

        qr_codes = []
        for row in results:
            qr_codes.append({
                "id": row[0],
                "location_name": row[1],
                "location_id": row[2],
                "qr_data": row[3],
                "total_scans": row[4],
                "status": row[5],
                "created_at": row[6],
                "updated_at": row[7]
            })
        return qr_codes

    def create_qr(self, qr_data):
        qr_id = str(uuid.uuid4())
        qr_url = f"/dashboard?source={qr_data.location_name}&qr_id={qr_id}"

        self.db.conn.execute("""
            INSERT INTO qr_codes (
                id,
                location_name,
                location_id,
                qr_data
            )
            VALUES (?, ?, ?, ?)
        """, (
            qr_id,
            qr_data.location_name,
            qr_data.location_id,
            qr_url
        ))

        self.db.log_activity(
            None,
            "QR_GENERATED",
            f"Generated QR for '{qr_data.location_name}'"
        )
        return qr_id

    def delete_qr(self, qr_id: str):
        location = self.db.conn.execute("""
            SELECT location_name
            FROM qr_codes
            WHERE id = ?
        """, (qr_id,)).fetchone()

        self.db.conn.execute("""
            DELETE FROM qr_codes
            WHERE id = ?
        """, (qr_id,))

        if location:
            self.db.log_activity(
                None,
                "QR_DELETED",
                f"Deleted QR for '{location[0]}'"
            )
        return True

    def regenerate_qr(self, qr_id: str):
        self.db.conn.execute("""
            UPDATE qr_codes
            SET updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (qr_id,))

        location = self.db.conn.execute("""
            SELECT location_name
            FROM qr_codes
            WHERE id = ?
        """, (qr_id,)).fetchone()

        if location:
            self.db.log_activity(
                None,
                "QR_REGENERATED",
                f"Regenerated QR for '{location[0]}'"
            )
        return True

    def scan_qr(self, qr_id):
        qr = self.db.fetchone("""
            SELECT id, location_name
            FROM qr_codes
            WHERE id = ?
        """, (qr_id,))

        if not qr:
            return None

        self.db.log_qr_scan(
            None,
            qr[0],
            qr[1]
        )
        return {"success": True}


# Singleton instance (created lazily)
_qr_service = None

def get_qr_service():
    global _qr_service
    if _qr_service is None:
        _qr_service = QRService()
    return _qr_service