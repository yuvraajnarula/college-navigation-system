import uuid
from datetime import datetime
from app.db.connection import get_db


class EventService:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_db()
        return self._db

    def get_all_events(self):
        results = self.db.conn.execute("""
            SELECT
                id,
                title,
                description,
                location,
                category,
                start_time,
                end_time,
                attendees,
                created_at,
                event_poc,
                event_poc_contact
            FROM events
            ORDER BY start_time ASC
        """).fetchall()

        events = []
        now = datetime.now()

        for row in results:
            start_time = datetime.fromisoformat(str(row[5]))
            end_time = datetime.fromisoformat(str(row[6]))

            if now < start_time:
                status = "upcoming"
            elif start_time <= now <= end_time:
                status = "live"
            else:
                status = "ended"

            events.append({
                "id": row[0],
                "title": row[1],
                "description": row[2],
                "location": row[3],
                "category": row[4],
                "start_time": row[5],
                "end_time": row[6],
                "status": status,
                "attendees": row[7],
                "created_at": row[8],
                "event_poc": row[9],
                "event_poc_contact": row[10]
            })

        return events

    def create_event(self, event_data):
        event_id = str(uuid.uuid4())

        self.db.conn.execute("""
            INSERT INTO events (
                id,
                title,
                description,
                location,
                category,
                start_time,
                end_time,
                event_poc,
                event_poc_contact
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            event_id,
            event_data.title,
            event_data.description,
            event_data.location,
            event_data.category,
            event_data.start_time,
            event_data.end_time,
            event_data.event_poc,
            event_data.event_poc_contact
        ))

        self.db.log_activity(
            None,
            "EVENT_CREATED",
            f"Created event '{event_data.title}'"
        )
        return event_id

    def delete_event(self, event_id: str):
        event = self.db.conn.execute("""
            SELECT title
            FROM events
            WHERE id = ?
        """, (event_id,)).fetchone()

        self.db.conn.execute("""
            DELETE FROM events
            WHERE id = ?
        """, (event_id,))

        if event:
            self.db.log_activity(
                None,
                "EVENT_DELETED",
                f"Deleted event '{event[0]}'"
            )
        return True

    def update_event(self, event_id: str, event_data):
        self.db.conn.execute("""
            UPDATE events
            SET
                title = ?,
                description = ?,
                location = ?,
                category = ?,
                start_time = ?,
                end_time = ?,
                event_poc = ?,
                event_poc_contact = ?
            WHERE id = ?
        """, (
            event_data.title,
            event_data.description,
            event_data.location,
            event_data.category,
            event_data.start_time,
            event_data.end_time,
            event_data.event_poc,
            event_data.event_poc_contact,
            event_id
        ))

        self.db.log_activity(
            None,
            "EVENT_UPDATED",
            f"Updated event '{event_data.title}'"
        )
        return True


# Singleton instance (created lazily)
_event_service = None

def get_event_service():
    global _event_service
    if _event_service is None:
        _event_service = EventService()
    return _event_service