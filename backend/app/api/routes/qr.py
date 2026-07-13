from fastapi import APIRouter, HTTPException, Response
import qrcode
import io
import os 
from dotenv import load_dotenv
from app.schemas.QR import QRCreate
from app.services.qr import get_qr_service
load_dotenv()
router = APIRouter(prefix="/qr", tags=["QR"])


@router.get("")
def get_qr_codes():
    service = get_qr_service()
    return service.get_all_qr_codes()


@router.post("")
def create_qr(qr: QRCreate):

    service = get_qr_service()

    qr_id = service.create_qr(qr)

    return {
        "success": True,
        "qr_id": qr_id
    }


@router.delete("/{qr_id}")
def delete_qr(qr_id: str):

    service = get_qr_service()

    try:

        service.delete_qr(qr_id)

        return {
            "success": True
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


@router.put("/{qr_id}/regenerate")
def regenerate_qr(qr_id: str):

    service = get_qr_service()

    try:

        service.regenerate_qr(qr_id)

        return {
            "success": True
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


@router.get("/{location_id}")
def generate_qr(location_id: str):

    url = (
        f"{os.getenv("FRONTEND_URL")}/"
        f"dashboard?source={location_id}"
    )

    qr_img = qrcode.make(url)

    buf = io.BytesIO()

    qr_img.save(
        buf,
        format="PNG"
    )

    buf.seek(0)

    return Response(
        content=buf.getvalue(),
        media_type="image/png"
    )

@router.post("/{qr_id}/scan")
def scan_qr(qr_id: str):

    service = get_qr_service()

    result = service.scan_qr(qr_id)

    if not result:
        raise HTTPException(
            status_code=404,
            detail="QR not found"
        )

    return result
