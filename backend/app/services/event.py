import uuid
from datetime import datetime, timezone
from app.db.connection import get_db


class EventService:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_db()
        return self._db

    @property
    def events(self):
        # self.db.db is the underlying pymongo Database (see database_mongo.py)
        return self.db.db.events

    def get_all_events(self):
        cursor = self.events.find({}, {"_id": 0}).sort("start_time", 1)

        events = []
        now = datetime.now(timezone.utc)

        for row in cursor:
            start_time = row["start_time"]
            end_time = row["end_time"]

            # Guard against these being stored as strings from the migration
            if isinstance(start_time, str):
                start_time = datetime.fromisoformat(start_time)
            if isinstance(end_time, str):
                end_time = datetime.fromisoformat(end_time)

            if now < start_time:
                status = "upcoming"
            elif start_time <= now <= end_time:
                status = "live"
            else:
                status = "ended"

            events.append({
                "id": row["id"],
                "title": row["title"],
                "description": row.get("description"),
                "location": row.get("location"),
                "category": row.get("category"),
                "start_time": row["start_time"],
                "end_time": row["end_time"],
                "status": status,
                "attendees": row.get("attendees"),
                "created_at": row.get("created_at"),
                "event_poc": row.get("event_poc"),
                "event_poc_contact": row.get("event_poc_contact"),
            })

        return events

    def create_event(self, event_data):
        event_id = str(uuid.uuid4())

        self.events.insert_one({
            "id": event_id,
            "title": event_data.title,
            "description": event_data.description,
            "location": event_data.location,
            "category": event_data.category,
            "start_time": event_data.start_time,
            "end_time": event_data.end_time,
            "event_poc": event_data.event_poc,
            "event_poc_contact": event_data.event_poc_contact,
            "created_at": datetime.now(timezone.utc),
        })

        self.db.log_activity(
            None,
            "EVENT_CREATED",
            f"Created event '{event_data.title}'"
        )
        return event_id

    def delete_event(self, event_id: str):
        event = self.events.find_one({"id": event_id}, {"title": 1})

        self.events.delete_one({"id": event_id})

        if event:
            self.db.log_activity(
                None,
                "EVENT_DELETED",
                f"Deleted event '{event['title']}'"
            )
        return True

    def update_event(self, event_id: str, event_data):
        self.events.update_one(
            {"id": event_id},
            {"$set": {
                "title": event_data.title,
                "description": event_data.description,
                "location": event_data.location,
                "category": event_data.category,
                "start_time": event_data.start_time,
                "end_time": event_data.end_time,
                "event_poc": event_data.event_poc,
                "event_poc_contact": event_data.event_poc_contact,
            }}
        )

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