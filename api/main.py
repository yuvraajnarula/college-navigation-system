import os
import sys
import qrcode

# Check if folder argument is provided
if len(sys.argv) < 2:
    print("Usage: python main.py <folder>")
    sys.exit(1)

folder = sys.argv[1]

# Create the folder if it doesn't exist
if not os.path.exists(folder):
    os.makedirs(folder)

img = qrcode.make('Some data here')
img_path = os.path.join(folder, "some_file.png")
img.save(img_path)

print("QR code saved to", img_path)
