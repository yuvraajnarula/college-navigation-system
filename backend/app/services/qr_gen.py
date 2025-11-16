import qrcode
import io

def generate_qr_image(data: str):
    qr_img = qrcode.make(data)
    buffer = io.BytesIO()
    qr_img.save(buffer, format="PNG")
    buffer.seek(0)
    return buffer.getvalue()
