# The image that runs INSIDE the gVisor-sandboxed container. No network
# access is needed or granted (--network none at run time) - it reads an
# image from the mounted scratch dir and writes OCR text back to it.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir pytesseract==0.3.13 pillow==12.3.0

COPY ocr.py /app/ocr.py

RUN useradd --create-home --uid 10001 sandbox
USER sandbox

ENTRYPOINT ["python3", "/app/ocr.py"]
