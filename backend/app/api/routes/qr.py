from fastapi import APIRouter, Response
import qrcode
import io

router = APIRouter(prefix = "/qr", tags=["QR"])

@router.get("/{location_id}")
def generate_qr(location_id: str):
    # Construct the URL the QR should point to
    url = f"https://your-domain.com/navigate/{location_id}"

    # Generate QR in memory
    qr_img = qrcode.make(url)
    buf = io.BytesIO()
    qr_img.save(buf, format="PNG")
    buf.seek(0)

    # Return as PNG image
    return Response(content=buf.getvalue(), media_type="image/png")
